import { TOKEN_CA } from '../../content.js';
import { ESCROW_ADDRESS, EXPLORER, NETWORK } from '../../shared/chain/config.js';
import { switchToTargetNetwork } from '../../shared/chain/wallet.js';
import { STRINGS } from '../content/strings.js';
import { isSecure } from '../data/crypto.js';
import { store } from '../state.js';
import { h } from '../ui/dom.js';
import { relTime } from '../ui/format.js';
import { icon } from '../ui/icons.js';
import { toast } from '../ui/toast.js';
import { openCommandPalette } from './commandPalette.js';
import { createWalletMenu } from './walletMenu.js';

function getPageLabel(route) {
  const map = {
    dashboard: STRINGS.pages.dashboard.title,
    seal: STRINGS.pages.seal.title,
    capsules: STRINGS.pages.capsules.title,
    runners: STRINGS.pages.runners.title,
    verdicts: STRINGS.pages.verdicts.title,
    verify: STRINGS.pages.verify.title,
    wallet: STRINGS.pages.wallet.title,
    jobs: STRINGS.pages.jobs.title,
    arbiter: 'Arbiter panel',
    settings: STRINGS.pages.settings.title,
    docs: STRINGS.pages.docs.title,
    terms: 'Terms',
    risk: 'Risk notice',
    notFound: STRINGS.pages.notFound.title,
  };
  return map[route.name] || STRINGS.pages.notFound.title;
}

export function initTopbar(sidebarCtrl) {
  const topbar = document.getElementById('topbar');
  const wrongBar = document.getElementById('wrong-network-bar');
  if (!topbar) return;

  const crumbEl = h('div', { className: 'topbar__crumb' });
  const menuBtn = h(
    'button',
    {
      type: 'button',
      className: 'topbar__menu-btn',
      onClick: (e) => sidebarCtrl.open(e.currentTarget),
    },
    icon('menu', 16),
    h('span', null, STRINGS.topbar.menuLabel)
  );

  const searchBtn = h(
    'button',
    {
      type: 'button',
      className: 'topbar__search',
      'aria-label': STRINGS.topbar.searchPlaceholder,
      onClick: (e) => openCommandPalette(e.currentTarget),
    },
    icon('search', 15),
    h('span', { className: 'topbar__search-text' }, STRINGS.topbar.searchPlaceholder),
    h('span', { className: 'topbar__kbd' }, STRINGS.topbar.searchShortcut)
  );

  const liveNetLabel = 'Escrow: live on Robinhood Chain';
  const runtimePill = !isSecure()
    ? h(
        'div',
        { className: 'runtime-pill runtime-pill--warn' },
        h('span', { className: 'runtime-pill__dot', 'aria-hidden': 'true' }),
        h('span', null, STRINGS.topbar.cryptoUnavailableWarning)
      )
    : ESCROW_ADDRESS
      ? h(
          'a',
          {
            href: `${EXPLORER}/address/${ESCROW_ADDRESS}`,
            target: '_blank',
            rel: 'noopener noreferrer',
            className: 'runtime-pill',
          },
          h('span', { className: 'runtime-pill__dot', 'aria-hidden': 'true' }),
          h('span', null, liveNetLabel)
        )
      : h(
          'div',
          { className: 'runtime-pill runtime-pill--warn' },
          h('span', { className: 'runtime-pill__dot', 'aria-hidden': 'true' }),
          h('span', null, 'Escrow: not set')
        );

  const shortCA = `${TOKEN_CA.slice(0, 6)}…${TOKEN_CA.slice(-4)}`;
  let caResetTimer = 0;
  const caLabel = h('span', null, `CA: ${shortCA}`);
  const caPill = h(
    'button',
    {
      type: 'button',
      className: 'topbar__ca',
      title: `Copy Contract Address: ${TOKEN_CA}`,
      'aria-label': `Copy Contract Address ${TOKEN_CA}`,
      onClick: async () => {
        try {
          await navigator.clipboard.writeText(TOKEN_CA);
        } catch {
          // ignore if blocked
        }
        clearTimeout(caResetTimer);
        caLabel.textContent = 'COPIED ✓';
        caPill.classList.add('is-copied');
        toast('Token CA copied', { variant: 'ok' });
        caResetTimer = setTimeout(() => {
          caLabel.textContent = `CA: ${shortCA}`;
          caPill.classList.remove('is-copied');
        }, 1600);
      },
    },
    icon('copy', 13),
    caLabel
  );

  // Notifications bell
  const notifWrap = h('div', { className: 'notif-wrap' });
  const notifPanel = h('div', { className: 'dropdown-panel', hidden: true });
  const notifDot = h('span', { className: 'notif-btn__dot', hidden: true });
  const notifBtn = h(
    'button',
    {
      type: 'button',
      className: 'notif-btn',
      'aria-label': STRINGS.topbar.notificationsTitle,
      'aria-expanded': 'false',
      onClick: (e) => {
        e.stopPropagation();
        const nextOpen = notifPanel.hidden;
        notifPanel.hidden = !nextOpen;
        notifBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      },
    },
    icon('bell', 16),
    notifDot
  );

  notifWrap.appendChild(notifBtn);
  notifWrap.appendChild(notifPanel);

  document.addEventListener('click', (e) => {
    if (!notifWrap.contains(e.target)) {
      notifPanel.hidden = true;
      notifBtn.setAttribute('aria-expanded', 'false');
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      notifPanel.hidden = true;
      notifBtn.setAttribute('aria-expanded', 'false');
    }
  });

  const renderNotifs = () => {
    const items = store.get('notifications') || [];
    notifDot.hidden = items.length === 0;
    notifPanel.innerHTML = '';
    notifPanel.appendChild(
      h(
        'div',
        { className: 'dropdown-panel__head' },
        h('span', { className: 'app-label' }, STRINGS.topbar.notificationsTitle)
      )
    );
    if (!items.length) {
      notifPanel.appendChild(
        h('div', { className: 'dropdown-panel__empty' }, STRINGS.topbar.notificationsEmpty)
      );
      return;
    }
    notifPanel.appendChild(
      h(
        'div',
        { className: 'dropdown-panel__list' },
        items.slice(0, 6).map((item) =>
          h(
            'div',
            { className: 'dropdown-panel__item' },
            h('div', null, item.title),
            item.time ? h('div', { className: 'app-label', style: { marginTop: '4px' } }, relTime(item.time)) : null
          )
        )
      )
    );
  };

  const renderCrumb = () => {
    const route = store.get('route');
    const pageName = getPageLabel(route);
    crumbEl.innerHTML = '';
    crumbEl.appendChild(document.createTextNode(`${STRINGS.topbar.breadcrumbRoot} / `));
    crumbEl.appendChild(h('strong', null, pageName));
    if (route.params?.id) {
      crumbEl.appendChild(document.createTextNode(` / ${route.params.id}`));
    }
  };

  const renderWrongNetwork = () => {
    if (!wrongBar) return;
    const w = store.get('wallet');
    const isWrong = Boolean(w?.connected && w.chainId && w.chainId !== NETWORK.id);
    wrongBar.hidden = !isWrong;
    if (!isWrong) {
      wrongBar.innerHTML = '';
      return;
    }
    wrongBar.innerHTML = '';
    wrongBar.appendChild(
      h('span', null, `${STRINGS.topbar.wrongNetworkPrefix} ${NETWORK.name}`)
    );
    wrongBar.appendChild(
      h(
        'button',
        {
          type: 'button',
          className: 'wrong-network-bar__btn',
          onClick: async () => {
            try {
              await switchToTargetNetwork();
            } catch (err) {
              toast(err?.message || 'Could not switch network', { variant: 'bad' });
            }
          },
        },
        STRINGS.topbar.switchNetworkBtn
      )
    );
  };

  topbar.innerHTML = '';
  topbar.appendChild(h('div', { className: 'topbar__left' }, menuBtn, crumbEl));
  topbar.appendChild(searchBtn);
  topbar.appendChild(
    h('div', { className: 'topbar__right' }, caPill, runtimePill, notifWrap, createWalletMenu())
  );

  store.subscribe('route', renderCrumb);
  store.subscribe('notifications', renderNotifs);
  store.subscribe('wallet', renderWrongNetwork);
  renderCrumb();
  renderNotifs();
  renderWrongNetwork();
}
