import { STRINGS } from '../content/strings.js';
import { Button } from './button.js';
import { h } from './dom.js';
import { icon } from './icons.js';

const FOCUSABLE_SEL =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const activeModalClosers = new Set();

export function closeAllModals() {
  for (const closeFn of Array.from(activeModalClosers)) {
    closeFn(true);
  }
}

export function trapFocus(container, onEscape) {
  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onEscape?.();
      return;
    }
    if (e.key !== 'Tab') return;
    const focusables = Array.from(container.querySelectorAll(FOCUSABLE_SEL));
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  document.addEventListener('keydown', handleKeyDown);
  return () => document.removeEventListener('keydown', handleKeyDown);
}

export function openModal({ title, content, onClose = null, returnFocusTo = null }) {
  const root = document.getElementById('modal-root');
  if (!root) return { close: () => {} };

  const trigger = returnFocusTo || document.activeElement;
  let closed = false;

  const close = (skipFocusRestore = false) => {
    if (closed) return;
    closed = true;
    activeModalClosers.delete(close);
    untrap();
    if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    if (!skipFocusRestore && trigger && typeof trigger.focus === 'function' && trigger.isConnected) {
      trigger.focus();
    }
    onClose?.();
  };
  activeModalClosers.add(close);

  const closeBtn = h(
    'button',
    {
      type: 'button',
      className: 'btn btn--ghost btn--sm',
      'aria-label': STRINGS.common.close,
      onClick: close,
    },
    icon('x', 16)
  );

  const modalEl = h(
    'div',
    {
      className: 'modal',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': title,
      onClick: (e) => e.stopPropagation(),
    },
    h(
      'div',
      { className: 'modal__head' },
      h('h2', { className: 'modal__title' }, title),
      closeBtn
    ),
    h('div', { className: 'modal__body' }, content)
  );

  const backdrop = h(
    'div',
    {
      className: 'modal-backdrop',
      onClick: close,
    },
    modalEl
  );

  root.appendChild(backdrop);
  const untrap = trapFocus(modalEl, close);

  const firstFocusable = modalEl.querySelector(FOCUSABLE_SEL);
  if (firstFocusable) {
    firstFocusable.focus();
  }

  return { close, modalEl };
}

export function confirmModal({
  title,
  body,
  confirmLabel = STRINGS.common.confirm,
  cancelLabel = STRINGS.common.cancel,
  danger = false,
}) {
  return new Promise((resolve) => {
    let resolved = false;
    const finish = (val) => {
      if (resolved) return;
      resolved = true;
      handle.close();
      resolve(val);
    };

    const content = h(
      'div',
      null,
      h('p', { style: { color: 'var(--muted)' } }, body),
      h(
        'div',
        { className: 'modal__actions' },
        Button({
          label: cancelLabel,
          variant: 'secondary',
          onClick: () => finish(false),
        }),
        Button({
          label: confirmLabel,
          variant: danger ? 'danger' : 'primary',
          onClick: () => finish(true),
        })
      )
    );

    const handle = openModal({
      title,
      content,
      onClose: () => {
        if (!resolved) {
          resolved = true;
          resolve(false);
        }
      },
    });
  });
}
