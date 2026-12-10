import { clamp } from './math.js';
import { measure } from './measure.js';
import { isStaticMode } from './env.js';

const pinRegistry = [];

export function registerPins() {
  pinRegistry.length = 0;
  const sections = document.querySelectorAll('.pin[data-pin]');
  for (const el of sections) {
    const extraVh = Number(el.dataset.pin) || 200;
    el.style.setProperty('--pin-vh', String(extraVh));
    const inner = el.querySelector('.pin__inner');
    measure(el);
    if (inner) measure(inner);
    pinRegistry.push({ el, inner, progress: 0 });
  }
}

export function updatePins(scrollY) {
  const staticMode = isStaticMode();
  for (const entry of pinRegistry) {
    if (staticMode) {
      entry.progress = 0;
      continue;
    }
    const secRect = measure(entry.el);
    const innerRect = entry.inner ? measure(entry.inner) : null;
    const innerHeight = innerRect ? innerRect.height : window.innerHeight;
    const span = Math.max(1, secRect.height - innerHeight);
    entry.progress = clamp((scrollY - secRect.top) / span, 0, 1);
  }
}

export function getPinProgress(id) {
  for (const entry of pinRegistry) {
    if (entry.el.id === id) return entry.progress;
  }
  return 0;
}
