import { logoSVG } from '../../shared/logo.js';
import { Button } from './button.js';
import { h } from './dom.js';

let emptyCounter = 0;

export function EmptyState({ title, body, actionLabel = null, onAction = null, actionHref = null }) {
  emptyCounter += 1;
  const logoWrap = h('div', {
    className: 'empty-state__logo',
    html: logoSVG(`empty-${emptyCounter}`, 'outline'),
  });

  let actionEl = null;
  if (actionLabel && onAction) {
    actionEl = Button({ label: actionLabel, variant: 'primary', onClick: onAction });
  } else if (actionLabel && actionHref) {
    actionEl = h('a', { href: actionHref, className: 'btn btn--primary btn--md' }, actionLabel);
  }

  return h(
    'div',
    { className: 'empty-state' },
    logoWrap,
    h('h2', { className: 'empty-state__title' }, title),
    h('p', { className: 'empty-state__body' }, body),
    actionEl
  );
}
