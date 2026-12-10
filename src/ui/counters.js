import { isReducedMotion } from '../core/env.js';

export function initCounters() {
  const counters = document.querySelectorAll('[data-counter]');
  if (!counters.length) return;

  if (isReducedMotion()) return;

  const animateCounter = (el) => {
    const target = Number(el.dataset.counter) || 0;
    const pad = Number(el.dataset.counterPad) || 0;
    const duration = 1500;
    const start = performance.now();

    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      const val = Math.round(eased * target);
      el.textContent = pad ? String(val).padStart(pad, '0') : String(val);
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        el.textContent = pad ? String(target).padStart(pad, '0') : String(target);
      }
    };

    el.textContent = pad ? '0'.repeat(pad) : '0';
    requestAnimationFrame(step);
  };

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          animateCounter(entry.target);
          io.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.25 }
  );

  counters.forEach((el) => io.observe(el));
}
