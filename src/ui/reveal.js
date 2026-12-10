import { isReducedMotion } from '../core/env.js';

/**
 * Splits element text into unbroken .word spans and animated .ch spans.
 */
export function prepareSplitText(el) {
  if (!el || el.dataset.splitReady === '1') return;
  const fullText = el.textContent.trim();
  el.dataset.splitReady = '1';
  if (!el.getAttribute('aria-label')) {
    el.setAttribute('aria-label', fullText);
  }

  let charIndex = 0;
  const nodes = Array.from(el.childNodes);
  el.innerHTML = '';

  const appendTextTokens = (text, parentTarget) => {
    const tokens = text.split(/(\s+)/);
    for (const token of tokens) {
      if (!token) continue;
      if (/^\s+$/.test(token)) {
        parentTarget.appendChild(document.createTextNode(' '));
        continue;
      }
      const wordSpan = document.createElement('span');
      wordSpan.className = 'word';
      wordSpan.setAttribute('aria-hidden', 'true');
      for (const ch of token) {
        const chSpan = document.createElement('span');
        chSpan.className = 'ch';
        chSpan.textContent = ch;
        chSpan.style.setProperty('--ch-delay', `${charIndex * 25}ms`);
        wordSpan.appendChild(chSpan);
        charIndex += 1;
      }
      parentTarget.appendChild(wordSpan);
    }
  };

  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      appendTextTokens(node.textContent, el);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const clone = node.cloneNode(false);
      clone.setAttribute('aria-hidden', 'true');
      appendTextTokens(node.textContent, clone);
      el.appendChild(clone);
    }
  }
}

export function triggerSplit(el) {
  if (!el) return;
  el.classList.add('is-split-visible');
}

export function initReveals() {
  const reduced = isReducedMotion();

  document.querySelectorAll('[data-split]').forEach((el) => {
    prepareSplitText(el);
    if (reduced) {
      triggerSplit(el);
    }
  });

  if (!reduced) {
    const splitAuto = document.querySelectorAll('[data-split="auto"]');
    if (splitAuto.length) {
      const splitIO = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              triggerSplit(entry.target);
              splitIO.unobserve(entry.target);
            }
          }
        },
        { threshold: 0.15 }
      );
      splitAuto.forEach((el) => splitIO.observe(el));
    }
  }

  // Generic reveal elements
  const revealEls = document.querySelectorAll('[data-reveal]');
  if (reduced) {
    revealEls.forEach((el) => el.classList.add('is-revealed'));
    return;
  }

  document.querySelectorAll('[data-reveal-group]').forEach((group) => {
    const children = group.querySelectorAll('[data-reveal]');
    children.forEach((child, idx) => {
      child.style.setProperty('--reveal-delay', `${idx * 100}ms`);
    });
  });

  const revealIO = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          revealIO.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.15 }
  );

  revealEls.forEach((el) => revealIO.observe(el));
}

export function triggerHeroSplits() {
  document.querySelectorAll('[data-split="hero"]').forEach((el, idx) => {
    setTimeout(() => triggerSplit(el), idx * 90);
  });
}
