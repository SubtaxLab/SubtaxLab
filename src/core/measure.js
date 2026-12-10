/**
 * Document-space DOM measurement cache.
 * Stores bounding boxes relative to the top of the document so 3D render ticks
 * can compute viewport positions from Lenis scroll without forcing layout reflow.
 */
const rectCache = new Map();

export function measure(el) {
  if (!el) return null;
  let cached = rectCache.get(el);
  if (!cached) {
    cached = computeDocRect(el);
    rectCache.set(el, cached);
  }
  return cached;
}

export function computeDocRect(el) {
  const r = el.getBoundingClientRect();
  const scrollY = window.scrollY || window.pageYOffset || 0;
  const scrollX = window.scrollX || window.pageXOffset || 0;
  return {
    top: r.top + scrollY,
    left: r.left + scrollX,
    width: r.width,
    height: r.height,
    right: r.right + scrollX,
    bottom: r.bottom + scrollY,
  };
}

export function remeasureAll() {
  for (const el of rectCache.keys()) {
    if (el.isConnected) {
      rectCache.set(el, computeDocRect(el));
    } else {
      rectCache.delete(el);
    }
  }
}

export function docToWorld(docX, docY, scrollY, viewW, viewH) {
  const vx = docX;
  const vy = docY - scrollY;
  return {
    x: vx - viewW * 0.5,
    y: viewH * 0.5 - vy,
  };
}
