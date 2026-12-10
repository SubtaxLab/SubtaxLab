import { encodePacked, getAddress, keccak256, toBytes } from 'viem';
import { putBundle } from './bundles.js';

const MAX_BYTES = 25 * 1024 * 1024;
const sessionKeys = new Map();

export function isSecure() {
  return Boolean(window.isSecureContext && globalThis.crypto?.subtle);
}

function bytesToHex(uint8) {
  let out = '';
  for (let i = 0; i < uint8.length; i++) {
    out += uint8[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex) {
  const clean = String(hex || '').replace(/^0x/i, '').trim();
  if (!clean || clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
    return null;
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toUint8(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  return new TextEncoder().encode(String(input ?? ''));
}

function sortDeep(value) {
  if (Array.isArray(value)) {
    return value.map(sortDeep);
  }
  if (value && typeof value === 'object') {
    const sorted = {};
    for (const key of Object.keys(value).sort()) {
      sorted[key] = sortDeep(value[key]);
    }
    return sorted;
  }
  return value;
}

export function canonicalJSON(obj) {
  return JSON.stringify(sortDeep(obj));
}

export function computeRuleHash(rule) {
  return keccak256(toBytes(canonicalJSON(rule || {})));
}

export function computeCapsuleId(requester, ciphertextSha256, timestampMs = Date.now()) {
  const cipherHex = `0x${String(ciphertextSha256).replace(/^0x/i, '')}`;
  return keccak256(
    encodePacked(
      ['address', 'bytes32', 'uint256'],
      [getAddress(requester), cipherHex, BigInt(timestampMs)]
    )
  );
}

export async function sha256Hex(input) {
  if (!isSecure()) {
    throw {
      code: 'CRYPTO_UNAVAILABLE',
      message: 'WebCrypto is unavailable. Open the app over https or localhost.',
    };
  }
  const bytes = toUint8(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return bytesToHex(new Uint8Array(digest));
}

function tickFrame() {
  return new Promise((resolve) => setTimeout(resolve, 60));
}

export async function encryptFiles(files, onProgress = null) {
  if (!isSecure()) {
    throw {
      code: 'CRYPTO_UNAVAILABLE',
      message: 'WebCrypto is unavailable. Open the app over https or localhost.',
    };
  }

  const fileList = Array.from(files || []);
  let totalSize = 0;
  for (const f of fileList) totalSize += Number(f.size) || 0;

  if (totalSize > MAX_BYTES) {
    throw {
      code: 'FILES_TOO_LARGE',
      message: 'Selected files exceed the 25 MB browser encryption limit.',
    };
  }

  onProgress?.('reading', 10);
  const buffers = [];
  for (let i = 0; i < fileList.length; i++) {
    const buf = await fileList[i].arrayBuffer();
    buffers.push({ file: fileList[i], bytes: new Uint8Array(buf) });
    onProgress?.('reading', 10 + Math.round(((i + 1) / Math.max(1, fileList.length)) * 20));
  }
  await tickFrame();

  onProgress?.('hashing', 35);
  const fileMeta = [];
  for (let i = 0; i < buffers.length; i++) {
    const item = buffers[i];
    const hash = await sha256Hex(item.bytes);
    fileMeta.push({
      name: item.file.name,
      size: item.file.size,
      type: item.file.type || 'application/octet-stream',
      sha256: hash,
    });
    onProgress?.('hashing', 35 + Math.round(((i + 1) / Math.max(1, buffers.length)) * 25));
  }

  const manifestBytes = new TextEncoder().encode(JSON.stringify(fileMeta));
  let payloadLen = 4 + manifestBytes.length;
  for (const item of buffers) payloadLen += item.bytes.length;

  const bundle = new Uint8Array(payloadLen);
  new DataView(bundle.buffer).setUint32(0, manifestBytes.length, false);
  bundle.set(manifestBytes, 4);
  let offset = 4 + manifestBytes.length;
  for (const item of buffers) {
    bundle.set(item.bytes, offset);
    offset += item.bytes.length;
  }

  await tickFrame();
  onProgress?.('encrypting', 70);

  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const ivHex = bytesToHex(iv);

  const aesKey = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    bundle
  );
  const cipherBytes = new Uint8Array(encrypted);
  const keyJwk = await crypto.subtle.exportKey('jwk', aesKey);

  await tickFrame();
  onProgress?.('finalising', 90);

  const ciphertextSha256 = await sha256Hex(cipherBytes);
  const cipherHash = `0x${ciphertextSha256}`;
  const keyFingerprint = await sha256Hex(canonicalJSON(keyJwk));
  const previewHex = bytesToHex(cipherBytes.slice(0, 48));

  sessionKeys.set(keyFingerprint, keyJwk);
  await putBundle(ciphertextSha256, cipherBytes);
  onProgress?.('finalising', 100);

  return {
    files: fileMeta,
    algorithm: 'AES-GCM-256',
    ivHex,
    ciphertextSha256,
    cipherHash,
    bytes: cipherBytes.byteLength,
    previewHex,
    keyFingerprint,
    keyJwk,
    cipherBytes,
  };
}

export async function decryptCapsuleBundle(cipherInput, expectedCipherHash, ivHex, keyJwk) {
  if (!isSecure()) {
    throw {
      code: 'CRYPTO_UNAVAILABLE',
      message: 'WebCrypto is unavailable. Open the app over https or localhost.',
    };
  }
  const cipherBytes = toUint8(cipherInput);
  const actualSha = await sha256Hex(cipherBytes);
  const expectedNorm = String(expectedCipherHash || '').replace(/^0x/i, '').toLowerCase();
  if (!expectedNorm || actualSha.toLowerCase() !== expectedNorm) {
    throw {
      code: 'CIPHER_HASH_MISMATCH',
      message: `Encrypted bundle SHA-256 (${actualSha.slice(0, 12)}…) does not match the on-chain cipherHash (${expectedNorm.slice(0, 12)}…).`,
    };
  }

  const iv = hexToBytes(ivHex);
  if (!iv || iv.length !== 12) {
    throw { code: 'VALIDATION', message: 'Invalid IV in capsule package.' };
  }

  const aesKey = await crypto.subtle.importKey(
    'jwk',
    keyJwk,
    { name: 'AES-GCM' },
    false,
    ['decrypt']
  );

  let plaintextBuf;
  try {
    plaintextBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, cipherBytes);
  } catch {
    throw { code: 'DECRYPT_FAILED', message: 'Decryption failed — wrong key or corrupted bundle.' };
  }

  const plain = new Uint8Array(plaintextBuf);
  if (plain.byteLength < 4) {
    throw { code: 'VALIDATION', message: 'Decrypted payload is malformed.' };
  }
  const manifestLen = new DataView(plain.buffer, plain.byteOffset, plain.byteLength).getUint32(0, false);
  if (manifestLen + 4 > plain.byteLength) {
    throw { code: 'VALIDATION', message: 'Decrypted manifest header is truncated.' };
  }
  const manifest = JSON.parse(new TextDecoder().decode(plain.slice(4, 4 + manifestLen)));
  let cursor = 4 + manifestLen;
  const files = manifest.map((meta) => {
    const size = Number(meta.size) || 0;
    const slice = plain.slice(cursor, cursor + size);
    cursor += size;
    return { ...meta, bytes: slice };
  });

  return { manifest, files };
}

export function getSessionKey(keyFingerprint) {
  return sessionKeys.get(keyFingerprint) || null;
}

export async function verifyVerdict(payload, signatureHex, publicJwk) {
  try {
    if (!isSecure() || !payload || typeof payload !== 'object' || !signatureHex || !publicJwk) {
      return false;
    }
    const canonical = canonicalJSON(payload);
    const msgBytes = new TextEncoder().encode(canonical);

    const sigBytes = hexToBytes(signatureHex.trim());
    if (!sigBytes || sigBytes.length === 0) return false;

    const key = await crypto.subtle.importKey(
      'jwk',
      publicJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    return await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      sigBytes,
      msgBytes
    );
  } catch {
    return false;
  }
}
