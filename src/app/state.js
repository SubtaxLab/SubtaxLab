const initialState = {
  wallet: {
    connected: false,
    address: null,
    chainId: null,
    ensName: null,
    icon: null,
    connectorName: null,
    balanceWei: null,
  },
  counts: {
    capsules: null,
    jobs: null,
  },
  role: {
    isArbiter: false,
    isOwner: false,
  },
  notifications: [],
  paletteProviders: [],
  route: {
    path: '#/dashboard',
    name: 'dashboard',
    params: {},
    query: {},
  },
};

const listeners = new Map();

export const store = {
  get(key) {
    return key ? initialState[key] : initialState;
  },

  set(key, value) {
    initialState[key] = value;
    this.emit(key, value);
    this.emit('*', initialState);
  },

  subscribe(key, fn) {
    if (!listeners.has(key)) {
      listeners.set(key, new Set());
    }
    listeners.get(key).add(fn);
    return () => listeners.get(key)?.delete(fn);
  },

  emit(key, payload) {
    const set = listeners.get(key);
    if (!set) return;
    for (const fn of set) {
      fn(payload);
    }
  },

  addNotification(entry) {
    const next = [entry, ...initialState.notifications].slice(0, 6);
    this.set('notifications', next);
  },
};
