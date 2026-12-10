import { isReducedMotion } from '../core/env.js';

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+=/<>';
const activeAnimations = new WeakMap();

export function scrambleText(el, duration = 600) {
  if (!el || isReducedMotion()) return;

  const original = el.dataset.scrambleOriginal ?? el.textContent;
  el.dataset.scrambleOriginal = original;

  const existing = activeAnimations.get(el);
  if (existing && existing.running) {
    return;
  }

  const state = { running: true, rafId: 0 };
  activeAnimations.set(el, state);

  const start = performance.now();
  const len = original.length;

  const tick = (now) => {
    const progress = Math.min(1, (now - start) / duration);
    const resolvedCount = Math.floor(progress * len);

    let out = '';
    for (let i = 0; i < len; i++) {
      const ch = original[i];
      if (ch === ' ' || ch === '\n' || ch === '\t') {
        out += ch;
      } else if (i < resolvedCount) {
        out += ch;
      } else {
        const randIdx = Math.floor(Math.random() * CHARS.length);
        out += CHARS[randIdx];
      }
    }

    el.textContent = out;

    if (progress < 1) {
      state.rafId = requestAnimationFrame(tick);
    } else {
      el.textContent = original;
      state.running = false;
    }
  };

  state.rafId = requestAnimationFrame(tick);
}

export function initScramble() {
  const hoverEls = document.querySelectorAll('[data-scramble="hover"]');
  for (const el of hoverEls) {
    el.dataset.scrambleOriginal = el.textContent;
    el.addEventListener('mouseenter', () => scrambleText(el));
    el.addEventListener('focus', () => scrambleText(el));
  }

  const revealEls = document.querySelectorAll('[data-scramble="reveal"]');
  if (revealEls.length && !isReducedMotion()) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            scrambleText(entry.target);
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.2 }
    );
    revealEls.forEach((el) => {
      el.dataset.scrambleOriginal = el.textContent;
      io.observe(el);
    });
  }
}
