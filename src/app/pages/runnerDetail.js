import { EXPLORER } from '../../shared/chain/config.js';
import { isEscrowConfigured } from '../../shared/chain/escrow.js';
import { STRINGS } from '../content/strings.js';
import * as api from '../data/api.js';
import { navigate } from '../router.js';
import { Badge } from '../ui/badge.js';
import { Button } from '../ui/button.js';
import { Card } from '../ui/card.js';
import { CopyButton } from '../ui/copy.js';
import { h } from '../ui/dom.js';
import { EmptyState } from '../ui/empty.js';
import { renderEscrowSetupCard } from '../ui/escrowGate.js';
import { dateTime, eth, relTime, shortAddr, shortId } from '../ui/format.js';
import { Skeleton } from '../ui/skeleton.js';
import { Table } from '../ui/table.js';
import { Tabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { renderNotFoundView } from './notFound.js';
import { buildRunnerAvatar } from './runners/avatar.js';

export default {
  title: (params) => `${shortAddr(params?.id || 'Runner')} — Runner`,

  render(params) {
    const root = h('div', null);
    const id = params?.id;
    let destroyed = false;
    let activeTab = 'history';

    let runner = null;
    let historyCapsules = [];
    let runnerVerdicts = [];

    const renderView = () => {
      if (destroyed) return;
      root.innerHTML = '';

      if (!isEscrowConfigured()) {
        root.appendChild(renderEscrowSetupCard());
        return;
      }

      if (!runner) {
        document.title = `${STRINGS.runners.notFoundMsg}${STRINGS.docTitleSuffix}`;
        root.appendChild(renderNotFoundView(STRINGS.runners.notFoundMsg));
        return;
      }

      document.title = `${runner.handle}${STRINGS.docTitleSuffix}`;
      const passPct = Math.round(runner.stats.passRate * 100);

      root.appendChild(
        h(
          'div',
          { className: 'page-head' },
          h(
            'div',
            null,
            h('div', { className: 'app-label' }, h('a', { href: '#/runners' }, 'RUNNERS'), ` / ${runner.handle}`),
            h(
              'div',
              { className: 'profile-hero', style: { marginTop: '10px' } },
              buildRunnerAvatar(runner.address, 64),
              h(
                'div',
                null,
                h('h1', { className: 'app-title' }, runner.handle),
                h(
                  'div',
                  { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '6px' } },
                  h('span', { style: { fontFamily: 'var(--f-mono)', fontSize: '0.8rem' } }, runner.address),
                  CopyButton({ text: runner.address }),
                  h(
                    'a',
                    {
                      href: `${EXPLORER}/address/${runner.address}`,
                      target: '_blank',
                      rel: 'noopener noreferrer',
                      style: { color: 'var(--teal)', fontFamily: 'var(--f-mono)', fontSize: '0.76rem', textDecoration: 'underline' },
                    },
                    'Blockscout ↗'
                  )
                ),
                h('p', { className: 'page-head__sub', style: { marginTop: '4px' } }, runner.joinedAt ? `Registered ${dateTime(runner.joinedAt)}` : 'Registered on-chain')
              )
            )
          ),
          h(
            'div',
            { className: 'page-actions' },
            Button({
              label: runner.savedByMe ? 'Saved ★' : 'Save runner',
              variant: 'secondary',
              className: runner.savedByMe ? 'btn--approved' : '',
              onClick: async () => {
                const updated = await api.toggleApproveRunner(runner.address);
                runner.savedByMe = updated.savedByMe;
                toast(updated.savedByMe ? `Saved ${runner.handle}` : `Removed ${runner.handle} from saved`, { variant: 'ok' });
                renderView();
              },
            }),
            Button({
              label: `Seal a capsule for ${runner.handle}`,
              variant: 'primary',
              onClick: () => navigate(`#/seal?runner=${encodeURIComponent(runner.address)}`),
            })
          )
        )
      );

      const tileDefs = [
        { label: 'Runs', text: String(runner.stats.runs) },
        { label: 'Passes', text: String(runner.stats.passes) },
        { label: 'Fails', text: String(runner.stats.fails) },
        { label: 'Pass rate', text: `${passPct}%` },
        { label: 'Earned', text: eth(runner.stats.earnedWei ?? 0n) },
      ];
      root.appendChild(
        h(
          'div',
          { className: 'runner-stats-5' },
          tileDefs.map((t) =>
            h('div', { className: 'runner-stat-tile' }, h('div', { className: 'app-label' }, t.label), h('div', { className: 'runner-stat-tile__val' }, t.text))
          )
        )
      );

      const tabBody = h('div', null);
      const drawTab = () => {
        tabBody.innerHTML = '';
        if (activeTab === 'history') {
          tabBody.appendChild(
            Table({
              columns: [
                { key: 'title', label: 'Capsule', render: (c) => c.title },
                { key: 'status', label: 'Status', render: (c) => Badge(c.status) },
                { key: 'bounty', label: 'Bounty', render: (c) => eth(c.bountyWei ?? 0n) },
                { key: 'updatedAt', label: 'Updated', render: (c) => relTime(c.updatedAt || c.createdAt) },
              ],
              rows: historyCapsules,
              onRowClick: (c) => navigate(`#/capsules/${c.id}`),
              empty: EmptyState({
                title: 'No capsules handled yet',
                body: `No on-chain capsules have been assigned to ${runner.handle} yet.`,
              }),
            })
          );
        } else {
          tabBody.appendChild(
            Card({
              title: 'On-chain verdicts',
              children: runnerVerdicts.length
                ? runnerVerdicts.map((v) =>
                    h(
                      'div',
                      { className: 'verdict-row' },
                      Badge(v.result === 'pass' ? 'passed' : 'failed', v.result.toUpperCase()),
                      h(
                        'div',
                        null,
                        h('div', { className: 'verdict-row__title' }, shortId(v.capsuleId)),
                        h('div', { className: 'verdict-row__meta' }, `${v.signedAt ? dateTime(v.signedAt) : `Block #${v.blockNumber}`} · ${shortId(v.txHash)}`)
                      ),
                      h('a', { href: `#/verify?tx=${encodeURIComponent(v.txHash)}`, className: 'btn btn--secondary btn--sm' }, 'Verify')
                    )
                  )
                : h('p', { className: 'field__helper' }, 'No on-chain verdicts recorded for this runner yet.'),
            })
          );
        }
      };

      root.appendChild(
        h(
          'div',
          { className: 'detail-tabs-wrap' },
          Tabs({
            items: [
              { id: 'history', label: `Assigned capsules (${historyCapsules.length})` },
              { id: 'verdicts', label: `Verdicts (${runnerVerdicts.length})` },
            ],
            activeId: activeTab,
            onChange: (next) => {
              activeTab = next;
              drawTab();
            },
          })
        )
      );
      root.appendChild(tabBody);
      drawTab();
    };

    const load = async () => {
      if (!isEscrowConfigured()) {
        renderView();
        return;
      }
      root.innerHTML = '';
      root.appendChild(Skeleton({ lines: 5, cardHeight: 160 }));
      try {
        const [r, capRes, verdictRes] = await Promise.all([
          api.getRunner(id),
          api.listCapsules({ owner: null }),
          api.listVerdicts({ runner: id }),
        ]);
        if (destroyed) return;
        runner = r;
        const low = String(id || '').toLowerCase();
        historyCapsules = (capRes.items || []).filter((c) => String(c.runnerId || '').toLowerCase() === low);
        runnerVerdicts = verdictRes.items || [];
        renderView();
      } catch (err) {
        if (!destroyed) toast(err?.message || STRINGS.common.errorCardTitle, { variant: 'bad' });
      }
    };

    load();

    this._cleanup = () => {
      destroyed = true;
    };

    return root;
  },

  destroy() {
    this._cleanup?.();
    this._cleanup = null;
  },
};
