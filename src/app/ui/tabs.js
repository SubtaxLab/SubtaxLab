import { h } from './dom.js';

export function Tabs({ items = [], activeId = null, onChange = null }) {
  let currentId = activeId || items[0]?.id;
  const bar = h('span', { className: 'app-tabs__bar', 'aria-hidden': 'true' });

  const buttons = items.map((item, idx) =>
    h(
      'button',
      {
        type: 'button',
        role: 'tab',
        className: 'app-tabs__btn',
        'aria-selected': item.id === currentId ? 'true' : 'false',
        tabIndex: item.id === currentId ? 0 : -1,
        onClick: () => select(idx, false),
        onKeyDown: (e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            select((idx + 1) % items.length, true);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            select((idx - 1 + items.length) % items.length, true);
          }
        },
      },
      item.label
    )
  );

  const container = h(
    'div',
    { className: 'app-tabs', role: 'tablist' },
    ...buttons,
    bar
  );

  const moveBar = (btn) => {
    if (!btn) return;
    bar.style.width = `${btn.offsetWidth}px`;
    bar.style.transform = `translateX(${btn.offsetLeft}px)`;
  };

  const select = (idx, focusBtn) => {
    const item = items[idx];
    if (!item) return;
    currentId = item.id;
    buttons.forEach((btn, i) => {
      const active = i === idx;
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      btn.tabIndex = active ? 0 : -1;
    });
    moveBar(buttons[idx]);
    if (focusBtn) buttons[idx].focus();
    onChange?.(currentId);
  };

  requestAnimationFrame(() => {
    const activeIdx = Math.max(0, items.findIndex((it) => it.id === currentId));
    moveBar(buttons[activeIdx]);
  });

  return container;
}
