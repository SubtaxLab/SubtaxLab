export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const range = (v, a, b) => clamp((v - a) / (b - a));           // progress of v inside [a,b]
export const smootherstep = t => t * t * t * (t * (t * 6 - 15) + 10);
export const seg = (v, a, b) => smootherstep(range(v, a, b));          // eased sub-progress

/**
 * Evaluates a cubic Bezier curve on THREE.Vector3 without allocating.
 */
export function bezier3(p0, p1, p2, p3, t, out) {
  const u = 1 - t;
  return out.set(0, 0, 0)
    .addScaledVector(p0, u * u * u)
    .addScaledVector(p1, 3 * u * u * t)
    .addScaledVector(p2, 3 * u * t * t)
    .addScaledVector(p3, t * t * t);
}

export function mapRange(v, inMin, inMax, outMin, outMax) {
  return lerp(outMin, outMax, range(v, inMin, inMax));
}
