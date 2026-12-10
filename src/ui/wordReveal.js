import { isReducedMotion } from '../core/env.js';
import { clamp } from '../core/math.js';
import { measure } from '../core/measure.js';
import { onScrollChange } from '../core/scroll.js';

export function initWordReveal() {
  const container = document.getElementById('manifesto-lede');
  if (!container) return;

  const words = Array.from(container.querySelectorAll('.word-reveal__word'));
  const boldGroups = Array.from(container.querySelectorAll('.manifesto__bold')).map((el) => ({
    el,
    words: Array.from(el.querySelectorAll('.word-reveal__word')),
  }));

  if (!words.length) return;

  if (isReducedMotion()) {
    words.forEach((w) => w.classList.add('is-lit'));
    boldGroups.forEach((g) => g.el.classList.add('fx-grad'));
    return;
  }

  measure(container);

  const update = (scrollY) => {
    const rect = measure(container);
    const vh = window.innerHeight;
    const topViewport = rect.top - scrollY;
    const startY = vh * 0.85;
    const endY = vh * 0.25;
    const progress = clamp((startY - topViewport) / Math.max(1, startY - endY), 0, 1);

    const litCount = Math.floor(progress * words.length);
    for (let i = 0; i < words.length; i++) {
      words[i].classList.toggle('is-lit', i < litCount);
    }

    for (const group of boldGroups) {
      const allLit = group.words.every((w) => w.classList.contains('is-lit'));
      group.el.classList.toggle('fx-grad', allLit);
    }
  };

  onScrollChange(({ scroll }) => update(scroll));
  update(window.scrollY || 0);
}
