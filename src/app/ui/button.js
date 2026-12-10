import { h } from './dom.js';
import { icon } from './icons.js';

export function Button({
  label,
  variant = 'primary',
  size = 'md',
  iconName = null,
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  onClick = null,
  attrs = {},
}) {
  const cls = ['btn', `btn--${variant}`, `btn--${size}`, className].filter(Boolean).join(' ');

  const content = loading
    ? h(
        'span',
        { className: 'btn__loader', 'aria-hidden': 'true' },
        h('span', { className: 'btn__sq' }),
        h('span', { className: 'btn__sq' }),
        h('span', { className: 'btn__sq' })
      )
    : [iconName ? icon(iconName, 14) : null, label];

  return h(
    'button',
    {
      type,
      className: cls,
      disabled: disabled || loading,
      'aria-busy': loading ? 'true' : null,
      onClick,
      ...attrs,
    },
    content
  );
}
