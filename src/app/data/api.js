import {
  enrichBlockTimestamps,
  getCapsule as readOnChainCapsule,
  getCapsulesBatch,
  getProtocolSnapshot,
  isEscrowConfigured,
  loadEvents,
} from '../../shared/chain/escrow.js';
import { readEthBalance } from '../../shared/chain/wallet.js';
import { getBundle } from './bundles.js';
import { clearLocal, clone, flushSave, getDb, replaceDb, save } from './db.js';
import { emit } from './events.js';
import { randomHex } from './rng.js';

function normHex(val) {
  return String(val || '').toLowerCase();
}

function pushActivity(db, { type, text, capsuleId = null, runnerId = null }) {
  const item = {
    id: `act_${randomHex(4)}`,
    at: new Date().toISOString(),
    type,
    text,
    capsuleId,
    runnerId,
  };
  db.activity.unshift(item);
  if (db.activity.length > 200) db.activity.length = 200;
  emit('activity:new', clone(item));
  return item;
}

export async function getWalletBalance(address = null) {
  if (!address) return 0n;
  return (await readEthBalance(address)) ?? 0n;
}

// ---------- Local capsule metadata & encrypted package export ----------

export async function saveCapsuleMeta(capsuleId, meta) {
  const db = await getDb();
  const key = normHex(capsuleId);
  db.capsuleMeta[key] = {
    capsuleId: key,
    title: meta.title || 'Untitled sealed capsule',
    kind: meta.kind || 'code',
    notes: meta.notes || '',
    deadlineHours: meta.deadlineHours || 48,
    rule: clone(meta.rule || {}),
    ruleHash: meta.ruleHash || '',
    files: clone(meta.files || []),
    algorithm: meta.algorithm || 'AES-GCM-256',
    ivHex: meta.ivHex || '',
    ciphertextSha256: meta.ciphertextSha256 || '',
    cipherHash: meta.cipherHash || '',
    bytes: meta.bytes || 0,
    previewHex: meta.previewHex || '',
    keyFingerprint: meta.keyFingerprint || '',
    keyJwk: clone(meta.keyJwk || null),
    savedAt: new Date().toISOString(),
  };
  pushActivity(db, { type: 'capsule', text: `Sealed capsule ${key.slice(0, 10)}…`, capsuleId: key });
  save();
  emit('capsule:updated', { id: key });
  return clone(db.capsuleMeta[key]);
}

export async function getCapsuleMeta(capsuleId) {
  const db = await getDb();
  const found = db.capsuleMeta[normHex(capsuleId)];
  return found ? clone(found) : null;
}

export async function getEncryptedBundleForCapsule(capsuleId) {
  const meta = await getCapsuleMeta(capsuleId);
  if (!meta?.ciphertextSha256) return null;
  return await getBundle(meta.ciphertextSha256);
}

export async function buildCapsulePackageJson(capsuleId) {
  const meta = await getCapsuleMeta(capsuleId);
  if (!meta || !meta.keyJwk) {
    throw {
      code: 'NOT_FOUND',
      message: 'Decryption key and metadata are not stored in this browser.',
    };
  }
  return {
    version: 1,
    capsuleId: meta.capsuleId,
    title: meta.title,
    kind: meta.kind,
    notes: meta.notes,
    rule: meta.rule,
    ruleHash: meta.ruleHash,
    files: meta.files,
    algorithm: meta.algorithm,
    ivHex: meta.ivHex,
    ciphertextSha256: meta.ciphertextSha256,
    cipherHash: meta.cipherHash,
    keyFingerprint: meta.keyFingerprint,
    keyJwk: meta.keyJwk,
  };
}

// ---------- On-chain enrichment helpers ----------

function mapHandleByAddress(runnerLogs) {
  const handles = new Map();
  for (const log of runnerLogs || []) {
    const addr = normHex(log.args?.runner);
    if (addr) {
      handles.set(addr, {
        address: log.args.runner,
        handle: log.args.handle,
        blockNumber: log.blockNumber,
        transactionHash: log.transactionHash,
        timestampMs: log.timestampMs || null,
      });
    }
  }
  return handles;
}

async function hydrateCapsulesFromLogs(sealedLogs, db, runnerLogs = null) {
  if (!sealedLogs?.length) return [];

  const [assignLogs, appliedLogs, verdictLogs, refundLogs, enrichedSealed] = await Promise.all([
    loadEvents('RunnerAssigned'),
    loadEvents('RunnerApplied'),
    loadEvents('VerdictSubmitted'),
    loadEvents('Refunded'),
    enrichBlockTimestamps(sealedLogs),
  ]);

  const [eAssign, eApplied, eVerdict, eRefund] = await Promise.all([
    enrichBlockTimestamps(assignLogs),
    enrichBlockTimestamps(appliedLogs),
    enrichBlockTimestamps(verdictLogs),
    enrichBlockTimestamps(refundLogs),
  ]);

  const liveMap = await getCapsulesBatch(sealedLogs.map((l) => l.args.id));
  const handlesMap = runnerLogs ? mapHandleByAddress(runnerLogs) : null;

  const assignById = new Map();
  for (const l of eAssign) assignById.set(normHex(l.args.id), l);

  const applicantsById = new Map();
  for (const l of eApplied) {
    const k = normHex(l.args.id);
    if (!applicantsById.has(k)) applicantsById.set(k, []);
    const arr = applicantsById.get(k);
    const rAddr = normHex(l.args.runner);
    if (!arr.some((x) => normHex(x.address) === rAddr)) {
      arr.push({
        address: l.args.runner,
        handle: handlesMap?.get(rAddr)?.handle || null,
        txHash: l.transactionHash,
        at: l.timestampMs ? new Date(l.timestampMs).toISOString() : null,
      });
    }
  }

  const verdictById = new Map();
  for (const l of eVerdict) verdictById.set(normHex(l.args.id), l);

  const refundById = new Map();
  for (const l of eRefund) refundById.set(normHex(l.args.id), l);

  return enrichedSealed.map((s) => {
    const id = s.args.id;
    const key = normHex(id);
    const live = liveMap.get(key);
    const meta = db.capsuleMeta[key] || null;
    const assignLog = assignById.get(key) || null;
    const verdictLog = verdictById.get(key) || null;
    const refundLog = refundById.get(key) || null;

    const status = live?.status && live.status !== 'none' ? live.status : 'sealed';
    const runnerAddr = live?.runner && live.runner !== '0x0000000000000000000000000000000000000000'
      ? live.runner
      : null;

    const createdIso = s.timestampMs ? new Date(s.timestampMs).toISOString() : (meta?.savedAt || new Date().toISOString());
    const verdictIso = verdictLog?.timestampMs ? new Date(verdictLog.timestampMs).toISOString() : null;
    const refundIso = refundLog?.timestampMs ? new Date(refundLog.timestampMs).toISOString() : null;
    const assignIso = assignLog?.timestampMs ? new Date(assignLog.timestampMs).toISOString() : null;
    const updatedIso = verdictIso || refundIso || assignIso || createdIso;

    return {
      id,
      title: meta?.title || 'Untitled capsule (metadata not in this browser)',
      hasLocalMeta: Boolean(meta),
      kind: meta?.kind || 'code',
      notes: meta?.notes || '',
      status,
      owner: live?.requester || s.args.requester,
      requester: live?.requester || s.args.requester,
      runnerId: runnerAddr,
      bountyWei: live?.bounty ?? BigInt(s.args.bounty ?? 0),
      feeWei: live?.fee ?? BigInt(s.args.fee ?? 0),
      deadline: live?.deadline ?? Number(s.args.deadline ?? 0),
      ruleHash: live?.ruleHash || s.args.ruleHash,
      cipherHash: live?.cipherHash || s.args.cipherHash,
      rule: meta?.rule || null,
      files: meta?.files || [],
      cipher: meta
        ? {
            algorithm: meta.algorithm,
            ivHex: meta.ivHex,
            ciphertextSha256: meta.ciphertextSha256,
            cipherHash: meta.cipherHash,
            bytes: meta.bytes,
            previewHex: meta.previewHex,
            keyFingerprint: meta.keyFingerprint,
          }
        : null,
      applicants: applicantsById.get(key) || [],
      sealTxHash: s.transactionHash,
      assignTxHash: assignLog?.transactionHash || null,
      verdictTxHash: verdictLog?.transactionHash || null,
      refundTxHash: refundLog?.transactionHash || null,
      verdict: verdictLog
        ? {
            passed: Boolean(verdictLog.args.passed),
            reportHash: verdictLog.args.reportHash,
            txHash: verdictLog.transactionHash,
            blockNumber: verdictLog.blockNumber,
            at: verdictIso,
          }
        : null,
      createdAt: createdIso,
      updatedAt: updatedIso,
      sealedAt: createdIso,
      assignedAt: assignIso,
    };
  });
}

// ---------- Public App Data API ----------

export async function getSummary(address = null) {
  const db = await getDb();
  const balanceWei = address ? await getWalletBalance(address) : 0n;

  if (!isEscrowConfigured()) {
    return {
      activeCount: 0,
      lockedTotalWei: 0n,
      passedCount: 0,
      failedCount: 0,
      spent30dWei: 0n,
      balanceWei,
      draftCount: db.drafts.length,
      recentVerdicts: [],
      protocol: null,
    };
  }

  const [protocol, sealedLogs, runnerLogs, verdictLogs] = await Promise.all([
    getProtocolSnapshot(address),
    address ? loadEvents('CapsuleSealed', { requester: address }) : loadEvents('CapsuleSealed'),
    loadEvents('RunnerRegistered'),
    loadEvents('VerdictSubmitted'),
  ]);

  const capsules = await hydrateCapsulesFromLogs(sealedLogs, db, runnerLogs);
  let activeCount = 0;
  let lockedTotalWei = 0n;
  let passedCount = 0;
  let failedCount = 0;
  let spent30dWei = 0n;

  for (const c of capsules) {
    if (c.status === 'sealed' || c.status === 'matched') {
      activeCount += 1;
      lockedTotalWei += BigInt(c.bountyWei) + BigInt(c.feeWei);
    } else if (c.status === 'passed') {
      passedCount += 1;
      spent30dWei += BigInt(c.bountyWei) + BigInt(c.feeWei);
    } else if (c.status === 'failed' || c.status === 'refunded') {
      if (c.status === 'failed') failedCount += 1;
    }
  }

  const handles = mapHandleByAddress(runnerLogs);
  const recentVerdicts = await enrichBlockTimestamps(verdictLogs.slice(-5).reverse());

  return {
    activeCount,
    lockedTotalWei,
    passedCount,
    failedCount,
    spent30dWei,
    balanceWei,
    draftCount: db.drafts.length,
    capsules,
    recentVerdicts: recentVerdicts.map((v) => ({
      id: v.transactionHash,
      capsuleId: v.args.id,
      passed: Boolean(v.args.passed),
      result: v.args.passed ? 'pass' : 'fail',
      reportHash: v.args.reportHash,
      txHash: v.transactionHash,
      blockNumber: v.blockNumber,
      signedAt: v.timestampMs ? new Date(v.timestampMs).toISOString() : null,
    })),
    protocol: {
      ...(protocol || {}),
      runnersCount: handles.size,
      verdictsCount: verdictLogs.length,
    },
  };
}

export async function listCapsules({ owner = null, status = null, kind = null, q = '' } = {}) {
  const db = await getDb();
  let items = db.drafts.map((d) => clone(d));

  if (isEscrowConfigured() && status !== 'draft') {
    const [sealedLogs, runnerLogs] = await Promise.all([
      owner ? loadEvents('CapsuleSealed', { requester: owner }) : loadEvents('CapsuleSealed'),
      loadEvents('RunnerRegistered'),
    ]);
    const onChainCaps = await hydrateCapsulesFromLogs(sealedLogs, db, runnerLogs);
    items = status === 'draft' ? items : [...onChainCaps, ...items];
  }

  if (owner) {
    const low = normHex(owner);
    items = items.filter((c) => !c.owner || normHex(c.owner) === low);
  }
  if (status && status !== 'all') {
    items = items.filter((c) => c.status === status);
  }
  if (kind && kind !== 'all') {
    items = items.filter((c) => c.kind === kind);
  }
  if (q && q.trim()) {
    const needle = q.trim().toLowerCase();
    items = items.filter(
      (c) => normHex(c.id).includes(needle) || String(c.title || '').toLowerCase().includes(needle)
    );
  }
  items.sort((a, b) => Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt));
  return { items, total: items.length };
}

export async function getCapsule(id) {
  const db = await getDb();
  const draft = db.drafts.find((d) => d.id === id);
  if (draft) return clone(draft);

  if (!isEscrowConfigured() || !String(id || '').startsWith('0x')) {
    return null;
  }

  const [live, sealedLogs, runnerLogs] = await Promise.all([
    readOnChainCapsule(id),
    loadEvents('CapsuleSealed', { id }),
    loadEvents('RunnerRegistered'),
  ]);
  if (!live || live.status === 'none') {
    if (!sealedLogs.length) return null;
  }
  if (sealedLogs.length) {
    const hydrated = await hydrateCapsulesFromLogs(sealedLogs, db, runnerLogs);
    return hydrated[0] || null;
  }
  const meta = db.capsuleMeta[normHex(id)] || null;
  return {
    id,
    title: meta?.title || 'Untitled capsule (metadata not in this browser)',
    hasLocalMeta: Boolean(meta),
    kind: meta?.kind || 'code',
    notes: meta?.notes || '',
    status: live.status,
    owner: live.requester,
    requester: live.requester,
    runnerId: live.runner !== '0x0000000000000000000000000000000000000000' ? live.runner : null,
    bountyWei: live.bounty,
    feeWei: live.fee,
    deadline: live.deadline,
    ruleHash: live.ruleHash,
    cipherHash: live.cipherHash,
    rule: meta?.rule || null,
    files: meta?.files || [],
    cipher: meta || null,
    applicants: [],
    createdAt: meta?.savedAt || new Date().toISOString(),
    updatedAt: meta?.savedAt || new Date().toISOString(),
  };
}

export async function createDraft(owner, partial = {}) {
  const db = await getDb();
  if (!owner) {
    throw { code: 'VALIDATION', message: 'Connect a wallet before creating a capsule.' };
  }
  const title = String(partial.title || '').trim();
  if (!title) {
    throw { code: 'VALIDATION', message: 'Capsule title is required.' };
  }
  const bountyWeiStr = String(partial.bountyWei || db.settings.defaultBountyWei || '10000000000000000');
  const now = new Date().toISOString();
  const id = `draft_${randomHex(4)}`;

  const draft = {
    id,
    title,
    kind: partial.kind || 'code',
    status: 'draft',
    owner,
    createdAt: now,
    updatedAt: now,
    bountyWei: bountyWeiStr,
    feeWei: '0',
    rule: clone(partial.rule || { type: 'tests-fail', summary: '', params: {}, runsRequired: 2 }),
    files: clone(partial.files || []),
    cipher: null,
    runnerId: partial.runnerId || null,
    deadlineHours: Number(partial.deadlineHours ?? db.settings.defaultDeadlineHours ?? 48),
    notes: String(partial.notes || ''),
  };

  db.drafts.unshift(draft);
  pushActivity(db, { type: 'capsule', text: `Saved local draft ${id}`, capsuleId: id });
  save();
  emit('capsule:updated', clone(draft));
  return clone(draft);
}

export async function updateDraft(id, patch = {}) {
  const db = await getDb();
  const draft = db.drafts.find((d) => d.id === id);
  if (!draft) {
    throw { code: 'NOT_FOUND', message: `Draft ${id} not found.` };
  }
  if (patch.title !== undefined) draft.title = String(patch.title).trim();
  if (patch.kind !== undefined) draft.kind = patch.kind;
  if (patch.bountyWei !== undefined) draft.bountyWei = String(patch.bountyWei);
  if (patch.rule !== undefined) draft.rule = clone(patch.rule);
  if (patch.deadlineHours !== undefined) draft.deadlineHours = Number(patch.deadlineHours);
  if (patch.notes !== undefined) draft.notes = String(patch.notes);
  if (patch.runnerId !== undefined) draft.runnerId = patch.runnerId;
  draft.updatedAt = new Date().toISOString();
  save();
  emit('capsule:updated', clone(draft));
  return clone(draft);
}

export async function deleteDraft(id) {
  const db = await getDb();
  const idx = db.drafts.findIndex((d) => d.id === id);
  if (idx === -1) {
    throw { code: 'NOT_FOUND', message: `Draft ${id} not found.` };
  }
  const [removed] = db.drafts.splice(idx, 1);
  pushActivity(db, { type: 'capsule', text: `Deleted local draft ${removed.id}`, capsuleId: removed.id });
  save();
  emit('capsule:updated', { id: removed.id, deleted: true });
  return true;
}

export async function listRunners() {
  if (!isEscrowConfigured()) return [];
  const db = await getDb();
  const savedSet = new Set((db.approvedRunners || []).map(normHex));

  const [regLogs, assignLogs, verdictLogs, sealedLogs] = await Promise.all([
    loadEvents('RunnerRegistered'),
    loadEvents('RunnerAssigned'),
    loadEvents('VerdictSubmitted'),
    loadEvents('CapsuleSealed'),
  ]);

  const enrichedReg = await enrichBlockTimestamps(regLogs);
  const byAddr = new Map();

  for (const log of enrichedReg) {
    const addr = log.args.runner;
    const key = normHex(addr);
    const existing = byAddr.get(key);
    byAddr.set(key, {
      id: addr,
      address: addr,
      handle: log.args.handle,
      joinedAt: existing?.joinedAt || (log.timestampMs ? new Date(log.timestampMs).toISOString() : null),
      txHash: log.transactionHash,
      savedByMe: savedSet.has(key),
      runs: 0,
      passes: 0,
      fails: 0,
      earnedWei: 0n,
    });
  }

  const bountyByCap = new Map();
  for (const s of sealedLogs) {
    bountyByCap.set(normHex(s.args.id), BigInt(s.args.bounty ?? 0));
  }

  const capRunner = new Map();
  for (const a of assignLogs) {
    const cKey = normHex(a.args.id);
    const rKey = normHex(a.args.runner);
    capRunner.set(cKey, rKey);
    const rec = byAddr.get(rKey);
    if (rec) rec.runs += 1;
  }

  for (const v of verdictLogs) {
    const cKey = normHex(v.args.id);
    const rKey = capRunner.get(cKey);
    const rec = rKey ? byAddr.get(rKey) : null;
    if (!rec) continue;
    if (v.args.passed) {
      rec.passes += 1;
      rec.earnedWei += bountyByCap.get(cKey) || 0n;
    } else {
      rec.fails += 1;
    }
  }

  return Array.from(byAddr.values()).map((r) => {
    const resolved = r.passes + r.fails;
    return {
      ...r,
      stats: {
        runs: r.runs,
        passes: r.passes,
        fails: r.fails,
        passRate: resolved > 0 ? r.passes / resolved : 0,
        earnedWei: r.earnedWei,
      },
    };
  });
}

export async function getRunner(address) {
  if (!address) return null;
  const all = await listRunners();
  const key = normHex(address);
  return all.find((r) => normHex(r.address) === key) || null;
}

export async function toggleApproveRunner(runnerAddress) {
  const db = await getDb();
  const key = normHex(runnerAddress);
  const idx = db.approvedRunners.findIndex((x) => normHex(x) === key);
  const savedByMe = idx === -1;
  if (savedByMe) db.approvedRunners.push(runnerAddress);
  else db.approvedRunners.splice(idx, 1);
  save();
  emit('db:changed', { type: 'runner', id: runnerAddress, savedByMe });
  return { id: runnerAddress, savedByMe };
}

export async function listVerdicts({ runner = null, capsuleId = null } = {}) {
  if (!isEscrowConfigured()) return { items: [], total: 0 };

  const [verdictLogs, assignLogs, sealedLogs, runnerLogs, paidLogs] = await Promise.all([
    loadEvents('VerdictSubmitted'),
    loadEvents('RunnerAssigned'),
    loadEvents('CapsuleSealed'),
    loadEvents('RunnerRegistered'),
    loadEvents('Paid'),
  ]);

  const enriched = await enrichBlockTimestamps(verdictLogs);
  const handles = mapHandleByAddress(runnerLogs);

  const assignMap = new Map();
  for (const a of assignLogs) assignMap.set(normHex(a.args.id), a.args.runner);

  const sealMap = new Map();
  for (const s of sealedLogs) sealMap.set(normHex(s.args.id), s.args);

  const paidByTx = new Map();
  for (const p of paidLogs) {
    const k = normHex(p.transactionHash);
    if (!paidByTx.has(k)) paidByTx.set(k, []);
    paidByTx.get(k).push({
      to: p.args.to,
      amount: BigInt(p.args.amount ?? 0),
      pushed: Boolean(p.args.pushed),
    });
  }

  let items = enriched.map((v) => {
    const capKey = normHex(v.args.id);
    const runnerAddr = assignMap.get(capKey) || sealMap.get(capKey)?.runner || null;
    const runnerHandle = runnerAddr ? handles.get(normHex(runnerAddr))?.handle || null : null;
    return {
      id: v.transactionHash,
      capsuleId: v.args.id,
      runnerId: runnerAddr,
      runnerHandle,
      passed: Boolean(v.args.passed),
      result: v.args.passed ? 'pass' : 'fail',
      reportHash: v.args.reportHash,
      txHash: v.transactionHash,
      blockNumber: v.blockNumber,
      signedAt: v.timestampMs ? new Date(v.timestampMs).toISOString() : null,
      bountyWei: BigInt(sealMap.get(capKey)?.bounty ?? 0),
      feeWei: BigInt(sealMap.get(capKey)?.fee ?? 0),
      payments: paidByTx.get(normHex(v.transactionHash)) || [],
    };
  });

  if (runner && runner !== 'all') {
    const rLow = normHex(runner);
    items = items.filter((v) => normHex(v.runnerId) === rLow);
  }
  if (capsuleId) {
    const cLow = normHex(capsuleId);
    items = items.filter((v) => normHex(v.capsuleId) === cLow);
  }

  items.sort((a, b) => Number(b.blockNumber || 0) - Number(a.blockNumber || 0));
  return { items, total: items.length };
}

export async function getVerdict(txHash) {
  const { items } = await listVerdicts();
  return items.find((v) => normHex(v.txHash) === normHex(txHash)) || null;
}

export async function listOpenJobs(myAddress) {
  if (!isEscrowConfigured()) return [];
  const db = await getDb();
  const [sealedLogs, runnerLogs] = await Promise.all([
    loadEvents('CapsuleSealed'),
    loadEvents('RunnerRegistered'),
  ]);
  const allCaps = await hydrateCapsulesFromLogs(sealedLogs, db, runnerLogs);
  const myLow = myAddress ? normHex(myAddress) : '';
  return allCaps.filter((c) => c.status === 'sealed' && normHex(c.requester) !== myLow);
}

export async function listMyJobs(myAddress) {
  if (!isEscrowConfigured() || !myAddress) return { assigned: [], payouts: [] };
  const db = await getDb();
  const myLow = normHex(myAddress);
  const [sealedLogs, runnerLogs, paidLogs] = await Promise.all([
    loadEvents('CapsuleSealed'),
    loadEvents('RunnerRegistered'),
    loadEvents('Paid', { to: myAddress }),
  ]);
  const allCaps = await hydrateCapsulesFromLogs(sealedLogs, db, runnerLogs);
  const assigned = allCaps.filter((c) => normHex(c.runnerId) === myLow);
  const payouts = (await enrichBlockTimestamps(paidLogs))
    .map((p) => ({
      to: p.args.to,
      amount: BigInt(p.args.amount ?? 0),
      pushed: Boolean(p.args.pushed),
      txHash: p.transactionHash,
      blockNumber: p.blockNumber,
      at: p.timestampMs ? new Date(p.timestampMs).toISOString() : null,
    }))
    .reverse();

  return { assigned, payouts };
}

export async function listWalletHistory(address) {
  if (!isEscrowConfigured() || !address) return [];
  const [sealed, refunded, paid, studio] = await Promise.all([
    loadEvents('CapsuleSealed', { requester: address }),
    loadEvents('Refunded', { requester: address }),
    loadEvents('Paid', { to: address }),
    loadEvents('StudioPurchased', { buyer: address }),
  ]);

  const combined = [...sealed, ...refunded, ...paid, ...studio];
  const enriched = await enrichBlockTimestamps(combined);

  return enriched
    .map((l) => {
      const at = l.timestampMs ? new Date(l.timestampMs).toISOString() : null;
      if (l.eventName === 'CapsuleSealed') {
        const total = BigInt(l.args.bounty ?? 0) + BigInt(l.args.fee ?? 0);
        return {
          type: 'lock',
          label: 'Escrow locked',
          capsuleId: l.args.id,
          amountWei: total,
          sign: '−',
          txHash: l.transactionHash,
          blockNumber: l.blockNumber,
          at,
        };
      }
      if (l.eventName === 'Refunded') {
        return {
          type: 'refund',
          label: 'Escrow refunded',
          capsuleId: l.args.id,
          amountWei: BigInt(l.args.amount ?? 0),
          sign: '+',
          txHash: l.transactionHash,
          blockNumber: l.blockNumber,
          at,
        };
      }
      if (l.eventName === 'StudioPurchased') {
        return {
          type: 'studio',
          label: 'Studio pass (30d)',
          capsuleId: null,
          amountWei: BigInt(l.args.price ?? 0),
          sign: '−',
          txHash: l.transactionHash,
          blockNumber: l.blockNumber,
          at,
        };
      }
      return {
        type: 'payout',
        label: l.args.pushed ? 'Runner payout' : 'Pending credit recorded',
        capsuleId: null,
        amountWei: BigInt(l.args.amount ?? 0),
        sign: '+',
        txHash: l.transactionHash,
        blockNumber: l.blockNumber,
        at,
      };
    })
    .sort((a, b) => Number(b.blockNumber || 0) - Number(a.blockNumber || 0));
}

export async function listActivity({ limit = 30, address = null } = {}) {
  const db = await getDb();
  const local = clone(db.activity).map((a) => ({ ...a, txHash: null }));

  if (!isEscrowConfigured() || !address) {
    return local.slice(0, limit);
  }

  const myLow = normHex(address);
  const [sealed, assigned, verdicts, refunds, paid] = await Promise.all([
    loadEvents('CapsuleSealed', { requester: address }),
    loadEvents('RunnerAssigned'),
    loadEvents('VerdictSubmitted'),
    loadEvents('Refunded', { requester: address }),
    loadEvents('Paid', { to: address }),
  ]);

  const userCapIds = new Set(sealed.map((s) => normHex(s.args.id)));
  const relevantAssign = assigned.filter((a) => userCapIds.has(normHex(a.args.id)) || normHex(a.args.runner) === myLow);
  const relevantVerdicts = verdicts.filter((v) => userCapIds.has(normHex(v.args.id)));

  const onChain = await enrichBlockTimestamps([...sealed, ...relevantAssign, ...relevantVerdicts, ...refunds, ...paid]);
  const chainItems = onChain
    .filter((l) => l.timestampMs)
    .map((l) => {
      const at = new Date(l.timestampMs).toISOString();
      if (l.eventName === 'CapsuleSealed') {
        return {
          id: `${l.transactionHash}:${l.logIndex}`,
          type: 'capsule',
          text: `Sealed capsule ${String(l.args.id).slice(0, 10)}… on-chain`,
          at,
          txHash: l.transactionHash,
          capsuleId: l.args.id,
        };
      }
      if (l.eventName === 'RunnerAssigned') {
        return {
          id: `${l.transactionHash}:${l.logIndex}`,
          type: 'run',
          text: `Runner ${String(l.args.runner).slice(0, 8)}… assigned to ${String(l.args.id).slice(0, 10)}…`,
          at,
          txHash: l.transactionHash,
          capsuleId: l.args.id,
        };
      }
      if (l.eventName === 'VerdictSubmitted') {
        return {
          id: `${l.transactionHash}:${l.logIndex}`,
          type: 'verdict',
          text: `Verdict ${l.args.passed ? 'PASS' : 'FAIL'} recorded for ${String(l.args.id).slice(0, 10)}…`,
          at,
          txHash: l.transactionHash,
          capsuleId: l.args.id,
        };
      }
      if (l.eventName === 'Refunded') {
        return {
          id: `${l.transactionHash}:${l.logIndex}`,
          type: 'refund',
          text: `Refunded capsule ${String(l.args.id).slice(0, 10)}…`,
          at,
          txHash: l.transactionHash,
          capsuleId: l.args.id,
        };
      }
      return {
        id: `${l.transactionHash}:${l.logIndex}`,
        type: 'wallet',
        text: 'Received ETH payout from escrow',
        at,
        txHash: l.transactionHash,
        capsuleId: null,
      };
    });

  const merged = [...chainItems, ...local].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return merged.slice(0, limit);
}

export async function getSettings() {
  const db = await getDb();
  return clone(db.settings);
}

export async function updateSettings(patch = {}) {
  const db = await getDb();
  db.settings = {
    ...db.settings,
    ...patch,
  };
  save();
  emit('settings:updated', clone(db.settings));
  return clone(db.settings);
}

export async function exportData() {
  const db = await getDb();
  flushSave();
  return JSON.stringify(db, null, 2);
}

export async function importData(json) {
  let parsed;
  try {
    parsed = typeof json === 'string' ? JSON.parse(json) : json;
  } catch {
    throw { code: 'VALIDATION', message: 'Invalid JSON file.' };
  }
  return await replaceDb(parsed);
}

export async function clearLocalData() {
  return await clearLocal();
}
