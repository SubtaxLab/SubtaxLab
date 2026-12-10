import { CONTENT } from '../content.js';
import { isReducedMotion } from '../core/env.js';
import { clamp } from '../core/math.js';
import { logoSVG } from '../shared/logo.js';

/**
 * Runs the boot preloader synced with readiness promises.
 * Guarantees minimum 0.4s (or 0.2s under reduced motion) and never hangs past 4s.
 */
export function runPreloader(readyPromise, onComplete) {
  const el = document.getElementById('preloader');
  if (!el) {
    onComplete?.();
    return;
  }

  el.innerHTML = `
    <div class="preloader__center">
      <div class="preloader__logo">${logoSVG('pre', 'preloader')}</div>
    </div>
    <div class="preloader__bottom">
      <div class="preloader__counter" id="pre-counter">000</div>
      <div class="mono preloader__status">${CONTENT.preloader.status}</div>
    </div>
  `;

  const counterEl = document.getElementById('pre-counter');
  const reduced = isReducedMotion();
  const minMs = reduced ? 200 : 400;
  const maxMs = 4000;
  const countDuration = reduced ? 200 : 500;
  const start = performance.now();

  let assetsDone = false;
  let finished = false;

  Promise.race([
    readyPromise,
    new Promise((resolve) => setTimeout(resolve, maxMs)),
  ]).then(() => {
    assetsDone = true;
  });

  const finish = () => {
    if (finished) return;
    finished = true;
    if (counterEl) counterEl.textContent = '100';
    el.classList.add('is-leaving');

    const cleanup = () => {
      if (el.parentNode) el.parentNode.removeChild(el);
      onComplete?.();
    };

    const onEnd = (e) => {
      if (e.target !== el) return;
      el.removeEventListener('transitionend', onEnd);
      cleanup();
    };

    el.addEventListener('transitionend', onEnd);
    setTimeout(cleanup, reduced ? 350 : 1000);
  };

  const step = (now) => {
    if (finished) return;
    const elapsed = now - start;
    const rawProgress = clamp(elapsed / countDuration, 0, 1);
    const visualCap = assetsDone ? 100 : 94;
    const val = Math.min(visualCap, Math.floor(rawProgress * 100));
    if (counterEl) {
      counterEl.textContent = String(val).padStart(3, '0');
    }

    if ((assetsDone && elapsed >= minMs && rawProgress >= 1) || elapsed >= maxMs) {
      finish();
      return;
    }

    requestAnimationFrame(step);
  };

  requestAnimationFrame(step);
}
