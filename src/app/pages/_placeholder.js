import { STRINGS } from '../content/strings.js';
import { renderWalletGate } from '../shell/walletMenu.js';
import { store } from '../state.js';
import { h } from '../ui/dom.js';
import { EmptyState } from '../ui/empty.js';

export function makePlaceholderPage({ key, requireWallet = false }) {
  const meta = STRINGS.pages[key] || STRINGS.pages.notFound;
  let unsub = null;

  return {
    title: meta.title,
    render(params) {
      const container = h('div', null);

      const draw = () => {
        container.innerHTML = '';
        const header = h(
          'div',
          { className: 'page-head' },
          h(
            'div',
            null,
            h('h1', { className: 'app-title' }, meta.title),
            h('p', { className: 'page-head__sub' }, meta.desc)
          )
        );
        container.appendChild(header);

        const wallet = store.get('wallet');
        if (requireWallet && (!wallet.connected || !wallet.address)) {
          container.appendChild(renderWalletGate());
          return;
        }

        const body = params?.id
          ? `${STRINGS.common.comingSoon} (${params.id})`
          : STRINGS.common.comingSoon;

        container.appendChild(
          EmptyState({
            title: meta.title,
            body,
          })
        );
      };

      draw();
      if (requireWallet) {
        unsub = store.subscribe('wallet', draw);
      }
      return container;
    },
    destroy() {
      unsub?.();
      unsub = null;
    },
  };
}
