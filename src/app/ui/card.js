import { h } from './dom.js';

export function Card({ title = null, action = null, className = '', children = [] }) {
  const bodyChildren = Array.isArray(children) ? children : [children];
  return h(
    'section',
    { className: className ? `card ${className}` : 'card' },
    title || action
      ? h(
          'div',
          { className: 'card__head' },
          title ? h('span', { className: 'app-label' }, title) : h('span'),
          action || null
        )
      : null,
    ...bodyChildren
  );
}
