import { EXPLORER, NETWORK } from '../../shared/chain/config.js';
import { disconnect, openAccount, openConnect } from '../../shared/chain/wallet.js';
import { STRINGS } from '../content/strings.js';
import { navigate } from '../router.js';
import { store } from '../state.js';
import { Button } from '../ui/button.js';
import { CopyButton } from '../ui/copy.js';
import { h } from '../ui/dom.js';
import { EmptyState } from '../ui/empty.js';
import { eth, shortAddr } from '../ui/format.js';
import { toast } from '../ui/toast.js';

function renderConnectorIcon(wallet) {
  if (wallet.icon) {
    const img = h('img', {
      src: wallet.icon,
      alt: '',
      className: 'wallet-connector-icon',
    });
    img.addEventListener('error', () => {
      const fallback = h('span', { className: 'wallet-neutral-sq', 'aria-hidden': 'true' });
      img.replaceWith(fallback);
    });
    return img;
  }
  return h('span', { className: 'wallet-neutral-sq', 'aria-hidden': 'true' });
}

export function renderWalletGate() {
  return EmptyState({
    title: STRINGS.wallet.gateTitle,
    body: STRINGS.wallet.gateBody,
    actionLabel: STRINGS.wallet.gateBtn,
    onAction: () => openConnect(),
  });
}

export function createWalletMenu() {
  const wrap = h('div', { className: 'wallet-wrap' });
  let dropdownOpen = false;

  const closeDropdown = () => {
    if (!dropdownOpen) return;
    dropdownOpen = false;
    const panel = wrap.querySelector('.dropdown-panel');
    const btn = wrap.querySelector('.wallet-chip');
    if (panel) panel.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  };

  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target)) closeDropdown();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeDropdown();
  });

  const render = () => {
    wrap.innerHTML = '';
    dropdownOpen = false;
    const wallet = store.get('wallet');

    if (!wallet?.connected || !wallet.address) {
      wrap.appendChild(
        Button({
          label: STRINGS.wallet.connectBtn,
          variant: 'primary',
          size: 'sm',
          onClick: () => openConnect(),
        })
      );
      return;
    }

    const displayLabel = wallet.ensName || shortAddr(wallet.address);
    const networkLabel =
      wallet.chainId === NETWORK.id ? NETWORK.name : `Chain ${wallet.chainId || '?'}`;

    const panel = h(
      'div',
      { className: 'dropdown-panel wallet-dropdown', hidden: true },
      h(
        'div',
        { className: 'wallet-dropdown__addr' },
        h('span', { className: 'wallet-dropdown__addr-text' }, wallet.address),
        CopyButton({ text: wallet.address, toastMsg: STRINGS.wallet.copied })
      ),
      h(
        'div',
        { className: 'wallet-dropdown__row' },
        h('span', { className: 'app-label' }, STRINGS.wallet.balanceLabel),
        h(
          'span',
          { style: { fontFamily: 'var(--f-mono)', fontSize: '0.8rem' } },
          wallet.balanceWei !== null && wallet.balanceWei !== undefined
            ? eth(wallet.balanceWei)
            : '—'
        )
      ),
      h(
        'div',
        { className: 'wallet-dropdown__actions' },
        h(
          'a',
          {
            href: `${EXPLORER}/address/${wallet.address}`,
            target: '_blank',
            rel: 'noopener noreferrer',
            className: 'wallet-dropdown__link',
            onClick: () => closeDropdown(),
          },
          STRINGS.wallet.viewExplorer
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'wallet-dropdown__link',
            onClick: () => {
              closeDropdown();
              navigate('#/wallet');
            },
          },
          'Wallet'
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'wallet-dropdown__link',
            onClick: () => {
              closeDropdown();
              openAccount();
            },
          },
          STRINGS.wallet.switchAccount
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'wallet-dropdown__link wallet-dropdown__link--danger',
            onClick: async () => {
              closeDropdown();
              await disconnect();
              toast('Wallet disconnected', { variant: 'info' });
            },
          },
          STRINGS.wallet.disconnect
        )
      )
    );

    const chipBtn = h(
      'button',
      {
        type: 'button',
        className: 'wallet-chip',
        'aria-expanded': 'false',
        'aria-haspopup': 'true',
        onClick: (e) => {
          e.stopPropagation();
          dropdownOpen = !dropdownOpen;
          panel.hidden = !dropdownOpen;
          chipBtn.setAttribute('aria-expanded', dropdownOpen ? 'true' : 'false');
        },
      },
      renderConnectorIcon(wallet),
      h('span', null, displayLabel),
      h('span', { className: 'wallet-net-tag' }, networkLabel)
    );

    wrap.appendChild(chipBtn);
    wrap.appendChild(panel);
  };

  store.subscribe('wallet', render);
  render();

  return wrap;
}
