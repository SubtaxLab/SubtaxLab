import * as THREE from 'three';
import { CONTENT } from '../content.js';
import { isFinePointer, isStaticMode } from '../core/env.js';
import { bezier3, clamp, lerp, range, seg, smootherstep } from '../core/math.js';
import { docToWorld, measure } from '../core/measure.js';
import { getPinProgress } from '../core/pins.js';
import { createCore, createMiniCore } from './core.js';
import { createMonolith } from './monolith.js';
import { createVault } from './vault.js';

const HERO_X_PCT = [0.16, 0.36, 0.56, 0.78, 1.0];
const HERO_CORE_END = [0.51, 0.565, 0.625, 0.685, 0.745];
const HERO_SCATTER_EULER = new THREE.Euler(
  THREE.MathUtils.degToRad(12),
  THREE.MathUtils.degToRad(-12),
  THREE.MathUtils.degToRad(-10),
  'XYZ'
);
const MONOLITH_STARTS = [0.01, 0.17, 0.33, 0.49, 0.65];
const SEEDED_MINI_SPINS = [
  { rx: 3.8, ry: -4.2, rz: 2.6 },
  { rx: -3.2, ry: 4.8, rz: -3.1 },
  { rx: 4.5, ry: 3.1, rz: -4.4 },
  { rx: -4.1, ry: -3.5, rz: 3.7 },
  { rx: 3.4, ry: -4.7, rz: 2.9 },
];

export function createChoreography(stage, textures) {
  const { scene, requestRender } = stage;

  const cores = Array.from({ length: 5 }, (_, i) => {
    const c = createCore(i, textures);
    c.group.visible = false;
    scene.add(c.group);
    return c;
  });

  const miniCores = Array.from({ length: 5 }, (_, i) => {
    const mc = createMiniCore(i, textures);
    mc.group.visible = false;
    scene.add(mc.group);
    return mc;
  });

  const vault = createVault(textures);
  vault.group.visible = false;
  scene.add(vault.group);

  const monolith = createMonolith();
  monolith.group.visible = false;
  scene.add(monolith.group);

  // Reusable temporaries (never allocate in tick)
  const tmpP0 = new THREE.Vector3();
  const tmpP1 = new THREE.Vector3();
  const tmpP2 = new THREE.Vector3();
  const tmpP3 = new THREE.Vector3();
  const tmpOut = new THREE.Vector3();
  const tmpStack = new THREE.Vector3();
  const tmpSlotWorld = new THREE.Vector3();
  const tmpQuatStart = new THREE.Quaternion().setFromEuler(HERO_SCATTER_EULER);
  const tmpQuatEnd = new THREE.Quaternion();
  const tmpFlipY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

  // Pointer parallax for monolith
  let targetMouseX = 0;
  let targetMouseY = 0;
  let smoothMouseX = 0;
  let smoothMouseY = 0;

  window.addEventListener(
    'pointermove',
    (e) => {
      if (!isFinePointer() || isStaticMode()) return;
      targetMouseX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      targetMouseY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      requestRender();
    },
    { passive: true }
  );

  // Cache lab line 2 width baseline
  let labLine2BaseRight = 0;
  const measureLabLine = () => {
    const line2 = document.getElementById('lab-line2');
    if (!line2) return;
    const prev = line2.style.transform;
    line2.style.transform = '';
    const r = line2.getBoundingClientRect();
    labLine2BaseRight = r.right;
    line2.style.transform = prev;
  };
  measureLabLine();

  const updateLabHeadlineSlide = (b, viewW) => {
    const line2 = document.getElementById('lab-line2');
    if (!line2) return;
    if (isStaticMode()) {
      line2.style.transform = '';
      return;
    }
    const maxShift = Math.max(0, viewW - 32 - labLine2BaseRight);
    const t = seg(b, 0, 0.25);
    line2.style.transform = `translate3d(${(maxShift * t).toFixed(2)}px, 0, 0)`;
  };

  let lastLoadedCount = -1;
  const updateMonolithCounter = (count) => {
    if (count === lastLoadedCount) return;
    lastLoadedCount = count;
    const el = document.getElementById('monolith-counter');
    if (el) {
      el.textContent = `${CONTENT.monolith.counterPrefix} ${count}/5`;
    }
  };

  const syncHtmlMonolithMark = (showHtml) => {
    const wrap = document.getElementById('monolith-mark-wrap');
    if (!wrap) return;
    wrap.classList.toggle('is-3d-active', !showHtml);
  };

  /**
   * Pure function deriving every 3D object's transform from current scrollY.
   */
  const update = (scrollY) => {
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const staticMode = isStaticMode();

    const heroEl = document.getElementById('hero');
    const heroBarEl = document.getElementById('hero-bar');
    const pipelineEl = document.getElementById('pipeline');
    const labEl = document.getElementById('lab');
    const monolithEl = document.getElementById('monolith');
    const monolithMarkEl = document.getElementById('monolith-mark-wrap');

    const heroRect = measure(heroEl);
    const barRect = measure(heroBarEl);
    const pipeRect = measure(pipelineEl);
    const labRect = measure(labEl);
    const monoRect = measure(monolithEl);
    const markRect = measure(monolithMarkEl);

    // Hide everything first; active section claims ownership
    for (let i = 0; i < 5; i++) {
      cores[i].group.visible = false;
      miniCores[i].group.visible = false;
    }
    vault.group.visible = false;
    monolith.group.visible = false;

    const baseHeroDiam = Math.min(viewW * 0.22, 260);

    // Static fallback mode (mobile or reduced motion): only static hero scatter that scrolls away
    if (staticMode) {
      syncHtmlMonolithMark(true);
      updateMonolithCounter(0);
      if (heroRect) {
        const heroBottomVis = heroRect.bottom - scrollY;
        if (heroBottomVis > -100 && scrollY < heroRect.bottom + 120) {
          const scatterDocY = heroRect.top + Math.min(viewH * 0.82, heroRect.height * 0.78);
          for (let i = 0; i < 5; i++) {
            const depthScale = lerp(1.02, 2.45, i / 4);
            const diam = Math.min(baseHeroDiam * depthScale, viewW * 0.42);
            const docX = HERO_X_PCT[i] * viewW;
            const wPos = docToWorld(docX, scatterDocY, scrollY, viewW, viewH);
            cores[i].group.visible = true;
            cores[i].group.position.set(wPos.x, wPos.y, i * 10);
            cores[i].setScalePx(diam);
            cores[i].tilt.quaternion.copy(tmpQuatStart);
          }
        }
      }
      return;
    }

    syncHtmlMonolithMark(true);

    // =========================================================================
    // 10.1 HERO CHOREOGRAPHY
    // =========================================================================
    const heroSpan = heroRect ? Math.max(1, heroRect.height - viewH) : viewH;
    const h = heroRect ? clamp((scrollY - heroRect.top) / heroSpan, 0, 1) : 0;
    const heroVisible = heroRect && barRect && scrollY < heroRect.bottom + 260;
    const labActive = labRect && scrollY >= labRect.top - viewH * 0.15 && scrollY <= labRect.bottom;

    if (heroVisible && !labActive) {
      const heroVaultStartW = Math.min(380, viewW * 0.3);
      const heroVaultDockW = Math.min(180, viewW * 0.24);
      const dockT = seg(h, 0.82, 1.0);
      const vaultW = lerp(heroVaultStartW, heroVaultDockW, dockT);
      const vaultCoreDiam = vaultW * (2.0 / 2.36);

      // Vault rise (0 -> 0.3) and dock (0.82 -> 1.0)
      const riseT = seg(h, 0, 0.3);
      const startVx = viewW * 0.15; // 65% across -> 0.65 - 0.5 = +0.15
      const startVy = -viewH * 0.5 - heroVaultStartW;
      const hoverVx = viewW * 0.15;
      const hoverVy = -viewH * 0.02; // 52% down -> 0.5 - 0.52 = -0.02

      const barCenterX = barRect.left + barRect.width * 0.5;
      const vaultHeightPx = vaultW;
      const dockWorld = docToWorld(
        barCenterX,
        barRect.top - vaultHeightPx * 0.5,
        scrollY,
        viewW,
        viewH
      );

      let vx = lerp(startVx, hoverVx, riseT);
      let vy = lerp(startVy, hoverVy, riseT);
      vx = lerp(vx, dockWorld.x, dockT);
      vy = lerp(vy, dockWorld.y, dockT);

      // Keep vault visible only while bar hasn't exited far above top
      if (dockWorld.y < viewH * 0.5 + vaultW) {
        vault.group.visible = true;
        vault.group.position.set(vx, vy, 40);
        vault.setScalePx(vaultW);

        // Lid open -> close (0.755 -> 0.835)
        const closeT = seg(h, 0.755, 0.835);
        vault.setOpen(1 - closeT);

        // Rocking sine damped to 0 when docking
        const rockAmp = (1 - dockT) * riseT;
        vault.tilt.rotation.set(
          THREE.MathUtils.degToRad(20 * Math.sin(h * Math.PI * 1.6)) * rockAmp,
          THREE.MathUtils.degToRad(34 * Math.sin(h * Math.PI * 1.1 + 0.4)) * rockAmp,
          THREE.MathUtils.degToRad(12 * Math.sin(h * Math.PI * 2.0)) * rockAmp
        );
        vault.group.updateMatrixWorld(true);

        // 5 Hero Cores
        for (let i = 0; i < 5; i++) {
          const endH = HERO_CORE_END[i];
          const startH = endH - 0.16;
          const u = seg(h, startH, endH);

          const depthScale = lerp(1.02, 2.45, i / 4);
          const startDiam = baseHeroDiam * depthScale;
          const startX = (HERO_X_PCT[i] - 0.5) * viewW;
          const startY = (0.5 - 0.82) * viewH;

          // Target stack point on Vault hub
          tmpStack.copy(vault.stackLocal(i));
          vault.tilt.localToWorld(tmpStack);
          tmpQuatEnd.copy(vault.tilt.quaternion).multiply(tmpFlipY);

          if (h < startH) {
            cores[i].group.visible = true;
            cores[i].group.position.set(startX, startY, i * 10);
            cores[i].setScalePx(startDiam);
            cores[i].tilt.quaternion.copy(tmpQuatStart);
          } else if (h < endH) {
            cores[i].group.visible = true;
            tmpP0.set(startX, startY, i * 10);
            tmpP3.copy(tmpStack);
            tmpP1.lerpVectors(tmpP0, tmpP3, 0.3);
            tmpP1.y += viewH * 0.35;
            tmpP1.z += 120;
            tmpP2.lerpVectors(tmpP0, tmpP3, 0.7);
            tmpP2.y += viewH * 0.35;
            tmpP2.z += 140;

            bezier3(tmpP0, tmpP1, tmpP2, tmpP3, u, tmpOut);
            cores[i].group.position.copy(tmpOut);
            cores[i].setScalePx(lerp(startDiam, vaultCoreDiam, u));
            cores[i].tilt.quaternion.copy(tmpQuatStart).slerp(tmpQuatEnd, u);
          } else {
            cores[i].group.visible = true;
            cores[i].group.position.copy(tmpStack);
            cores[i].setScalePx(vaultCoreDiam);
            cores[i].tilt.quaternion.copy(tmpQuatEnd);
          }
        }
      }
    }

    // =========================================================================
    // 10.2 PIPELINE MINI CORES
    // =========================================================================
    if (pipeRect) {
      const rowViewTop = pipeRect.top - scrollY;
      const rowViewBottom = pipeRect.bottom - scrollY;
      if (rowViewTop < viewH + 220 && rowViewBottom > -160) {
        const p = clamp((viewH - rowViewTop) / (viewH * 0.55), 0, 1);
        const cellEls = pipelineEl.querySelectorAll('.pipeline__cell');
        const delays = [0.16, 0.08, 0.0, 0.08, 0.16];
        const rowCenterX = pipeRect.left + pipeRect.width * 0.5;
        const startWorld = docToWorld(rowCenterX, pipeRect.top + viewH * 0.45, scrollY, viewW, viewH);

        for (let i = 0; i < Math.min(5, cellEls.length); i++) {
          const cellRect = measure(cellEls[i]);
          if (!cellRect) continue;

          const u = seg(p, delays[i], delays[i] + 0.72);
          const endDiam = clamp(cellRect.width * 0.28, 42, 64);
          const endDocX = cellRect.right - 10 - endDiam * 0.5;
          const endDocY = cellRect.top + cellRect.height * 0.66;
          const endWorld = docToWorld(endDocX, endDocY, scrollY, viewW, viewH);

          tmpP0.set(startWorld.x, startWorld.y, 60);
          tmpP3.set(endWorld.x, endWorld.y, 12);
          tmpP1.lerpVectors(tmpP0, tmpP3, 0.3);
          tmpP1.y += 90;
          tmpP2.lerpVectors(tmpP0, tmpP3, 0.7);
          tmpP2.y += 60;

          bezier3(tmpP0, tmpP1, tmpP2, tmpP3, u, tmpOut);

          miniCores[i].group.visible = true;
          miniCores[i].group.position.copy(tmpOut);
          miniCores[i].setScalePx(lerp(112, endDiam, u));

          const spin = SEEDED_MINI_SPINS[i];
          const endTiltZ = THREE.MathUtils.degToRad(i % 2 === 0 ? -8 : 8);
          miniCores[i].tilt.rotation.set(
            (1 - u) * spin.rx,
            (1 - u) * spin.ry,
            lerp(spin.rz, endTiltZ, u)
          );
        }
      }
    }

    // =========================================================================
    // 10.3 LAB PINNED CHOREOGRAPHY
    // =========================================================================
    const b = getPinProgress('lab');
    updateLabHeadlineSlide(b, viewW);

    if (labRect && scrollY >= labRect.top - viewH * 0.15 && scrollY <= labRect.bottom) {
      const labMaxW = Math.min(340, viewW * 0.235, viewH * 0.35);
      const riseT = seg(b, 0, 0.2);
      const settleScaleT = seg(b, 0.6, 0.73);
      const currentW = labMaxW * lerp(0.65, 1, riseT) * lerp(1, 0.82, settleScaleT);
      const labCoreDiam = currentW * (2.0 / 2.36);

      const startY = -viewH * 0.5 - labMaxW;
      const targetX = -viewW * 0.08; // 42% across -> 0.42 - 0.5 = -0.08
      const targetY = -viewH * 0.08; // 58% down -> 0.5 - 0.58 = -0.08

      vault.group.visible = true;
      vault.group.position.set(targetX, lerp(startY, targetY, riseT), 30);
      vault.setScalePx(currentW);

      const spinT = seg(b, 0.18, 0.6);
      const wobblePhase = range(b, 0.18, 0.6) * Math.PI * 2;
      const wobbleEnv = spinT > 0 && spinT < 1 ? Math.sin(range(b, 0.18, 0.6) * Math.PI) : 0;
      vault.tilt.rotation.set(
        THREE.MathUtils.degToRad(6 * Math.sin(wobblePhase)) * wobbleEnv,
        spinT * Math.PI * 2,
        THREE.MathUtils.degToRad(3 * Math.cos(wobblePhase)) * wobbleEnv
      );

      // Open lid ~171 deg (0.977 of 175 deg)
      const openT = seg(b, 0.6, 0.73) * (171 / 175);
      vault.setOpen(openT);
      vault.group.updateMatrixWorld(true);

      // Eject cores top-first (i = 4 down to 0)
      for (let i = 0; i < 5; i++) {
        const order = 4 - i;
        const startB = 0.66 + order * 0.055;
        const endB = startB + 0.12;
        const ejT = seg(b, startB, endB);

        tmpStack.copy(vault.stackLocal(i));
        vault.tilt.localToWorld(tmpStack);
        tmpQuatEnd.copy(vault.tilt.quaternion).multiply(tmpFlipY);

        if (b < startB) {
          cores[i].group.visible = true;
          cores[i].group.position.copy(tmpStack);
          cores[i].setScalePx(labCoreDiam);
          cores[i].tilt.quaternion.copy(tmpQuatEnd);
        } else if (b < endB) {
          cores[i].group.visible = true;
          tmpP0.copy(tmpStack);
          tmpP1.set(tmpStack.x - viewW * 0.08, tmpStack.y + viewH * 0.12, tmpStack.z + 90);
          tmpP2.set(-viewW * 0.35, tmpStack.y + viewH * 0.08, 120);
          tmpP3.set(-viewW * 0.5 - labCoreDiam, tmpStack.y - viewH * 0.05, 80);

          bezier3(tmpP0, tmpP1, tmpP2, tmpP3, ejT, tmpOut);
          cores[i].group.position.copy(tmpOut);
          cores[i].setScalePx(labCoreDiam);
          cores[i].tilt.quaternion.copy(tmpQuatEnd);
          cores[i].tilt.rotation.z += ejT * (Math.PI * 0.5);
        }
      }
    }

    // =========================================================================
    // 10.4 MONOLITH CHOREOGRAPHY
    // =========================================================================
    if (monoRect && markRect && scrollY >= monoRect.top - viewH * 0.4 && scrollY <= monoRect.bottom + viewH * 0.2) {
      const s = getPinProgress('monolith');
      syncHtmlMonolithMark(false);

      const markCenterX = markRect.left + markRect.width * 0.5;
      const markCenterY = markRect.top + markRect.height * 0.5;
      const monoWorld = docToWorld(markCenterX, markCenterY, scrollY, viewW, viewH);

      smoothMouseX = lerp(smoothMouseX, targetMouseX, 0.1);
      smoothMouseY = lerp(smoothMouseY, targetMouseY, 0.1);
      if (Math.abs(smoothMouseX - targetMouseX) > 0.001 || Math.abs(smoothMouseY - targetMouseY) > 0.001) {
        requestRender();
      }

      monolith.group.visible = true;
      monolith.group.position.set(monoWorld.x, monoWorld.y, 0);
      monolith.setScalePx(markRect.width);
      monolith.tilt.rotation.set(
        THREE.MathUtils.degToRad(-smoothMouseY * 2),
        THREE.MathUtils.degToRad(smoothMouseX * 4),
        0
      );
      monolith.group.updateMatrixWorld(true);

      tmpSlotWorld.copy(monolith.slotLocal);
      monolith.tilt.localToWorld(tmpSlotWorld);

      const baseSize = markRect.width * 0.35;
      let loadedCount = 0;
      let flashIntensity = 0;

      for (let i = 0; i < 5; i++) {
        const startS = MONOLITH_STARTS[i];
        const endS = startS + 0.35;
        if (s >= endS - 0.01) {
          loadedCount += 1;
        }

        const u = range(s, startS, endS);
        if (u <= 0 || u >= 1) continue;

        cores[i].group.visible = true;

        if (u < 0.45) {
          const t1 = smootherstep(u / 0.45);
          tmpP0.set(-viewW * 0.5 - 160, -viewH * 0.5 - 160, 80);
          tmpP3.set(tmpSlotWorld.x - markRect.width * 0.35, tmpSlotWorld.y - 30, tmpSlotWorld.z + 90);
          tmpP1.set(-viewW * 0.25, -viewH * 0.05, 110);
          tmpP2.set(tmpSlotWorld.x - markRect.width * 0.55, tmpSlotWorld.y + 40, tmpSlotWorld.z + 100);

          bezier3(tmpP0, tmpP1, tmpP2, tmpP3, t1, tmpOut);
          cores[i].group.position.copy(tmpOut);
          cores[i].setScalePx(lerp(baseSize * 0.85, baseSize * 1.65, t1));
          cores[i].tilt.rotation.set(
            THREE.MathUtils.degToRad(14 * (1 - t1)),
            0,
            THREE.MathUtils.degToRad(-12 * (1 - t1))
          );
        } else if (u < 0.75) {
          const t2 = smootherstep((u - 0.45) / 0.3);
          tmpP0.set(tmpSlotWorld.x - markRect.width * 0.35, tmpSlotWorld.y - 30, tmpSlotWorld.z + 90);
          tmpP3.set(tmpSlotWorld.x, tmpSlotWorld.y, tmpSlotWorld.z + 40);
          tmpP1.lerpVectors(tmpP0, tmpP3, 0.35);
          tmpP1.y += 25;
          tmpP2.lerpVectors(tmpP0, tmpP3, 0.75);
          tmpP2.z += 25;

          bezier3(tmpP0, tmpP1, tmpP2, tmpP3, t2, tmpOut);
          cores[i].group.position.copy(tmpOut);
          cores[i].setScalePx(lerp(baseSize * 1.65, baseSize * 0.65, t2));
          cores[i].tilt.rotation.set(0, t2 * (Math.PI * 0.5), 0);
        } else {
          const t3 = smootherstep((u - 0.75) / 0.25);
          cores[i].group.position.set(
            tmpSlotWorld.x,
            tmpSlotWorld.y,
            lerp(tmpSlotWorld.z + 40, tmpSlotWorld.z - 25, t3)
          );
          cores[i].setScalePx(baseSize * 0.65);
          cores[i].tilt.rotation.set(0, Math.PI * 0.5, 0);

          if (u >= 0.96) {
            const f = (u - 0.96) / 0.04;
            flashIntensity = Math.max(flashIntensity, Math.sin(f * Math.PI));
          }
        }
      }

      monolith.setSlotFlash(flashIntensity);
      updateMonolithCounter(loadedCount);
    } else {
      syncHtmlMonolithMark(true);
      updateMonolithCounter(0);
    }
  };

  return {
    update,
    measureLabLine,
  };
}
