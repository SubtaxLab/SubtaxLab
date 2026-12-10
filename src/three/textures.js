import * as THREE from 'three';
import { createRng } from '../field/generateText.js';

const SIZE = 1024;
const GROUND = '#E9ECEF';
const INK = '#0B0D12';

function makeCanvas(w = SIZE, h = SIZE) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeColorTexture(canvas, maxAniso) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function finalizeMaskTexture(canvas, maxAniso) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates greyscale metalness mask from a drawing function (dark ink -> low metalness).
 */
function buildMaskFromArtwork(drawFn, maxAniso) {
  const canvas = makeCanvas();
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, SIZE, SIZE);
  drawFn(ctx, true);
  return finalizeMaskTexture(canvas, maxAniso);
}

function drawMeshDial(ctx, isMask = false) {
  const cx = SIZE / 2;
  const cy = SIZE / 2;
  const stroke = isMask ? '#1E1E1E' : INK;

  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.fillStyle = stroke;

  // Concentric circles
  const radii = [460, 420, 340, 290, 210, 170];
  for (let i = 0; i < radii.length; i++) {
    ctx.lineWidth = i === 0 || i === 2 ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radii[i], 0, Math.PI * 2);
    ctx.stroke();
  }

  // 120 radial ticks around outer ring
  for (let i = 0; i < 120; i++) {
    const angle = (i / 120) * Math.PI * 2;
    const isMajor = i % 10 === 0;
    const rOuter = 456;
    const rInner = isMajor ? 426 : 440;
    ctx.lineWidth = isMajor ? 3 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rInner, cy + Math.sin(angle) * rInner);
    ctx.lineTo(cx + Math.cos(angle) * rOuter, cy + Math.sin(angle) * rOuter);
    ctx.stroke();
  }

  // Woven cross-hatch inside ring band (r: 290..340)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 340, 0, Math.PI * 2);
  ctx.arc(cx, cy, 290, 0, Math.PI * 2, true);
  ctx.clip();

  ctx.lineWidth = 1.2;
  const step = 14;
  for (let d = -SIZE; d < SIZE * 2; d += step) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + SIZE, SIZE);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(d, SIZE);
    ctx.lineTo(d + SIZE, 0);
    ctx.stroke();
  }
  ctx.restore();

  // Arc mono text "SUBTEX CORE"
  const label = 'SUBTEX CORE  ·  SEALED RUNTIME  ·  ';
  ctx.font = '500 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const textRadius = 248;
  const stepAngle = 0.085;
  const startAngle = -Math.PI * 0.5 - ((label.length - 1) * stepAngle) * 0.5;

  for (let i = 0; i < label.length; i++) {
    const a = startAngle + i * stepAngle;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * textRadius, cy + Math.sin(a) * textRadius);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(label[i], 0, 0);
    ctx.restore();
  }

  ctx.restore();
}

function drawPinwheelMark(ctx, isMask = false) {
  const cx = SIZE / 2;
  const cy = SIZE / 2;
  const stroke = isMask ? '#1E1E1E' : INK;

  ctx.save();
  // Double outer circle
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 448, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 432, 0, Math.PI * 2);
  ctx.stroke();

  // Logo mark scaled x7 and centred
  const scale = 6.2;
  ctx.translate(cx - 50 * scale, cy - 50 * scale);
  ctx.scale(scale, scale);

  // Silver frame
  ctx.lineWidth = 7;
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'square';
  if (isMask) {
    ctx.strokeStyle = '#B8B8B8';
  } else {
    const silverGrad = ctx.createLinearGradient(0, 0, 100, 100);
    silverGrad.addColorStop(0, '#D4D9E0');
    silverGrad.addColorStop(1, '#7D8591');
    ctx.strokeStyle = silverGrad;
  }
  ctx.beginPath();
  ctx.moveTo(58, 10);
  ctx.lineTo(12, 12);
  ctx.lineTo(12, 52);
  ctx.lineTo(88, 46);
  ctx.lineTo(88, 88);
  ctx.lineTo(42, 90);
  ctx.stroke();

  // Faceted Z
  if (isMask) {
    ctx.fillStyle = '#222222';
  } else {
    const zGrad = ctx.createLinearGradient(100, 0, 0, 100);
    zGrad.addColorStop(0, '#17C3A2');
    zGrad.addColorStop(1, '#2F3FA8');
    ctx.fillStyle = zGrad;
  }
  const zPts = [
    [44, 10],
    [93, 7],
    [30, 83],
    [58, 81],
    [54, 91],
    [8, 93],
    [71, 18],
    [40, 19],
  ];
  ctx.beginPath();
  ctx.moveTo(zPts[0][0], zPts[0][1]);
  for (let i = 1; i < zPts.length; i++) {
    ctx.lineTo(zPts[i][0], zPts[i][1]);
  }
  ctx.closePath();
  ctx.fill();

  // Crystal spikes
  if (isMask) {
    ctx.fillStyle = '#3A3A3A';
  } else {
    const fGrad = ctx.createLinearGradient(0, 0, 100, 100);
    fGrad.addColorStop(0, '#6FE3CC');
    fGrad.addColorStop(1, '#3A56C4');
    ctx.fillStyle = fGrad;
  }
  ctx.beginPath();
  ctx.moveTo(12, 52);
  ctx.lineTo(26, 22);
  ctx.lineTo(35, 26);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(88, 46);
  ctx.lineTo(74, 75);
  ctx.lineTo(65, 72);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawWireRibbon(ctx, isMask = false) {
  const rng = createRng(9041);
  const stroke = isMask ? '#1E1E1E' : INK;

  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;

  // Three outlined square-corner rectangles
  const rects = [
    [130, 150, 764, 210],
    [180, 390, 664, 240],
    [150, 670, 724, 190],
  ];
  for (const [x, y, w, h] of rects) {
    ctx.strokeRect(x, y, w, h);
  }

  // Twisting wireframe ribbon (60 straight lines connecting two phase-offset sine curves)
  const count = 60;
  const x0 = 110;
  const x1 = 914;
  const baseY = 512;
  ctx.lineWidth = 1.8;

  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const x = x0 + (x1 - x0) * t;
    const yA = baseY + Math.sin(t * Math.PI * 3.2) * 140;
    const yB = baseY + Math.sin(t * Math.PI * 3.2 + 1.35) * 140;
    ctx.beginPath();
    ctx.moveTo(x, yA);
    ctx.lineTo(x, yB);
    ctx.stroke();
  }

  // Thick distressed horizontal black band on offscreen canvas
  const bandCanvas = makeCanvas(SIZE, 160);
  const bCtx = bandCanvas.getContext('2d');
  bCtx.fillStyle = stroke;
  bCtx.fillRect(80, 20, SIZE - 160, 120);

  bCtx.globalCompositeOperation = 'destination-out';
  bCtx.fillStyle = '#000000';
  for (let i = 0; i < 110; i++) {
    const rx = 80 + rng() * (SIZE - 180);
    const ry = 20 + rng() * 116;
    const rw = 4 + rng() * 28;
    const rh = 3 + rng() * 14;
    bCtx.fillRect(rx, ry, rw, rh);
  }

  ctx.drawImage(bandCanvas, 0, 700);
  ctx.restore();
}

function drawManifestIndex(ctx) {
  ctx.save();
  ctx.fillStyle = INK;
  ctx.font = '500 26px "JetBrains Mono", monospace';
  ctx.fillText('SUBTEXLAB — CAPSULE MANIFEST', 86, 120);

  ctx.fillRect(86, 146, 852, 2);

  const rows = [
    ['01 SEAL', '00:42'],
    ['02 MATCH', '01:10'],
    ['03 RUN', '03:27'],
    ['04 VERDICT', '00:19'],
    ['05 SETTLE', '00:05'],
  ];

  ctx.font = '400 24px "JetBrains Mono", monospace';
  let y = 210;
  for (const [label, time] of rows) {
    ctx.fillText(label, 86, y);
    const labelW = ctx.measureText(label).width;
    const timeW = ctx.measureText(time).width;
    const dotStart = 86 + labelW + 18;
    const dotEnd = 938 - timeW - 18;
    ctx.fillText(time, 938 - timeW, y);

    for (let dx = dotStart; dx < dotEnd; dx += 14) {
      ctx.fillRect(dx, y - 4, 3, 3);
    }
    y += 58;
  }

  ctx.restore();
}

function buildSpineTexture(maxAniso) {
  const c = makeCanvas(128, 1024);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#141923';
  ctx.fillRect(0, 0, 128, 1024);

  ctx.save();
  ctx.translate(64, 512);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#EEF1F4';
  ctx.font = '500 24px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SUBTEXLAB · CAPSULE VAULT · 05', 0, 0);
  ctx.restore();

  return finalizeColorTexture(c, maxAniso);
}

export function createTextures(renderer) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const makeArt = (drawFn, withMask = true) => {
    const c = makeCanvas();
    const ctx = c.getContext('2d');
    ctx.fillStyle = GROUND;
    ctx.fillRect(0, 0, SIZE, SIZE);
    drawFn(ctx, false);

    return {
      map: finalizeColorTexture(c, maxAniso),
      metalnessMap: withMask ? buildMaskFromArtwork(drawFn, maxAniso) : null,
    };
  };

  const art1 = makeArt(drawMeshDial, true);
  const art2 = makeArt(drawPinwheelMark, true);
  const art3 = makeArt(drawWireRibbon, true);
  const art4 = makeArt(drawManifestIndex, false);
  const spineMap = buildSpineTexture(maxAniso);

  return {
    arts: [art1, art2, art3, art4],
    spineMap,
  };
}
