/**
 * Environment and capability detection helpers.
 */
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointerQuery = window.matchMedia('(pointer: fine)');
const mobileWidthQuery = window.matchMedia('(max-width: 759px)');

export function isReducedMotion() {
  return reducedMotionQuery.matches;
}

export function isFinePointer() {
  return finePointerQuery.matches;
}

export function isMobileViewport() {
  return mobileWidthQuery.matches || window.innerWidth < 760;
}

export function isStaticMode() {
  return isReducedMotion() || isMobileViewport();
}

export function hasWebGL() {
  if (!window.WebGLRenderingContext) return false;
  try {
    const canvas = document.createElement('canvas');
    return !!(
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl')
    );
  } catch {
    return false;
  }
}

export function onEnvChange(callback) {
  const handler = () => callback();
  reducedMotionQuery.addEventListener('change', handler);
  finePointerQuery.addEventListener('change', handler);
  mobileWidthQuery.addEventListener('change', handler);
}
