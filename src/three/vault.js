import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function createVault(textures) {
  const group = new THREE.Group();
  const tilt = new THREE.Group();
  group.add(tilt);

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transmission: 1,
    thickness: 0.35,
    ior: 1.49,
    roughness: 0.12,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Tray outer (2.36 x 2.36 x 0.24)
  const trayGeom = new RoundedBoxGeometry(2.36, 2.36, 0.24, 4, 0.06);
  const trayMesh = new THREE.Mesh(trayGeom, glassMat);
  trayMesh.position.z = -0.09;
  trayMesh.renderOrder = 2;
  tilt.add(trayMesh);

  // Smoky inner tray inset 0.08
  const innerTrayGeom = new RoundedBoxGeometry(2.2, 2.2, 0.14, 3, 0.04);
  const innerTrayMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a2030,
    transmission: 0.6,
    roughness: 0.3,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const innerTrayMesh = new THREE.Mesh(innerTrayGeom, innerTrayMat);
  innerTrayMesh.position.z = -0.1;
  innerTrayMesh.renderOrder = 1;
  tilt.add(innerTrayMesh);

  // Hex hub post + 10 gripping teeth
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0x262d3d,
    metalness: 0.4,
    roughness: 0.45,
  });
  const hubGeom = new THREE.CylinderGeometry(0.12, 0.12, 0.2, 6);
  const hubMesh = new THREE.Mesh(hubGeom, hubMat);
  hubMesh.rotation.x = Math.PI / 2;
  hubMesh.position.z = -0.02;
  hubMesh.renderOrder = 1;
  tilt.add(hubMesh);

  const toothGeom = new THREE.BoxGeometry(0.03, 0.08, 0.04);
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    const tooth = new THREE.Mesh(toothGeom, hubMat);
    tooth.position.set(Math.cos(angle) * 0.17, Math.sin(angle) * 0.17, -0.01);
    tooth.rotation.z = angle;
    tooth.renderOrder = 1;
    tilt.add(tooth);
  }

  // Spine block on left edge
  const spineSideMat = new THREE.MeshPhysicalMaterial({
    color: 0x161a24,
    roughness: 0.35,
    metalness: 0.2,
  });
  const spineFrontMat = new THREE.MeshStandardMaterial({
    map: textures.spineMap,
    roughness: 0.35,
    metalness: 0.15,
  });
  const spineGeom = new THREE.BoxGeometry(0.14, 2.36, 0.42);
  const spineMesh = new THREE.Mesh(spineGeom, [
    spineSideMat,
    spineFrontMat,
    spineSideMat,
    spineSideMat,
    spineFrontMat,
    spineSideMat,
  ]);
  spineMesh.position.set(-1.11, 0, 0);
  spineMesh.renderOrder = 1;
  tilt.add(spineMesh);

  // Two hinge pins on left edge
  const pinGeom = new THREE.CylinderGeometry(0.025, 0.025, 0.16, 12);
  const pinMat = new THREE.MeshStandardMaterial({
    color: 0xd9dee5,
    metalness: 1,
    roughness: 0.2,
  });
  for (const py of [-0.85, 0.85]) {
    const pin = new THREE.Mesh(pinGeom, pinMat);
    pin.position.set(-1.18, py, 0.03);
    pin.renderOrder = 1;
    tilt.add(pin);
  }

  // Lid pivot at left edge
  const lidPivot = new THREE.Group();
  lidPivot.position.set(-1.18, 0, 0.03);
  tilt.add(lidPivot);

  const lidGeom = new RoundedBoxGeometry(2.36, 2.36, 0.18, 4, 0.06);
  const lidMesh = new THREE.Mesh(lidGeom, glassMat);
  lidMesh.position.set(1.18, 0, 0.09);
  lidMesh.renderOrder = 2;
  lidPivot.add(lidMesh);

  // Two lid tabs on right edge
  const tabGeom = new THREE.BoxGeometry(0.05, 0.18, 0.08);
  for (const ty of [-0.6, 0.6]) {
    const tab = new THREE.Mesh(tabGeom, glassMat);
    tab.position.set(2.36, ty, 0.06);
    tab.renderOrder = 2;
    lidPivot.add(tab);
  }

  // Manifest card inside lid (2.0 x 2.0 x 0.006)
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0xe9ecef,
    roughness: 0.6,
    metalness: 0.1,
  });
  const coverMat = new THREE.MeshStandardMaterial({
    map: textures.arts[1].map,
    metalnessMap: textures.arts[1].metalnessMap,
    metalness: 0.6,
    roughness: 0.4,
  });
  const indexMat = new THREE.MeshStandardMaterial({
    map: textures.arts[3].map,
    roughness: 0.65,
    metalness: 0.05,
  });
  const cardGeom = new THREE.BoxGeometry(2.0, 2.0, 0.006);
  const cardMesh = new THREE.Mesh(cardGeom, [
    edgeMat,
    edgeMat,
    edgeMat,
    edgeMat,
    coverMat, // +z outward when closed
    indexMat, // -z visible when lid opens ~175 deg
  ]);
  cardMesh.position.set(1.18, 0, 0.02);
  cardMesh.renderOrder = 1;
  lidPivot.add(cardMesh);

  const trayFloor = -0.02;

  return {
    group,
    tilt,
    lidPivot,
    setOpen(t) {
      lidPivot.rotation.y = -THREE.MathUtils.degToRad(175) * t;
    },
    setScalePx(widthPx) {
      group.scale.setScalar(widthPx / 2.36);
    },
    stackLocal(i) {
      return new THREE.Vector3(0, 0, trayFloor + 0.03 + i * 0.026);
    },
  };
}
