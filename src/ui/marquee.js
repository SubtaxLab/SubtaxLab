import { isStaticMode } from '../core/env.js';
import { clamp } from '../core/math.js';
import { onTick } from '../core/scroll.js';

export function initMarquee() {
  const track = document.querySelector('.marquee__track');
  const firstGroup = document.querySelector('.marquee__group');
  if (!track || !firstGroup) return;

  let offset = 0;
  let lastTime = 0;
  let speedMult = 1;
  let groupWidth = firstGroup.getBoundingClientRect().width;

  const updateWidth = () => {
    groupWidth = firstGroup.getBoundingClientRect().width;
    if (isStaticMode()) {
      track.style.transform = '';
    }
  };

  window.addEventListener('resize', updateWidth, { passive: true });

  onTick((time, scrollState) => {
    if (isStaticMode() || groupWidth <= 0) return;

    if (!lastTime) {
      lastTime = time;
      return;
    }

    const dt = Math.min(0.05, (time - lastTime) / 1000);
    lastTime = time;

    const targetMult = 1 + clamp(Math.abs(scrollState.velocity) * 0.08, 0, 2);
    speedMult += (targetMult - speedMult) * 0.1;

    const basePxPerSec = groupWidth / 40;
    offset = (offset + basePxPerSec * speedMult * dt) % groupWidth;
    track.style.transform = `translate3d(${-offset}px, 0, 0)`;
  });

  return { refresh: updateWidth };
}
