const bus = new Map();

export function on(event, handler) {
  if (!bus.has(event)) {
    bus.set(event, new Set());
  }
  bus.get(event).add(handler);
  return () => off(event, handler);
}

export function off(event, handler) {
  bus.get(event)?.delete(handler);
}

export function emit(event, payload) {
  const set = bus.get(event);
  if (!set) return;
  for (const fn of Array.from(set)) {
    try {
      fn(payload);
    } catch {
      // Isolate listener errors
    }
  }
}
