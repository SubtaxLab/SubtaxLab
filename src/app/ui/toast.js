import { h } from './dom.js';
import { icon } from './icons.js';

export function toast(message, { variant = 'info', duration = 4000 } = {}) {
  const root = document.getElementById('toasts');
  if (!root) return;

  while (root.children.length >= 4) {
    root.removeChild(root.firstElementChild);
  }

  let timer = 0;
  const dismiss = () => {
    clearTimeout(timer);
    if (el.parentNode) el.parentNode.removeChild(el);
  };

  const el = h(
    'div',
    { className: `toast toast--${variant}`, role: 'status' },
    h('span', { className: 'toast__msg' }, message),
    h(
      'button',
      {
        type: 'button',
        className: 'btn btn--ghost btn--sm',
        'aria-label': 'Close notification',
        onClick: dismiss,
      },
      icon('x', 14)
    )
  );

  root.appendChild(el);
  if (duration > 0) {
    timer = setTimeout(dismiss, duration);
  }
  return dismiss;
}
