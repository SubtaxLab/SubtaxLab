import {
  getPublicClient,
  readContract,
  readContracts,
  simulateContract,
  waitForTransactionReceipt,
  watchBlocks,
  watchContractEvent,
  writeContract,
} from '@wagmi/core';
import { ContractFunctionRevertedError, formatEther, getAddress } from 'viem';
import { emit } from '../../app/data/events.js';
import { ESCROW_ADDRESS, ESCROW_DEPLOY_BLOCK, NETWORK, TREASURY } from './config.js';
import { ESCROW_ABI } from './escrowAbi.js';
import { getState as getWalletState, wagmiConfig } from './wallet.js';

const LOG_CHUNK_SIZE = NETWORK.id === 4663 ? 250000n : 40000n;
const STATUS_NAMES = ['none', 'sealed', 'matched', 'passed', 'failed', 'refunded'];

const memEventCache = new Map();
const blockTimestampCache = new Map();

let treasuryMismatch = false;
let treasuryChecked = false;
let lastSlowNotifyAt = 0;

export function getEscrowAddress() {
  if (!ESCROW_ADDRESS) return null;
  try {
    return getAddress(ESCROW_ADDRESS);
  } catch {
    return null;
  }
}

export function isEscrowConfigured() {
  return Boolean(getEscrowAddress() && wagmiConfig);
}

export function isTreasuryMismatch() {
  return treasuryMismatch;
}

function notifySlow() {
  const now = Date.now();
  if (now - lastSlowNotifyAt > 15000) {
    lastSlowNotifyAt = now;
    emit('chain:rpc-slow', { at: now });
  }
}

function isUserOrContractError(err) {
  if (!err) return false;
  if (err.code === 4001) return true;
  if (err.name === 'UserRejectedRequestError' || err.name === 'ContractFunctionRevertedError') return true;
  if (typeof err.walk === 'function') {
    if (err.walk((e) => e instanceof ContractFunctionRevertedError)) return true;
  }
  const msg = String(err.shortMessage || err.message || '');
  return /rejected|denied transaction|ContractFunctionExecutionError|execution reverted/i.test(msg);
}

export async function withRetry(fn, retries = 2) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (isUserOrContractError(err) || attempt === retries) {
        if (attempt === retries && !isUserOrContractError(err)) {
          notifySlow();
        }
        throw err;
      }
      if (attempt === 0) notifySlow();
      await new Promise((r) => setTimeout(r, 350 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

export function formatContractError(err, context = {}) {
  if (!err) return 'Transaction failed.';

  if (err.code === 'TREASURY_MISMATCH' || err.code === 'NOT_CONFIGURED' || err.code === 'WRONG_NETWORK' || err.code === 'WALLET_DISCONNECTED') {
    return err.message;
  }

  let revertName = null;
  if (typeof err.walk === 'function') {
    const rev = err.walk((e) => e instanceof ContractFunctionRevertedError);
    revertName = rev?.data?.errorName || null;
  }
  if (!revertName && err.data?.errorName) {
    revertName = err.data.errorName;
  }

  const msg = String(err.shortMessage || err.details || err.message || '');

  if (/user rejected|user denied|rejected the request/i.test(msg) || err.code === 4001) {
    return 'You rejected the transaction in your wallet.';
  }
  if (/insufficient funds/i.test(msg)) {
    return 'Insufficient ETH balance to cover the value and gas fee.';
  }

  const errorMap = {
    BadBounty: context.capWei
      ? `Bounty is outside allowed limits (max ${formatEther(BigInt(context.capWei))} ETH).`
      : 'Bounty must be greater than 0 and within your current bounty cap.',
    WrongValue: 'ETH value sent does not match the contract quote.',
    BadDeadline: 'Deadline must be more than 1 hour and at most 30 days from now.',
    NotAllowed: 'Your connected wallet is not authorized for this action.',
    BadState: 'This capsule is not in the required status for this action.',
    TooEarly: 'The 3-day arbiter grace period after the deadline has not ended yet.',
    TooLate: 'The deadline or arbiter grace window has already passed.',
    AlreadyExists: 'A capsule with this ID already exists on-chain.',
    ZeroAddress: 'A zero address is not allowed.',
    FeeTooHigh: 'Platform fee exceeds the contract hard cap.',
    NothingToWithdraw: 'You have no pending withdrawal balance to claim.',
    TransferFailed: 'ETH transfer to the recipient failed.',
    EnforcedPause: 'The escrow contract is currently paused by the owner.',
    NotFound: 'Capsule not found on-chain.',
  };

  if (revertName && errorMap[revertName]) {
    return errorMap[revertName];
  }
  if (/EnforcedPause/i.test(msg)) return errorMap.EnforcedPause;

  return err.shortMessage || err.message || 'Transaction failed.';
}

export async function checkTreasuryMatch() {
  const addr = getEscrowAddress();
  if (!addr || !wagmiConfig) {
    treasuryMismatch = false;
    treasuryChecked = false;
    return { checked: false, matches: true, onChainTreasury: null };
  }
  try {
    const onChain = await withRetry(() =>
      readContract(wagmiConfig, {
        address: addr,
        abi: ESCROW_ABI,
        functionName: 'treasury',
        chainId: NETWORK.id,
      })
    );
    const normalized = getAddress(onChain);
    treasuryMismatch = normalized !== TREASURY;
    treasuryChecked = true;
    emit('chain:treasury-checked', { matches: !treasuryMismatch, onChainTreasury: normalized });
    return { checked: true, matches: !treasuryMismatch, onChainTreasury: normalized };
  } catch {
    return { checked: treasuryChecked, matches: !treasuryMismatch, onChainTreasury: null };
  }
}

function assertCanWrite() {
  const addr = getEscrowAddress();
  if (!addr || !wagmiConfig) {
    const e = new Error('Escrow contract is not configured.');
    e.code = 'NOT_CONFIGURED';
    throw e;
  }
  if (treasuryMismatch) {
    const e = new Error('Contract treasury mismatch — do not use.');
    e.code = 'TREASURY_MISMATCH';
    throw e;
  }
  const w = getWalletState();
  if (!w.isConnected || !w.address) {
    const e = new Error('Connect your wallet first.');
    e.code = 'WALLET_DISCONNECTED';
    throw e;
  }
  if (w.chainId !== NETWORK.id) {
    const e = new Error(`Switch your wallet network to ${NETWORK.name}.`);
    e.code = 'WRONG_NETWORK';
    throw e;
  }
  return { escrowAddr: addr, account: getAddress(w.address) };
}

// ---------- Batch & Single Reads ----------

export async function getProtocolSnapshot(userAddress = null) {
  const addr = getEscrowAddress();
  if (!addr || !wagmiConfig) return null;

  const user = userAddress ? getAddress(userAddress) : null;
  const contracts = [
    { address: addr, abi: ESCROW_ABI, functionName: 'feeBps', chainId: NETWORK.id },
    { address: addr, abi: ESCROW_ABI, functionName: 'maxBounty', chainId: NETWORK.id },
    { address: addr, abi: ESCROW_ABI, functionName: 'studioMaxBounty', chainId: NETWORK.id },
    { address: addr, abi: ESCROW_ABI, functionName: 'studioPrice', chainId: NETWORK.id },
    { address: addr, abi: ESCROW_ABI, functionName: 'arbiter', chainId: NETWORK.id },
    { address: addr, abi: ESCROW_ABI, functionName: 'owner', chainId: NETWORK.id },
    { address: addr, abi: ESCROW_ABI, functionName: 'paused', chainId: NETWORK.id },
    { address: addr, abi: ESCROW_ABI, functionName: 'treasury', chainId: NETWORK.id },
  ];

  if (user) {
    contracts.push(
      { address: addr, abi: ESCROW_ABI, functionName: 'bountyCap', args: [user], chainId: NETWORK.id },
      { address: addr, abi: ESCROW_ABI, functionName: 'studioUntil', args: [user], chainId: NETWORK.id },
      { address: addr, abi: ESCROW_ABI, functionName: 'pendingWithdrawals', args: [user], chainId: NETWORK.id }
    );
  }

  const results = await withRetry(() => readContracts(wagmiConfig, { contracts, allowFailure: true }));
  const val = (i, fallback) => (results[i]?.status === 'success' ? results[i].result : fallback);

  const onChainTreasury = val(7, null);
  if (onChainTreasury) {
    const matches = getAddress(onChainTreasury) === TREASURY;
    if (matches !== !treasuryMismatch || !treasuryChecked) {
      treasuryMismatch = !matches;
      treasuryChecked = true;
      emit('chain:treasury-checked', { matches, onChainTreasury: getAddress(onChainTreasury) });
    }
  }

  return {
    feeBps: Number(val(0, 0)),
    maxBounty: BigInt(val(1, 0n)),
    studioMaxBounty: BigInt(val(2, 0n)),
    studioPrice: BigInt(val(3, 0n)),
    arbiter: val(4, null),
    owner: val(5, null),
    paused: Boolean(val(6, false)),
    treasury: onChainTreasury ? getAddress(onChainTreasury) : null,
    bountyCap: user ? BigInt(val(8, 0n)) : null,
    studioUntil: user ? Number(val(9, 0)) : 0,
    pendingWithdrawal: user ? BigInt(val(10, 0n)) : 0n,
  };
}

async function singleRead(functionName, args = []) {
  const addr = getEscrowAddress();
  if (!addr || !wagmiConfig) return null;
  return await withRetry(() =>
    readContract(wagmiConfig, {
      address: addr,
      abi: ESCROW_ABI,
      functionName,
      args,
      chainId: NETWORK.id,
    })
  );
}

export async function quote(bountyWei) {
  const res = await singleRead('quote', [BigInt(bountyWei)]);
  if (!res) return { fee: 0n, total: BigInt(bountyWei) };
  return { fee: BigInt(res[0]), total: BigInt(res[1]) };
}

export async function bountyCap(userAddress) {
  if (!userAddress) return 0n;
  const res = await singleRead('bountyCap', [getAddress(userAddress)]);
  return res !== null ? BigInt(res) : 0n;
}

function mapCapsuleTuple(idHex, tup) {
  if (!tup) return null;
  const statusCode = Number(tup[5] ?? 0);
  return {
    id: idHex,
    requester: tup[0],
    runner: tup[1],
    bounty: BigInt(tup[2] ?? 0n),
    fee: BigInt(tup[3] ?? 0n),
    deadline: Number(tup[4] ?? 0),
    statusCode,
    status: STATUS_NAMES[statusCode] || 'none',
    ruleHash: tup[6],
    cipherHash: tup[7],
  };
}

export async function getCapsule(idHex) {
  const tup = await singleRead('capsules', [idHex]);
  return mapCapsuleTuple(idHex, tup);
}

export async function getCapsulesBatch(idHexList) {
  const addr = getEscrowAddress();
  if (!addr || !wagmiConfig || !idHexList?.length) return new Map();

  const contracts = idHexList.map((idHex) => ({
    address: addr,
    abi: ESCROW_ABI,
    functionName: 'capsules',
    args: [idHex],
    chainId: NETWORK.id,
  }));

  const res = await withRetry(() => readContracts(wagmiConfig, { contracts, allowFailure: true }));
  const map = new Map();
  idHexList.forEach((idHex, idx) => {
    const entry = res[idx];
    if (entry?.status === 'success' && entry.result) {
      map.set(idHex.toLowerCase(), mapCapsuleTuple(idHex, entry.result));
    }
  });
  return map;
}

export async function feeBps() {
  const v = await singleRead('feeBps');
  return v !== null ? Number(v) : 0;
}

export async function studioPrice() {
  const v = await singleRead('studioPrice');
  return v !== null ? BigInt(v) : 0n;
}

export async function studioUntil(userAddress) {
  if (!userAddress) return 0;
  const v = await singleRead('studioUntil', [getAddress(userAddress)]);
  return v !== null ? Number(v) : 0;
}

export async function arbiter() {
  return await singleRead('arbiter');
}

export async function owner() {
  return await singleRead('owner');
}

export async function paused() {
  return Boolean(await singleRead('paused'));
}

export async function pendingWithdrawals(userAddress) {
  if (!userAddress) return 0n;
  const v = await singleRead('pendingWithdrawals', [getAddress(userAddress)]);
  return v !== null ? BigInt(v) : 0n;
}

export async function treasury() {
  return await singleRead('treasury');
}

// ---------- Event Caching & Loading ----------

function serializeForStorage(val) {
  return JSON.stringify(val, (_k, v) => (typeof v === 'bigint' ? `__BIGINT__${v.toString()}` : v));
}

function parseFromStorage(raw) {
  return JSON.parse(raw, (_k, v) =>
    typeof v === 'string' && v.startsWith('__BIGINT__') ? BigInt(v.slice(10)) : v
  );
}

function buildEventCacheKey(eventName, args) {
  const addr = getEscrowAddress() || 'none';
  const argsStr = args ? serializeForStorage(args) : 'all';
  return `subtexlab.ev.${NETWORK.id}.${addr}.${eventName}.${argsStr}`;
}

export function clearEventCache() {
  memEventCache.clear();
  try {
    const prefix = `subtexlab.ev.${NETWORK.id}.`;
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(prefix)) sessionStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors
  }
}

function normalizeLog(log) {
  return {
    eventName: log.eventName,
    args: log.args || {},
    transactionHash: log.transactionHash,
    blockNumber: log.blockNumber,
    logIndex: log.logIndex ?? 0,
  };
}

export async function enrichBlockTimestamps(logs) {
  if (!wagmiConfig || !logs?.length) return logs || [];
  const publicClient = getPublicClient(wagmiConfig, { chainId: NETWORK.id });
  if (!publicClient) return logs;

  const missingBlocks = [];
  const seen = new Set();
  for (const log of logs) {
    const bn = log.blockNumber;
    if (bn === undefined || bn === null) continue;
    const key = bn.toString();
    if (!blockTimestampCache.has(key) && !seen.has(key)) {
      seen.add(key);
      missingBlocks.push(bn);
    }
  }

  if (missingBlocks.length > 0) {
    // Batch up to 15 concurrent block fetches per batch
    for (let i = 0; i < missingBlocks.length; i += 15) {
      const chunk = missingBlocks.slice(i, i + 15);
      await Promise.all(
        chunk.map(async (bn) => {
          try {
            const blk = await withRetry(() => publicClient.getBlock({ blockNumber: bn }), 1);
            blockTimestampCache.set(bn.toString(), Number(blk.timestamp) * 1000);
          } catch {
            // Leave uncached
          }
        })
      );
    }
  }

  return logs.map((l) => ({
    ...l,
    timestampMs: l.blockNumber != null ? blockTimestampCache.get(l.blockNumber.toString()) || null : null,
  }));
}

export async function loadEvents(eventName, args = undefined) {
  const addr = getEscrowAddress();
  if (!addr || !wagmiConfig) return [];

  const eventAbi = ESCROW_ABI.find((item) => item.type === 'event' && item.name === eventName);
  if (!eventAbi) throw new Error(`Unknown event: ${eventName}`);

  const publicClient = getPublicClient(wagmiConfig, { chainId: NETWORK.id });
  const latestBlock = await withRetry(() => publicClient.getBlockNumber());
  const cacheKey = buildEventCacheKey(eventName, args);

  let cached = memEventCache.get(cacheKey);
  if (!cached) {
    try {
      const raw = sessionStorage.getItem(cacheKey);
      if (raw) cached = parseFromStorage(raw);
    } catch {
      cached = null;
    }
  }

  let logs = cached?.logs || [];
  const startFrom = cached?.lastBlock !== undefined && cached.lastBlock !== null
    ? BigInt(cached.lastBlock) + 1n
    : ESCROW_DEPLOY_BLOCK;

  if (startFrom <= latestBlock) {
    const fetched = [];
    for (let from = startFrom; from <= latestBlock; from += LOG_CHUNK_SIZE) {
      const to = from + LOG_CHUNK_SIZE - 1n < latestBlock ? from + LOG_CHUNK_SIZE - 1n : latestBlock;
      const chunk = await withRetry(() =>
        publicClient.getLogs({
          address: addr,
          event: eventAbi,
          args,
          fromBlock: from,
          toBlock: to,
        })
      );
      for (const l of chunk) fetched.push(normalizeLog(l));
    }

    if (fetched.length > 0) {
      const seenKeys = new Set(logs.map((l) => `${l.transactionHash}:${l.logIndex}`));
      for (const item of fetched) {
        const k = `${item.transactionHash}:${item.logIndex}`;
        if (!seenKeys.has(k)) {
          seenKeys.add(k);
          logs.push(item);
        }
      }
      logs.sort((a, b) => {
        if (a.blockNumber !== b.blockNumber) return a.blockNumber < b.blockNumber ? -1 : 1;
        return Number(a.logIndex) - Number(b.logIndex);
      });
    }

    const updatedCache = { lastBlock: latestBlock, logs };
    memEventCache.set(cacheKey, updatedCache);
    try {
      sessionStorage.setItem(cacheKey, serializeForStorage(updatedCache));
    } catch {
      // Ignore quota errors on event cache
    }
  }

  return logs;
}

export function watchEscrowEvents(onLogs) {
  const addr = getEscrowAddress();
  if (!addr || !wagmiConfig) return () => {};
  return watchContractEvent(wagmiConfig, {
    address: addr,
    abi: ESCROW_ABI,
    chainId: NETWORK.id,
    onLogs(logs) {
      clearEventCache();
      onLogs?.(logs.map(normalizeLog));
    },
  });
}

export function watchChainBlocks(onBlock, minIntervalMs = 12000) {
  if (!wagmiConfig) return () => {};
  let lastFired = 0;
  let timer = 0;
  const unwatch = watchBlocks(wagmiConfig, {
    chainId: NETWORK.id,
    onBlock(block) {
      const now = Date.now();
      const elapsed = now - lastFired;
      if (elapsed >= minIntervalMs) {
        lastFired = now;
        onBlock?.(block);
      } else {
        clearTimeout(timer);
        timer = setTimeout(() => {
          lastFired = Date.now();
          onBlock?.(block);
        }, minIntervalMs - elapsed);
      }
    },
  });
  return () => {
    clearTimeout(timer);
    unwatch?.();
  };
}

// ---------- Simulation, Gas Estimate & Writes ----------

export async function simulateWrite({ functionName, args = [], value = 0n, capWei = null }) {
  const { escrowAddr, account } = assertCanWrite();
  try {
    const sim = await simulateContract(wagmiConfig, {
      address: escrowAddr,
      abi: ESCROW_ABI,
      functionName,
      args,
      value,
      account,
      chainId: NETWORK.id,
    });
    return sim;
  } catch (err) {
    throw new Error(formatContractError(err, { capWei }));
  }
}

export async function estimateWriteGas({ functionName, args = [], value = 0n }) {
  const { escrowAddr, account } = assertCanWrite();
  const publicClient = getPublicClient(wagmiConfig, { chainId: NETWORK.id });
  const [gas, gasPrice] = await Promise.all([
    publicClient.estimateContractGas({
      address: escrowAddr,
      abi: ESCROW_ABI,
      functionName,
      args,
      value,
      account,
    }),
    publicClient.getGasPrice(),
  ]);
  return {
    gas,
    gasPrice,
    gasCostWei: gas * gasPrice,
  };
}

export async function waitForReceipt(hash) {
  if (!wagmiConfig) throw new Error('Wallet not configured.');
  const receipt = await waitForTransactionReceipt(wagmiConfig, {
    hash,
    chainId: NETWORK.id,
  });
  clearEventCache();
  // Refresh connected ETH balance immediately
  const w = getWalletState();
  if (w.address) {
    readEthBalance(w.address).catch(() => null);
  }
  return receipt;
}

async function executeWrite({ functionName, args = [], value = 0n, capWei = null, onHash = null }) {
  const sim = await simulateWrite({ functionName, args, value, capWei });
  let hash;
  try {
    hash = await writeContract(wagmiConfig, sim.request);
  } catch (err) {
    throw new Error(formatContractError(err, { capWei }));
  }
  onHash?.(hash);
  const receipt = await waitForReceipt(hash);
  return { hash, receipt };
}

export function createCapsule({ id, bounty, deadline, ruleHash, cipherHash, runner, value, capWei = null, onHash = null }) {
  return executeWrite({
    functionName: 'createCapsule',
    args: [id, BigInt(bounty), BigInt(deadline), ruleHash, cipherHash, runner],
    value: BigInt(value),
    capWei,
    onHash,
  });
}

export function assignRunner({ id, runner, onHash = null }) {
  return executeWrite({
    functionName: 'assignRunner',
    args: [id, getAddress(runner)],
    onHash,
  });
}

export function cancel({ id, onHash = null }) {
  return executeWrite({
    functionName: 'cancel',
    args: [id],
    onHash,
  });
}

export function refundExpired({ id, onHash = null }) {
  return executeWrite({
    functionName: 'refundExpired',
    args: [id],
    onHash,
  });
}

export function applyToRun({ id, onHash = null }) {
  return executeWrite({
    functionName: 'applyToRun',
    args: [id],
    onHash,
  });
}

export function registerRunner({ handle, onHash = null }) {
  return executeWrite({
    functionName: 'registerRunner',
    args: [String(handle)],
    onHash,
  });
}

export function submitVerdict({ id, passed, reportHash, onHash = null }) {
  return executeWrite({
    functionName: 'submitVerdict',
    args: [id, Boolean(passed), reportHash],
    onHash,
  });
}

export function purchaseStudio({ value, onHash = null }) {
  return executeWrite({
    functionName: 'purchaseStudio',
    args: [],
    value: BigInt(value),
    onHash,
  });
}

export function withdraw({ onHash = null }) {
  return executeWrite({
    functionName: 'withdraw',
    args: [],
    onHash,
  });
}

export function setParams({ feeBps: nextFeeBps, maxBounty, studioMaxBounty, studioPrice: nextPrice, onHash = null }) {
  return executeWrite({
    functionName: 'setParams',
    args: [Number(nextFeeBps), BigInt(maxBounty), BigInt(studioMaxBounty), BigInt(nextPrice)],
    onHash,
  });
}

export function setArbiter({ arbiterAddress, onHash = null }) {
  return executeWrite({
    functionName: 'setArbiter',
    args: [getAddress(arbiterAddress)],
    onHash,
  });
}

export function pauseEscrow({ onHash = null }) {
  return executeWrite({
    functionName: 'pause',
    args: [],
    onHash,
  });
}

export function unpauseEscrow({ onHash = null }) {
  return executeWrite({
    functionName: 'unpause',
    args: [],
    onHash,
  });
}

export async function getTransactionReceiptAndTx(hash) {
  if (!wagmiConfig) throw new Error('Wallet not configured.');
  const publicClient = getPublicClient(wagmiConfig, { chainId: NETWORK.id });
  const [receipt, tx] = await Promise.all([
    withRetry(() => publicClient.getTransactionReceipt({ hash })),
    withRetry(() => publicClient.getTransaction({ hash })),
  ]);
  return { receipt, tx };
}
