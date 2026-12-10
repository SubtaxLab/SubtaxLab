import { STRINGS } from '../content/strings.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { trapFocus } from './modal.js';

const activeDrawerClosers = new Set();

export function closeAllDrawers() {
  for (const closeFn of Array.from(activeDrawerClosers)) {
    closeFn(true);
  }
}

export function openDrawer({ title, content, wide = false, onClose = null, returnFocusTo = null }) {
  const root = document.getElementById('modal-root');
  if (!root) return { close: () => {} };

  const trigger = returnFocusTo || document.activeElement;
  let closed = false;

  const close = (skipFocusRestore = false) => {
    if (closed) return;
    closed = true;
    activeDrawerClosers.delete(close);
    untrap();
    if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    if (!skipFocusRestore && trigger && typeof trigger.focus === 'function' && trigger.isConnected) {
      trigger.focus();
    }
    onClose?.();
  };
  activeDrawerClosers.add(close);

  const drawerEl = h(
    'aside',
    {
      className: wide ? 'drawer drawer--wide' : 'drawer',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': title,
      onClick: (e) => e.stopPropagation(),
    },
    h(
      'div',
      { className: 'drawer__head' },
      h('h2', { className: 'drawer__title' }, title),
      h(
        'button',
        {
          type: 'button',
          className: 'btn btn--ghost btn--sm',
          'aria-label': STRINGS.common.close,
          onClick: close,
        },
        icon('x', 16)
      )
    ),
    h('div', { className: 'drawer__body' }, content)
  );

  const backdrop = h(
    'div',
    {
      className: 'drawer-backdrop',
      onClick: close,
    },
    drawerEl
  );

  root.appendChild(backdrop);
  const untrap = trapFocus(drawerEl, close);

  const closeBtn = drawerEl.querySelector('button');
  if (closeBtn) closeBtn.focus();

  return { close, drawerEl };
}
