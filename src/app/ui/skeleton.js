import { h } from './dom.js';

export function Skeleton({ lines = 3, cardHeight = 120 }) {
  return h(
    'div',
    { className: 'skeleton-stack', 'aria-hidden': 'true' },
    h('div', { className: 'skeleton-block', style: { height: '40px', width: '42%' } }),
    h('div', { className: 'skeleton-block', style: { height: `${cardHeight}px`, width: '100%' } }),
    Array.from({ length: Math.max(0, lines - 1) }, () =>
      h('div', { className: 'skeleton-block', style: { height: '48px', width: '100%' } })
    )
  );
}
