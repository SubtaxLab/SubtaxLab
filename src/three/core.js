import * as THREE from 'three';

function createHexShape(radius, holeRadius = 0.125) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    // 0, 60, 120... gives flat edges at top and bottom (y = ±0.866 * r)
    const angle = (i * Math.PI) / 3;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  if (holeRadius > 0) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, holeRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  return shape;
}

function createRemappedHexGeometry(radius, holeRadius) {
  const shape = createHexShape(radius, holeRadius);
  const geom = new THREE.ShapeGeometry(shape, 32);
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, x * 0.5 + 0.5, y * 0.5 + 0.5);
  }
  uv.needsUpdate = true;
  return geom;
}

// Shared geometries across all cores
let shared = null;
function getSharedAssets() {
  if (shared) return shared;

  const bodyShape = createHexShape(1, 0.125);
  const bodyGeom = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.02,
    bevelSegments: 3,
    curveSegments: 32,
  });
  bodyGeom.center();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9dee5,
    metalness: 1,
    roughness: 0.22,
    clearcoat: 0.6,
    envMapIntensity: 1.1,
  });

  const faceGeom = createRemappedHexGeometry(0.94, 0.125);

  const dataBackMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 1,
    roughness: 0.08,
    iridescence: 0.4,
    iridescenceIOR: 1.3,
    iridescenceThicknessRange: [200, 600],
    clearcoat: 0.65,
  });

  const hubRingGeom = new THREE.RingGeometry(0.125, 0.3, 48);
  const hubMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transmission: 1,
    thickness: 0.05,
    roughness: 0.1,
    ior: 1.5,
    transparent: true,
    depthWrite: false,
  });

  const stackRing1Geom = new THREE.TorusGeometry(0.33, 0.004, 8, 64);
  const stackRing2Geom = new THREE.TorusGeometry(0.36, 0.004, 8, 64);
  const stackRingMat = new THREE.MeshStandardMaterial({
    color: 0xbac2cd,
    metalness: 0.9,
    roughness: 0.25,
  });

  // Signal hex rim for Core 5
  const rimOuter = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x = Math.cos(a) * 1.015;
    const y = Math.sin(a) * 1.015;
    if (i === 0) rimOuter.moveTo(x, y);
    else rimOuter.lineTo(x, y);
  }
  rimOuter.closePath();

  const rimInner = new THREE.Path();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x = Math.cos(a) * 0.995;
    const y = Math.sin(a) * 0.995;
    if (i === 0) rimInner.moveTo(x, y);
    else rimInner.lineTo(x, y);
  }
  rimInner.closePath();
  rimOuter.holes.push(rimInner);

  const rimGeom = new THREE.ExtrudeGeometry(rimOuter, {
    depth: 0.04,
    bevelEnabled: false,
  });
  rimGeom.center();

  const rimMat = new THREE.MeshBasicMaterial({
    color: 0x2bffc6,
    toneMapped: false,
  });

  shared = {
    bodyGeom,
    bodyMat,
    faceGeom,
    dataBackMat,
    hubRingGeom,
    hubMat,
    stackRing1Geom,
    stackRing2Geom,
    stackRingMat,
    rimGeom,
    rimMat,
  };
  return shared;
}

// Label order by core index 0..4: art 1, art 3, art 2, art 1, art 2
const CORE_ART_INDEX = [0, 2, 1, 0, 1];

export function createCore(index, textures) {
  const assets = getSharedAssets();
  const art = textures.arts[CORE_ART_INDEX[index] ?? 0];

  const group = new THREE.Group();
  const tilt = new THREE.Group();
  group.add(tilt);

  const body = new THREE.Mesh(assets.bodyGeom, assets.bodyMat);
  body.renderOrder = 1;
  tilt.add(body);

  const labelMat = new THREE.MeshStandardMaterial({
    map: art.map,
    metalnessMap: art.metalnessMap,
    metalness: 0.85,
    roughness: 0.42,
  });
  const labelFront = new THREE.Mesh(assets.faceGeom, labelMat);
  labelFront.position.z = 0.031;
  labelFront.renderOrder = 1;
  tilt.add(labelFront);

  const dataBack = new THREE.Mesh(assets.faceGeom, assets.dataBackMat);
  dataBack.position.z = -0.031;
  dataBack.rotation.y = Math.PI;
  dataBack.renderOrder = 1;
  tilt.add(dataBack);

  const hubFront = new THREE.Mesh(assets.hubRingGeom, assets.hubMat);
  hubFront.position.z = 0.033;
  hubFront.renderOrder = 1;
  tilt.add(hubFront);

  const hubBack = new THREE.Mesh(assets.hubRingGeom, assets.hubMat);
  hubBack.position.z = -0.033;
  hubBack.rotation.y = Math.PI;
  hubBack.renderOrder = 1;
  tilt.add(hubBack);

  const ring1 = new THREE.Mesh(assets.stackRing1Geom, assets.stackRingMat);
  ring1.position.z = 0.033;
  ring1.renderOrder = 1;
  tilt.add(ring1);

  const ring2 = new THREE.Mesh(assets.stackRing2Geom, assets.stackRingMat);
  ring2.position.z = 0.033;
  ring2.renderOrder = 1;
  tilt.add(ring2);

  if (index === 4) {
    const rim = new THREE.Mesh(assets.rimGeom, assets.rimMat);
    rim.renderOrder = 1;
    tilt.add(rim);
  }

  return {
    group,
    tilt,
    setScalePx(diameterPx) {
      group.scale.setScalar(diameterPx * 0.5);
    },
  };
}

/**
 * Lightweight mini core copy for the pipeline cells (label face only).
 */
export function createMiniCore(index, textures) {
  const assets = getSharedAssets();
  const art = textures.arts[CORE_ART_INDEX[index] ?? 0];

  const group = new THREE.Group();
  const tilt = new THREE.Group();
  group.add(tilt);

  const body = new THREE.Mesh(assets.bodyGeom, assets.bodyMat);
  body.renderOrder = 1;
  tilt.add(body);

  const labelMat = new THREE.MeshStandardMaterial({
    map: art.map,
    metalnessMap: art.metalnessMap,
    metalness: 0.85,
    roughness: 0.42,
  });
  const labelFront = new THREE.Mesh(assets.faceGeom, labelMat);
  labelFront.position.z = 0.031;
  labelFront.renderOrder = 1;
  tilt.add(labelFront);

  if (index === 4) {
    const rim = new THREE.Mesh(assets.rimGeom, assets.rimMat);
    rim.renderOrder = 1;
    tilt.add(rim);
  }

  return {
    group,
    tilt,
    setScalePx(diameterPx) {
      group.scale.setScalar(diameterPx * 0.5);
    },
  };
}
