import { isFinePointer, isMobileViewport, isReducedMotion } from '../core/env.js';
import { generateColumnLines } from './generateText.js';

/**
 * Interactive particle text field with DOM fallback for coarse pointers / reduced motion.
 */
export function createTextField(container, initialText, seed) {
  if (!container) return null;

  let currentText = initialText;
  let canvas = null;
  let ctx = null;
  let particles = [];
  let isVisible = true;
  let isSleeping = false;
  let rafId = 0;
  let width = 0;
  let height = 0;
  let dpr = 1;

  // Pointer & shockwave state
  let pointerX = -9999;
  let pointerY = -9999;
  let pointerActive = false;
  let lastPointerMove = 0;
  let shockwave = null;

  const fontSizePx = 12.16; // 0.76rem
  const lineHeightPx = fontSizePx * 1.75;
  const colGapPx = 32; // 2rem

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        isVisible = entry.isIntersecting;
        if (isVisible && !isSleeping && canvas) {
          scheduleLoop();
        }
      }
    },
    { threshold: 0.01 }
  );
  io.observe(container);

  const wake = () => {
    if (!canvas) return;
    isSleeping = false;
    if (isVisible) scheduleLoop();
  };

  const renderDomFallback = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    canvas = null;
    ctx = null;
    particles = [];

    const rect = container.getBoundingClientRect();
    const colCount = isMobileViewport() ? 2 : 4;
    const gap = isMobileViewport() ? 16 : colGapPx;
    const colW = Math.max(80, (rect.width - gap * (colCount - 1)) / colCount);
    const charW = 7.3;
    const charsPerCol = Math.max(14, Math.floor(colW / charW));
    const linesPerCol = Math.max(12, Math.ceil(rect.height / lineHeightPx));

    const wrap = document.createElement('div');
    wrap.className = 'text-field__cols';
    wrap.setAttribute('aria-hidden', 'true');

    for (let c = 0; c < colCount; c++) {
      const pre = document.createElement('pre');
      pre.className = 'text-field__col';
      pre.textContent = generateColumnLines(currentText, seed + c * 101, charsPerCol, linesPerCol).join('\n');
      wrap.appendChild(pre);
    }

    container.innerHTML = '';
    container.appendChild(wrap);
  };

  const buildParticles = () => {
    const rect = container.getBoundingClientRect();
    width = Math.max(1, Math.floor(rect.width));
    height = Math.max(1, Math.floor(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'text-field__canvas';
      canvas.setAttribute('aria-hidden', 'true');
      container.innerHTML = '';
      container.appendChild(canvas);
      ctx = canvas.getContext('2d');
    }

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = `400 ${fontSizePx}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textBaseline = 'top';

    const charW = Math.max(6, ctx.measureText('M').width);
    const colCount = isMobileViewport() ? 2 : 4;
    const gap = isMobileViewport() ? 16 : colGapPx;
    const colW = Math.max(80, (width - gap * (colCount - 1)) / colCount);
    const charsPerCol = Math.max(14, Math.floor(colW / charW));
    const linesPerCol = Math.max(12, Math.floor(height / lineHeightPx));

    particles = [];
    for (let c = 0; c < colCount; c++) {
      const colX = c * (colW + gap);
      const lines = generateColumnLines(currentText, seed + c * 101, charsPerCol, linesPerCol);
      for (let r = 0; r < lines.length; r++) {
        const line = lines[r];
        const y = r * lineHeightPx;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === ' ') continue;
          const x = colX + i * charW;
          particles.push({
            homeX: x,
            homeY: y,
            x,
            y,
            vx: 0,
            vy: 0,
            char: ch,
          });
        }
      }
    }

    drawFrame();
  };

  const drawFrame = () => {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    ctx.font = `400 ${fontSizePx}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textBaseline = 'top';

    const bucket0 = []; // < 0.5
    const bucket1 = []; // < 6
    const bucket2 = []; // < 14
    const bucket3 = []; // >= 14

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const disp = Math.hypot(p.x - p.homeX, p.y - p.homeY);
      if (disp < 0.5) bucket0.push(p);
      else if (disp < 6) bucket1.push(p);
      else if (disp < 14) bucket2.push(p);
      else bucket3.push(p);
    }

    if (bucket0.length) {
      ctx.fillStyle = 'rgba(238, 241, 244, 0.17)';
      for (let i = 0; i < bucket0.length; i++) {
        const p = bucket0[i];
        ctx.fillText(p.char, p.x, p.y);
      }
    }

    if (bucket1.length) {
      ctx.fillStyle = 'rgba(238, 241, 244, 0.45)';
      for (let i = 0; i < bucket1.length; i++) {
        const p = bucket1[i];
        ctx.fillText(p.char, p.x, p.y);
      }
    }

    if (bucket2.length) {
      ctx.fillStyle = 'rgba(43, 255, 198, 0.65)';
      for (let i = 0; i < bucket2.length; i++) {
        const p = bucket2[i];
        ctx.fillText(p.char, p.x, p.y);
      }
    }

    if (bucket3.length) {
      ctx.fillStyle = '#2BFFC6';
      for (let i = 0; i < bucket3.length; i++) {
        const p = bucket3[i];
        ctx.fillText(p.char, p.x, p.y);
      }
    }
  };

  const step = (now) => {
    rafId = 0;
    if (!canvas || !isVisible || isSleeping) return;

    let maxDisp = 0;
    let maxSpeed = 0;

    let shockStrength = 0;
    if (shockwave) {
      const elapsed = now - shockwave.start;
      if (elapsed >= 600) {
        shockwave = null;
      } else {
        shockStrength = 1 - elapsed / 600;
      }
    }

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      if (pointerActive) {
        const dx = p.x - pointerX;
        const dy = p.y - pointerY;
        const d = Math.hypot(dx, dy);
        if (d < 150 && d > 0.001) {
          const factor = 1 - d / 150;
          const force = factor * factor * 6;
          p.vx += (dx / d) * force;
          p.vy += (dy / d) * force;
        }
      }

      if (shockwave && shockStrength > 0) {
        const dx = p.x - shockwave.x;
        const dy = p.y - shockwave.y;
        const d = Math.hypot(dx, dy);
        if (d < 320 && d > 0.001) {
          const factor = 1 - d / 320;
          const force = factor * factor * 6 * 5 * shockStrength;
          p.vx += (dx / d) * force;
          p.vy += (dy / d) * force;
        }
      }

      p.vx += (p.homeX - p.x) * 0.05;
      p.vy += (p.homeY - p.y) * 0.05;
      p.vx *= 0.84;
      p.vy *= 0.84;
      p.x += p.vx;
      p.y += p.vy;

      const disp = Math.hypot(p.x - p.homeX, p.y - p.homeY);
      const speed = Math.hypot(p.vx, p.vy);
      if (disp > maxDisp) maxDisp = disp;
      if (speed > maxSpeed) maxSpeed = speed;
    }

    drawFrame();

    const pointerIdle = !pointerActive || (now - lastPointerMove > 160);
    if (!shockwave && pointerIdle && maxSpeed < 0.05) {
      if (!pointerActive && maxDisp < 0.3) {
        // Snap cleanly to home and go idle
        for (let i = 0; i < particles.length; i++) {
          particles[i].x = particles[i].homeX;
          particles[i].y = particles[i].homeY;
          particles[i].vx = 0;
          particles[i].vy = 0;
        }
        drawFrame();
      }
      isSleeping = true;
      return;
    }

    scheduleLoop();
  };

  const scheduleLoop = () => {
    if (!rafId && isVisible && !isSleeping) {
      rafId = requestAnimationFrame(step);
    }
  };

  const useParticles = () => isFinePointer() && !isReducedMotion();

  const rebuild = () => {
    if (useParticles()) {
      buildParticles();
      isSleeping = true;
    } else {
      renderDomFallback();
    }
  };

  const parentSection = container.parentElement || container;

  parentSection.addEventListener(
    'pointermove',
    (e) => {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (x >= 0 && y >= 0 && x <= rect.width && y <= rect.height) {
        pointerX = x;
        pointerY = y;
        pointerActive = true;
        lastPointerMove = performance.now();
        wake();
      } else {
        if (pointerActive) {
          pointerActive = false;
          wake();
        }
      }
    },
    { passive: true }
  );

  parentSection.addEventListener(
    'pointerleave',
    () => {
      if (pointerActive) {
        pointerActive = false;
        wake();
      }
    },
    { passive: true }
  );

  parentSection.addEventListener(
    'click',
    (e) => {
      if (!canvas) return;
      if (e.target.closest('a, button, input, textarea')) return;
      const rect = canvas.getBoundingClientRect();
      shockwave = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        start: performance.now(),
      };
      wake();
    },
    { passive: true }
  );

  rebuild();

  return {
    rebuild,
    setText(newText, crossfade = false) {
      currentText = newText;
      if (!crossfade) {
        rebuild();
        return;
      }
      container.classList.add('is-fading');
      setTimeout(() => {
        rebuild();
        container.classList.remove('is-fading');
      }, 250);
    },
    destroy() {
      io.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    },
  };
}
