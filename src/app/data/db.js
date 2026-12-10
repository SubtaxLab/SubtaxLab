import { NETWORK } from '../../shared/chain/config.js';
import { toast } from '../ui/toast.js';
import { emit } from './events.js';

let activeKey = 'subtexlab.local.0.anon';
let state = null;
let saveTimer = 0;
let storageBound = false;

export function clone(obj) {
  if (obj === undefined || obj === null) return obj;
  if (typeof structuredClone === 'function') {
    return structuredClone(obj);
  }
  return JSON.parse(JSON.stringify(obj));
}

export function buildStorageKey(chainId, address) {
  const cid = chainId || NETWORK.id;
  const addr = address ? String(address).toLowerCase() : 'anon';
  return `subtexlab.local.${cid}.${addr}`;
}

export function createEmptyLocalState() {
  return {
    version: 1,
    createdAt: new Date().toISOString(),
    drafts: [],
    capsuleMeta: {},
    approvedRunners: [],
    activity: [],
    settings: {
      displayName: '',
      defaultBountyWei: '10000000000000000', // 0.01 ETH
      defaultDeadlineHours: 48,
      defaultRunsRequired: 2,
      defaultKind: 'code',
      notifyOnVerdict: true,
      notifyOnStageChange: false,
      soundOnPass: false,
      onboardingDismissed: false,
      hasVerified: false,
    },
  };
}

function validateShape(obj) {
  if (!obj || typeof obj !== 'object') return 'root object';
  if (obj.version !== 1) return 'version';
  if (!Array.isArray(obj.drafts)) return 'drafts';
  if (!obj.capsuleMeta || typeof obj.capsuleMeta !== 'object' || Array.isArray(obj.capsuleMeta)) {
    return 'capsuleMeta';
  }
  if (!Array.isArray(obj.approvedRunners)) return 'approvedRunners';
  if (!Array.isArray(obj.activity)) return 'activity';
  if (!obj.settings || typeof obj.settings !== 'object' || Array.isArray(obj.settings)) {
    return 'settings';
  }
  return null;
}

function writeNow() {
  if (!state) return;
  try {
    localStorage.setItem(activeKey, JSON.stringify(state));
  } catch (err) {
    if (err && (err.name === 'QuotaExceededError' || err.code === 22)) {
      if (state.activity.length > 40) {
        state.activity = state.activity.slice(0, 40);
        try {
          localStorage.setItem(activeKey, JSON.stringify(state));
          return;
        } catch {
          // Ignore
        }
      }
      toast('Browser storage quota reached', { variant: 'warn' });
    }
  }
}

export function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeNow, 100);
}

export function flushSave() {
  clearTimeout(saveTimer);
  writeNow();
}

function bindStorageSync() {
  if (storageBound) return;
  storageBound = true;
  window.addEventListener('storage', (e) => {
    if (e.key !== activeKey || !e.newValue) return;
    try {
      const parsed = JSON.parse(e.newValue);
      if (validateShape(parsed) === null) {
        state = parsed;
        emit('db:changed', { source: 'storage' });
      }
    } catch {
      // Ignore malformed value
    }
  });
}

export async function loadForScope(chainId, address) {
  bindStorageSync();
  const nextKey = buildStorageKey(chainId, address);
  if (state && nextKey === activeKey) return state;

  activeKey = nextKey;
  let corrupted = false;
  try {
    const raw = localStorage.getItem(activeKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (validateShape(parsed) === null) {
        state = parsed;
        return state;
      }
      corrupted = true;
    }
  } catch {
    corrupted = true;
  }

  state = createEmptyLocalState();
  writeNow();
  if (corrupted) {
    toast('Corrupted local metadata was reset', { variant: 'warn' });
  }
  return state;
}

export async function getDb() {
  if (!state) {
    return await loadForScope(NETWORK.id, null);
  }
  return state;
}

export async function replaceDb(nextState) {
  const badField = validateShape(nextState);
  if (badField) {
    throw {
      code: 'VALIDATION',
      message: `Invalid JSON: missing or invalid top-level field "${badField}".`,
    };
  }
  state = clone(nextState);
  flushSave();
  emit('db:changed', { source: 'import' });
  return clone(state);
}

export async function clearLocal() {
  clearTimeout(saveTimer);
  try {
    localStorage.removeItem(activeKey);
  } catch {
    // Ignore
  }
  state = createEmptyLocalState();
  writeNow();
  emit('db:changed', { source: 'clear' });
  return clone(state);
}
