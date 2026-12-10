import { mulberry32, seedFromString } from '../../data/rng.js';
import { h } from '../../ui/dom.js';

const PALETTE = ['#17C3A2', '#2F3FA8', '#C4C9D1', '#6FE3CC'];

/**
 * Generates a 6x6 symmetric pixel pattern avatar seeded by avatarSeed.
 */
export function buildRunnerAvatar(seedStr, sizePx = 48) {
  const rng = mulberry32(seedFromString(seedStr || 'runner'));
  const primary = PALETTE[Math.floor(rng() * 2)];
  const secondary = PALETTE[2 + Math.floor(rng() * 2)];
  const grid = [];

  for (let row = 0; row < 6; row++) {
    const half = [];
    for (let col = 0; col < 3; col++) {
      const r = rng();
      half.push(r < 0.45 ? null : r < 0.78 ? primary : secondary);
    }
    const fullRow = [half[0], half[1], half[2], half[2], half[1], half[0]];
    for (const color of fullRow) {
      grid.push(
        h('span', {
          dataset: { on: color ? '1' : '0' },
          style: {
            width: '100%',
            height: '100%',
            display: 'block',
            backgroundColor: color || 'transparent',
          },
        })
      );
    }
  }

  return h(
    'div',
    {
      className: 'runner-avatar',
      style: { width: `${sizePx}px`, height: `${sizePx}px` },
      'aria-hidden': 'true',
    },
    grid
  );
}
