import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { hasWebGL } from '../core/env.js';

/**
 * Creates the fixed transparent WebGL stage with pixel-perfect perspective camera
 * (1 world unit = 1 CSS pixel at z = 0) and on-demand rendering.
 */
export function createStage(canvas) {
  if (!canvas || !hasWebGL()) {
    document.documentElement.classList.add('no-webgl');
    return null;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    document.documentElement.classList.add('no-webgl');
    return null;
  }

  let width = window.innerWidth;
  let height = window.innerHeight;
  const fov = 35;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.sortObjects = true;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(fov, width / height, 1, 10000);
  const updateCamera = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    camera.aspect = width / height;
    camera.position.z = (height / 2) / Math.tan(THREE.MathUtils.degToRad(fov / 2));
    camera.updateProjectionMatrix();
  };
  updateCamera();

  // Lighting
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.6);
  dirLight.position.set(-600, 800, 1000);
  scene.add(dirLight);

  const hemiLight = new THREE.HemisphereLight(0xdfe9ff, 0x0b0d12, 0.55);
  scene.add(hemiLight);

  // Environment map without setting scene.background
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envTarget.texture;
  roomEnv.dispose();
  pmrem.dispose();

  let needsRender = true;
  let paused = document.hidden;

  const requestRender = () => {
    needsRender = true;
  };

  const renderIfNeeded = () => {
    if (paused || !needsRender) return false;
    renderer.render(scene, camera);
    needsRender = false;
    return true;
  };

  const resize = () => {
    updateCamera();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height, false);
    needsRender = true;
  };

  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
    if (!paused) {
      needsRender = true;
    }
  });

  return {
    renderer,
    scene,
    camera,
    requestRender,
    renderIfNeeded,
    resize,
    getViewport: () => ({ width, height }),
  };
}
