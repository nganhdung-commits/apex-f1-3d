export function createEventBus() {
  const listeners = new Map();

  function on(event, fn) {
    if (typeof fn !== 'function') return () => {};
    let list = listeners.get(event);
    if (!list) {
      list = [];
      listeners.set(event, list);
    }
    if (!list.includes(fn)) list.push(fn);
    return () => off(event, fn);
  }

  function off(event, fn) {
    const list = listeners.get(event);
    if (!list) return;
    const idx = list.indexOf(fn);
    if (idx >= 0) list.splice(idx, 1);
    if (list.length === 0) listeners.delete(event);
  }

  function emit(event, payload) {
    const list = listeners.get(event);
    if (!list || list.length === 0) return;
    const snapshot = list.slice();
    for (let i = 0; i < snapshot.length; i++) {
      try {
        snapshot[i](payload);
      } catch (err) {
        console.warn('[APEX EventBus]', event, err);
      }
    }
  }

  function clear() {
    listeners.clear();
  }

  return { on, off, emit, clear };
}
