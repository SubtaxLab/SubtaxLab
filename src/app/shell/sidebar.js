import { NETWORK } from '../../shared/chain/config.js';
import { logoSVG } from '../../shared/logo.js';
import { STRINGS } from '../content/strings.js';
import { store } from '../state.js';
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { trapFocus } from '../ui/modal.js';

export function initSidebar() {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return { open: () => {}, close: () => {} };

  const backdrop = h('div', { className: 'sidebar-backdrop', 'aria-hidden': 'true' });
  document.body.appendChild(backdrop);

  let untrap = null;
  let lastTrigger = null;

  const close = () => {
    sidebar.classList.remove('is-open');
    backdrop.classList.remove('is-open');
    if (untrap) {
      untrap();
      untrap = null;
    }
    if (lastTrigger && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus();
      lastTrigger = null;
    }
  };

  const open = (triggerEl = null) => {
    lastTrigger = triggerEl || document.activeElement;
    sidebar.classList.add('is-open');
    backdrop.classList.add('is-open');
    if (!untrap) {
      untrap = trapFocus(sidebar, close);
    }
    const firstLink = sidebar.querySelector('a, button');
    if (firstLink) firstLink.focus();
  };

  backdrop.addEventListener('click', close);

  const render = () => {
    const route = store.get('route');
    const counts = store.get('counts') || {};
    const role = store.get('role') || {};
    const activeName = route.name;

    const groups = STRINGS.sidebar.groups.map((g) => ({
      ...g,
      items: g.id === 'governance' || g.label === 'Account'
        ? g.items
        : g.items,
    }));
    const navGroups = [...groups];
    if (role.isArbiter || role.isOwner) {
      navGroups.push({
        label: 'Governance',
        items: [{ id: 'arbiter', label: 'Arbiter', route: '#/arbiter', icon: 'shield-check' }],
      });
    }

    sidebar.innerHTML = '';

    const top = h(
      'div',
      { className: 'sidebar__top' },
      h(
        'div',
        { className: 'sidebar__mobile-head' },
        h('span', { className: 'app-label' }, STRINGS.brand),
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
      h(
        'a',
        { href: '#/dashboard', className: 'sidebar__brand' },
        h('span', { className: 'sidebar__logo', html: logoSVG('app-side', 'brand') }),
        h('span', { className: 'sidebar__name' }, STRINGS.brand),
        h('span', { className: 'sidebar__badge' }, STRINGS.appBadge)
      ),
      h(
        'nav',
        { className: 'sidebar__groups', 'aria-label': 'Primary' },
        navGroups.map((group) =>
          h(
            'div',
            null,
            h('div', { className: 'sidebar__group-label' }, group.label),
            h(
              'ul',
              null,
              group.items.map((item) => {
                const isActive =
                  activeName === item.id ||
                  (item.id === 'capsules' && activeName === 'capsules') ||
                  (item.id === 'runners' && activeName === 'runners');
                const countVal = item.countKey ? counts[item.countKey] : null;
                const cls = [
                  'sidebar__link',
                  item.primary ? 'sidebar__link--primary' : '',
                  isActive ? 'is-active' : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                return h(
                  'li',
                  null,
                  h(
                    'a',
                    {
                      href: item.route,
                      className: cls,
                      'aria-current': isActive ? 'page' : null,
                      onClick: () => {
                        if (window.innerWidth < 900) close();
                      },
                    },
                    icon(item.icon, 16, 'sidebar__icon'),
                    h('span', null, item.label),
                    countVal !== null && countVal !== undefined
                      ? h('span', { className: 'sidebar__count' }, String(countVal))
                      : null
                  )
                );
              })
            )
          )
        )
      )
    );

    const foot = h(
      'div',
      { className: 'sidebar__foot' },
      h(
        'div',
        { className: 'pilot-card' },
        h('div', { className: 'pilot-card__title' }, STRINGS.sidebar.pilotCard.title),
        h('div', { className: 'pilot-card__limit' }, `${NETWORK.name} · ETH`)
      ),
      h(
        'div',
        { style: { display: 'flex', gap: '12px', marginTop: '8px', flexWrap: 'wrap' } },
        h('a', { href: '#/terms', className: 'sidebar__back' }, 'Terms'),
        h('a', { href: '#/risk', className: 'sidebar__back' }, 'Risk notice')
      ),
      h('a', { href: '/', className: 'sidebar__back' }, STRINGS.sidebar.pilotCard.backLink)
    );

    sidebar.appendChild(top);
    sidebar.appendChild(foot);
  };

  store.subscribe('route', render);
  store.subscribe('counts', render);
  store.subscribe('role', render);
  render();

  return { open, close };
}
