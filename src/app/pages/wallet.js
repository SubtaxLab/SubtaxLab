import { EXPLORER, NETWORK, TREASURY } from '../../shared/chain/config.js';
import {
  isEscrowConfigured,
  watchChainBlocks,
  watchEscrowEvents,
  withdraw as txWithdraw,
} from '../../shared/chain/escrow.js';
import { disconnect, openAccount } from '../../shared/chain/wallet.js';
import { STRINGS } from '../content/strings.js';
import * as api from '../data/api.js';
import { on } from '../data/events.js';
import { renderWalletGate } from '../shell/walletMenu.js';
import { store } from '../state.js';
import { Badge } from '../ui/badge.js';
import { Button } from '../ui/button.js';
import { Card } from '../ui/card.js';
import { CopyButton } from '../ui/copy.js';
import { h } from '../ui/dom.js';
import { EmptyState } from '../ui/empty.js';
import { renderEscrowSetupCard } from '../ui/escrowGate.js';
import { dateTime, eth, shortAddr, shortId } from '../ui/format.js';
import { Skeleton } from '../ui/skeleton.js';
import { toast } from '../ui/toast.js';
import { openTxFlow } from '../ui/txFlow.js';

function parseWei(v) {
  try {
    return typeof v === 'bigint' ? v : BigInt(v || 0);
  } catch {
    return 0n;
  }
}

export default {
  title: STRINGS.pages.wallet.title,

  render() {
    const root = h('div', null);
    let destroyed = false;
    const unsubs = [];

    const renderPage = async () => {
      const wallet = store.get('wallet');
      root.innerHTML = '';

      if (!isEscrowConfigured()) {
        root.appendChild(renderEscrowSetupCard());
        return;
      }

      if (!wallet?.connected || !wallet.address) {
        root.appendChild(
          h(
            'div',
            { className: 'page-head' },
            h(
              'div',
              null,
              h('div', { className: 'app-label' }, `■ ${STRINGS.walletPage.label}`),
              h('h1', { className: 'app-title', style: { marginTop: '6px' } }, STRINGS.walletPage.title),
              h('p', { className: 'page-head__sub' }, STRINGS.pages.wallet.desc)
            )
          )
        );
        root.appendChild(renderWalletGate());
        return;
      }

      root.appendChild(Skeleton({ lines: 4, cardHeight: 160 }));

      try {
        const [summary, liveBalanceWei, history] = await Promise.all([
          api.getSummary(wallet.address),
          api.getWalletBalance(wallet.address),
          api.listWalletHistory(wallet.address),
        ]);
        if (destroyed) return;

        const availWei = typeof wallet.balanceWei === 'bigint' ? wallet.balanceWei : liveBalanceWei;
        const lockedWei = parseWei(summary?.lockedTotalWei);
        const totalWei = availWei + lockedWei;
        const pendingWei = parseWei(summary?.protocol?.pendingWithdrawal);
        const feePct = ((summary?.protocol?.feeBps ?? 250) / 100).toFixed(2).replace(/\.?0+$/, '');

        const openLockedCaps = (summary?.capsules || []).filter(
          (c) => c.status === 'sealed' || c.status === 'matched'
        );

        const availPct = totalWei > 0n ? Number((availWei * 100n) / totalWei) : 100;
        const lockedPct = 100 - availPct;

        const iconEl = wallet.icon
          ? h('img', {
              src: wallet.icon,
              alt: '',
              className: 'wallet-connector-icon',
              style: { width: '24px', height: '24px' },
            })
          : h('span', {
              className: 'wallet-neutral-sq',
              style: { width: '24px', height: '24px' },
              'aria-hidden': 'true',
            });

        root.innerHTML = '';

        root.appendChild(
          h(
            'div',
            { className: 'page-head' },
            h(
              'div',
              null,
              h('div', { className: 'app-label' }, `■ ${STRINGS.walletPage.label}`),
              h('h1', { className: 'app-title', style: { marginTop: '6px' } }, STRINGS.walletPage.title),
              h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '10px' } },
                iconEl,
                wallet.ensName ? h('strong', { style: { fontSize: '0.92rem' } }, wallet.ensName) : null,
                h('span', { style: { fontFamily: 'var(--f-mono)', fontSize: '0.82rem', wordBreak: 'break-all' } }, wallet.address),
                CopyButton({ text: wallet.address, label: STRINGS.common.copy }),
                h('span', { className: 'cap-card__kind' }, NETWORK.name)
              )
            ),
            h(
              'div',
              { className: 'page-actions' },
              pendingWei > 0n
                ? Button({
                    label: `Withdraw ${eth(pendingWei)}`,
                    variant: 'primary',
                    onClick: () =>
                      openTxFlow({
                        title: 'Withdraw pending ETH',
                        summaryRows: [['Pending balance', eth(pendingWei)]],
                        functionName: 'withdraw',
                        args: [],
                        writeFn: (onHash) => txWithdraw({ onHash }),
                        onSuccess: () => {
                          toast(`Withdrew ${eth(pendingWei)}`, { variant: 'ok' });
                          renderPage();
                        },
                      }),
                  })
                : null,
              h(
                'a',
                {
                  href: `${EXPLORER}/address/${wallet.address}`,
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  className: 'btn btn--secondary btn--md',
                },
                STRINGS.wallet.viewExplorer
              ),
              Button({
                label: STRINGS.wallet.switchAccount,
                variant: 'secondary',
                onClick: () => openAccount(),
              }),
              Button({
                label: STRINGS.wallet.disconnect,
                variant: 'ghost',
                onClick: () => disconnect(),
              })
            )
          )
        );

        root.appendChild(
          h(
            'section',
            { className: 'wallet-hero' },
            h(
              'div',
              null,
              h('div', { className: 'app-label' }, STRINGS.walletPage.totalLabel),
              h('div', { className: 'wallet-hero__total fx-grad' }, eth(availWei)),
              h(
                'div',
                { className: 'wallet-seg-bar', role: 'img', 'aria-label': `Available ${availPct}% and Locked ${lockedPct}%` },
                h('div', { className: 'wallet-seg-bar__avail', style: { width: `${availPct}%` } }),
                h('div', { className: 'wallet-seg-bar__locked', style: { width: `${lockedPct}%` } })
              ),
              h(
                'div',
                { className: 'wallet-seg-legend' },
                h('span', { className: 'app-label' }, `Available ${eth(availWei)} (${availPct}%)`),
                h('span', { className: 'app-label', style: { color: 'var(--teal)' } }, `Locked ${eth(lockedWei)} (${lockedPct}%)`)
              )
            ),
            h(
              'div',
              { className: 'wallet-mini-stats' },
              h(
                'div',
                { className: 'wallet-mini-stat' },
                h('span', { className: 'app-label' }, 'Connector'),
                h('span', null, wallet.connectorName || 'EVM wallet')
              ),
              h(
                'div',
                { className: 'wallet-mini-stat' },
                h('span', { className: 'app-label' }, 'Locked in open capsules'),
                h('span', { style: { fontFamily: 'var(--f-mono)' } }, eth(lockedWei))
              ),
              h(
                'div',
                { className: 'wallet-mini-stat' },
                h('span', { className: 'app-label' }, 'Pending withdrawal'),
                h('span', { style: { fontFamily: 'var(--f-mono)' } }, eth(pendingWei))
              ),
              h(
                'div',
                { className: 'wallet-mini-stat' },
                h('span', { className: 'app-label' }, 'Network'),
                h('span', null, NETWORK.name)
              )
            )
          )
        );

        root.appendChild(
          Card({
            title: 'Fee recipient',
            children: [
              h(
                'p',
                { className: 'field__helper', style: { marginBottom: '10px' } },
                `All platform fees (${feePct}% on PASS verdicts) and Studio purchases are paid by the SubtexEscrow contract to ${TREASURY}.`
              ),
              h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' } },
                h('span', { style: { fontFamily: 'var(--f-mono)', fontSize: '0.8rem' } }, TREASURY),
                CopyButton({ text: TREASURY }),
                h(
                  'a',
                  {
                    href: `${EXPLORER}/address/${TREASURY}`,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                    style: { color: 'var(--teal)', fontFamily: 'var(--f-mono)', fontSize: '0.78rem', textDecoration: 'underline' },
                  },
                  'View on Blockscout ↗'
                )
              ),
            ],
          })
        );

        root.appendChild(
          h(
            'div',
            { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px', marginTop: '16px' } },
            Card({
              title: `${STRINGS.walletPage.escrowTitle} (${openLockedCaps.length})`,
              children: openLockedCaps.length
                ? h(
                    'div',
                    { className: 'summary-rows' },
                    openLockedCaps.map((c) =>
                      h(
                        'div',
                        { className: 'summary-row' },
                        h(
                          'div',
                          { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
                          Badge(c.status),
                          h('a', { href: `#/capsules/${c.id}`, style: { fontFamily: 'var(--f-mono)', color: 'var(--teal)' } }, shortId(c.id))
                        ),
                        h('span', { style: { fontFamily: 'var(--f-mono)' } }, eth(parseWei(c.bountyWei) + parseWei(c.feeWei)))
                      )
                    )
                  )
                : EmptyState({
                    title: STRINGS.walletPage.escrowEmpty,
                    body: 'ETH locked inside active Sealed or Matched capsules appears here.',
                  }),
            }),
            Card({
              title: STRINGS.walletPage.historyTitle,
              children: history.length
                ? h(
                    'div',
                    { className: 'summary-rows' },
                    history.map((item) =>
                      h(
                        'div',
                        { className: 'summary-row' },
                        h(
                          'div',
                          null,
                          h('div', { style: { fontWeight: '500', fontSize: '0.86rem' } }, item.label),
                          h(
                            'div',
                            { className: 'field__helper', style: { fontSize: '0.74rem' } },
                            `${item.at ? dateTime(item.at) : `Block #${item.blockNumber}`}${item.capsuleId ? ` · ${shortId(item.capsuleId)}` : ''}`
                          )
                        ),
                        h(
                          'div',
                          { style: { textAlign: 'right' } },
                          h(
                            'div',
                            { style: { fontFamily: 'var(--f-mono)', color: item.sign === '+' ? 'var(--ok)' : 'var(--silver)' } },
                            `${item.sign}${eth(item.amountWei)}`
                          ),
                          h(
                            'a',
                            {
                              href: `${EXPLORER}/tx/${item.txHash}`,
                              target: '_blank',
                              rel: 'noopener noreferrer',
                              style: { color: 'var(--teal)', fontFamily: 'var(--f-mono)', fontSize: '0.72rem', textDecoration: 'underline' },
                            },
                            `${shortAddr(item.txHash)} ↗`
                          )
                        )
                      )
                    )
                  )
                : EmptyState({
                    title: 'No settlement history yet',
                    body: 'Locks, refunds, payouts, and Studio transactions appear here.',
                  }),
            })
          )
        );
      } catch (err) {
        if (!destroyed) toast(err?.message || STRINGS.common.errorCardTitle, { variant: 'bad' });
      }
    };

    unsubs.push(store.subscribe('wallet', renderPage));
    unsubs.push(on('capsule:updated', renderPage));
    unsubs.push(on('tx:confirmed', renderPage));
    unsubs.push(watchEscrowEvents(renderPage));
    unsubs.push(watchChainBlocks(renderPage, 12000));

    renderPage();

    this._cleanup = () => {
      destroyed = true;
      for (const fn of unsubs) {
        try {
          fn();
        } catch {
          // Ignore
        }
      }
    };

    return root;
  },

  destroy() {
    this._cleanup?.();
    this._cleanup = null;
  },
};
