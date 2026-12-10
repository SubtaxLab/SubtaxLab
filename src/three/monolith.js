import * as THREE from 'three';

function toCentered(x, y) {
  return [x - 50, 50 - y];
}

export function createMonolith() {
  const group = new THREE.Group();
  const tilt = new THREE.Group();
  group.add(tilt);

  // Z body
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
  const zShape = new THREE.Shape();
  zPts.forEach(([px, py], i) => {
    const [cx, cy] = toCentered(px, py);
    if (i === 0) zShape.moveTo(cx, cy);
    else zShape.lineTo(cx, cy);
  });
  zShape.closePath();

  const zGeom = new THREE.ExtrudeGeometry(zShape, {
    depth: 10,
    bevelEnabled: true,
    bevelThickness: 0.6,
    bevelSize: 0.6,
    bevelSegments: 2,
  });
  // Center along Z only so X/Y stay aligned to 100x100 logo space
  zGeom.translate(0, 0, -5);

  const zMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0d12,
    metalness: 0.2,
    roughness: 0.25,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
  });
  const zMesh = new THREE.Mesh(zGeom, zMat);
  tilt.add(zMesh);

  // Silver S-bracket frame
  const silverMat = new THREE.MeshPhysicalMaterial({
    color: 0xe3e7ec,
    metalness: 1,
    roughness: 0.25,
  });
  const framePts = [
    [58, 10],
    [12, 12],
    [12, 52],
    [88, 46],
    [88, 88],
    [42, 90],
  ];
  for (let i = 0; i < framePts.length - 1; i++) {
    const [x1, y1] = toCentered(framePts[i][0], framePts[i][1]);
    const [x2, y2] = toCentered(framePts[i + 1][0], framePts[i + 1][1]);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const barGeom = new THREE.BoxGeometry(len + 7, 7, 10);
    const barMesh = new THREE.Mesh(barGeom, silverMat);
    barMesh.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5, 0);
    barMesh.rotation.z = Math.atan2(dy, dx);
    tilt.add(barMesh);
  }

  // Crystal spikes
  const spikeMat = new THREE.MeshPhysicalMaterial({
    color: 0x17c3a2,
    transmission: 0.6,
    roughness: 0.15,
    metalness: 0.1,
  });
  const spikeData = [
    [
      [12, 52],
      [26, 22],
      [35, 26],
    ],
    [
      [88, 46],
      [74, 75],
      [65, 72],
    ],
  ];
  for (const tri of spikeData) {
    const s = new THREE.Shape();
    tri.forEach(([px, py], i) => {
      const [cx, cy] = toCentered(px, py);
      if (i === 0) s.moveTo(cx, cy);
      else s.lineTo(cx, cy);
    });
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 4, bevelEnabled: false });
    g.translate(0, 0, -2);
    const m = new THREE.Mesh(g, spikeMat);
    tilt.add(m);
  }

  // Vertical recessed slot in left stem (12,12 -> 12,52), centre (12,32) -> (-38, 18)
  const slotLocal = new THREE.Vector3(-38, 18, 5.05);
  const slotMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const slotMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 26), slotMat);
  slotMesh.position.copy(slotLocal);
  tilt.add(slotMesh);

  const blackColor = new THREE.Color(0x000000);
  const signalColor = new THREE.Color(0x2bffc6);

  return {
    group,
    tilt,
    slotLocal,
    setScalePx(sizePx) {
      group.scale.setScalar(sizePx / 100);
    },
    setSlotFlash(amount) {
      slotMat.color.copy(blackColor).lerp(signalColor, amount);
    },
  };
}
