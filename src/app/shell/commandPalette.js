import { STRINGS } from '../content/strings.js';
import { navigate } from '../router.js';
import { store } from '../state.js';
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { trapFocus } from '../ui/modal.js';

function fuzzyMatch(query, text) {
  if (!query) return true;
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  if (t.includes(q)) return true;
  let qi = 0;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) qi += 1;
  }
  return qi === q.length;
}

function getAllItems() {
  const pageItems = [];
  for (const group of STRINGS.sidebar.groups) {
    for (const item of group.items) {
      pageItems.push({
        label: item.label,
        meta: group.label,
        route: item.route,
      });
    }
  }
  const extraProviders = store.get('paletteProviders') || [];
  for (const fn of extraProviders) {
    try {
      const items = fn();
      if (Array.isArray(items)) pageItems.push(...items);
    } catch {
      // Ignore provider errors
    }
  }
  return pageItems;
}

let isOpen = false;
let activePaletteCloser = null;

export function closeCommandPalette() {
  activePaletteCloser?.(true);
}

export function openCommandPalette(returnFocusTo = null) {
  if (isOpen) return;
  const root = document.getElementById('modal-root');
  if (!root) return;

  isOpen = true;
  const trigger = returnFocusTo || document.activeElement;
  let activeIndex = 0;
  let filtered = getAllItems();

  const input = h('input', {
    type: 'text',
    className: 'palette__input',
    placeholder: STRINGS.palette.placeholder,
    'aria-label': STRINGS.palette.placeholder,
  });
  const listEl = h('div', { className: 'palette__list', role: 'listbox' });

  const close = (skipFocusRestore = false) => {
    if (!isOpen) return;
    isOpen = false;
    activePaletteCloser = null;
    untrap();
    if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    if (!skipFocusRestore && trigger && typeof trigger.focus === 'function' && trigger.isConnected) {
      trigger.focus();
    }
  };
  activePaletteCloser = close;

  const renderList = () => {
    const q = input.value.trim();
    filtered = getAllItems().filter((it) => fuzzyMatch(q, `${it.label} ${it.meta || ''}`));
    if (activeIndex >= filtered.length) activeIndex = Math.max(0, filtered.length - 1);

    listEl.innerHTML = '';
    if (!filtered.length) {
      listEl.appendChild(
        h('div', { className: 'dropdown-panel__empty' }, STRINGS.palette.empty)
      );
      return;
    }

    filtered.forEach((item, idx) => {
      listEl.appendChild(
        h(
          'button',
          {
            type: 'button',
            role: 'option',
            'aria-selected': idx === activeIndex ? 'true' : 'false',
            className: idx === activeIndex ? 'palette__item is-active' : 'palette__item',
            onClick: () => {
              close();
              navigate(item.route);
            },
          },
          h('span', null, item.label),
          h('span', { className: 'app-label' }, item.meta || '')
        )
      );
    });
  };

  input.addEventListener('input', () => {
    activeIndex = 0;
    renderList();
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length) {
        activeIndex = (activeIndex + 1) % filtered.length;
        renderList();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length) {
        activeIndex = (activeIndex - 1 + filtered.length) % filtered.length;
        renderList();
      }
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      const target = filtered[activeIndex].route;
      close();
      navigate(target);
    }
  });

  const box = h(
    'div',
    {
      className: 'palette-box',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': STRINGS.palette.placeholder,
      onClick: (e) => e.stopPropagation(),
    },
    h('div', { className: 'palette__input-wrap' }, icon('search', 16), input),
    listEl,
    h('div', { className: 'palette__foot app-label' }, STRINGS.palette.hint)
  );

  const backdrop = h(
    'div',
    {
      className: 'modal-backdrop',
      onClick: close,
    },
    box
  );

  root.appendChild(backdrop);
  const untrap = trapFocus(box, close);
  renderList();
  input.focus();
}

export function initCommandPaletteShortcut() {
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openCommandPalette();
    }
  });
}
