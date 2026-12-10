import { EXPLORER } from '../../shared/chain/config.js';
import { isEscrowConfigured, watchChainBlocks, watchEscrowEvents } from '../../shared/chain/escrow.js';
import { STRINGS } from '../content/strings.js';
import * as api from '../data/api.js';
import { on } from '../data/events.js';
import { Badge } from '../ui/badge.js';
import { Button } from '../ui/button.js';
import { h } from '../ui/dom.js';
import { EmptyState } from '../ui/empty.js';
import { renderEscrowSetupCard } from '../ui/escrowGate.js';
import { dateTime, eth, relTime, shortAddr, shortId } from '../ui/format.js';
import { Skeleton } from '../ui/skeleton.js';
import { Tabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';

export default {
  title: STRINGS.pages.verdicts.title,

  render(_params, query = {}) {
    const root = h('div', null);
    let destroyed = false;
    let searchTimer = 0;
    const unsubs = [];

    const filterState = {
      result: query.result || 'all',
      q: query.q || '',
      runner: query.runner || 'all',
      page: Math.max(1, Number(query.page) || 1),
    };

    let allVerdicts = [];
    let runners = [];

    const syncUrl = () => {
      const sp = new URLSearchParams();
      if (filterState.result !== 'all') sp.set('result', filterState.result);
      if (filterState.q.trim()) sp.set('q', filterState.q.trim());
      if (filterState.runner !== 'all') sp.set('runner', filterState.runner);
      if (filterState.page > 1) sp.set('page', String(filterState.page));
      const qs = sp.toString();
      const next = qs ? `#/verdicts?${qs}` : '#/verdicts';
      if (window.location.hash !== next) window.history.replaceState(null, '', next);
    };

    const getFiltered = () => {
      let list = [...allVerdicts];
      if (filterState.result !== 'all') {
        list = list.filter((v) => v.result === filterState.result);
      }
      if (filterState.runner !== 'all') {
        const rLow = filterState.runner.toLowerCase();
        list = list.filter((v) => String(v.runnerId || '').toLowerCase() === rLow);
      }
      if (filterState.q.trim()) {
        const needle = filterState.q.trim().toLowerCase();
        list = list.filter(
          (v) =>
            String(v.capsuleId || '').toLowerCase().includes(needle) ||
            String(v.txHash || '').toLowerCase().includes(needle) ||
            String(v.runnerHandle || '').toLowerCase().includes(needle) ||
            String(v.runnerId || '').toLowerCase().includes(needle)
        );
      }
      return list;
    };

    const renderTable = (tableMount) => {
      syncUrl();
      tableMount.innerHTML = '';

      const filtered = getFiltered();
      if (!filtered.length) {
        const hasFilters = Boolean(filterState.result !== 'all' || filterState.q.trim() || filterState.runner !== 'all');
        tableMount.appendChild(
          EmptyState({
            title: STRINGS.verdicts.emptyTitle,
            body: STRINGS.verdicts.emptyBody,
            actionLabel: hasFilters ? STRINGS.verdicts.clearFilters : null,
            onAction: hasFilters
              ? () => {
                  filterState.result = 'all';
                  filterState.q = '';
                  filterState.runner = 'all';
                  filterState.page = 1;
                  renderPage();
                }
              : null,
          })
        );
        return;
      }

      const pageSize = 15;
      const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
      if (filterState.page > totalPages) filterState.page = totalPages;
      const startIdx = (filterState.page - 1) * pageSize;
      const pageItems = filtered.slice(startIdx, startIdx + pageSize);

      const tbody = h(
        'tbody',
        null,
        pageItems.map((v) =>
          h(
            'tr',
            null,
            h(
              'td',
              { dataset: { label: 'Capsule' } },
              h(
                'a',
                { href: `#/capsules/${v.capsuleId}`, style: { fontFamily: 'var(--f-mono)', color: 'var(--teal)' } },
                shortId(v.capsuleId)
              )
            ),
            h('td', { dataset: { label: 'Result' } }, Badge(v.result === 'pass' ? 'passed' : 'failed', v.result.toUpperCase())),
            h(
              'td',
              { dataset: { label: 'Runner' } },
              v.runnerId
                ? h(
                    'a',
                    { href: `#/runners/${encodeURIComponent(v.runnerId)}` },
                    v.runnerHandle || shortAddr(v.runnerId)
                  )
                : '—'
            ),
            h('td', { dataset: { label: 'Bounty' }, style: { fontFamily: 'var(--f-mono)' } }, eth(v.bountyWei ?? 0n)),
            h(
              'td',
              { dataset: { label: 'Arbiter tx' } },
              h(
                'a',
                {
                  href: `${EXPLORER}/tx/${v.txHash}`,
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  style: { fontFamily: 'var(--f-mono)', color: 'var(--teal)', textDecoration: 'underline' },
                },
                `${shortId(v.txHash)} ↗`
              )
            ),
            h(
              'td',
              { dataset: { label: 'Block time' } },
              v.signedAt ? dateTime(v.signedAt) : `Block #${v.blockNumber}`
            ),
            h(
              'td',
              { dataset: { label: 'Verify' }, style: { textAlign: 'right' } },
              h(
                'a',
                { href: `#/verify?tx=${encodeURIComponent(v.txHash)}`, className: 'btn btn--secondary btn--sm' },
                'Verify'
              )
            )
          )
        )
      );

      tableMount.appendChild(
        h(
          'div',
          { className: 'table-wrap' },
          h(
            'table',
            { className: 'data-table' },
            h(
              'thead',
              null,
              h(
                'tr',
                null,
                h('th', { scope: 'col' }, 'Capsule'),
                h('th', { scope: 'col' }, 'Result'),
                h('th', { scope: 'col' }, 'Runner'),
                h('th', { scope: 'col' }, 'Bounty'),
                h('th', { scope: 'col' }, 'Arbiter tx'),
                h('th', { scope: 'col' }, 'Block time'),
                h('th', { scope: 'col', style: { textAlign: 'right' } }, '')
              )
            ),
            tbody
          )
        )
      );

      const endIdx = Math.min(filtered.length, startIdx + pageItems.length);
      tableMount.appendChild(
        h(
          'div',
          { className: 'pagination' },
          h('span', { className: 'app-label' }, `${startIdx + 1}–${endIdx} of ${filtered.length}`),
          h(
            'div',
            { style: { display: 'flex', gap: '8px' } },
            Button({
              label: 'Prev',
              variant: 'secondary',
              size: 'sm',
              disabled: filterState.page <= 1,
              onClick: () => {
                filterState.page -= 1;
                renderTable(tableMount);
              },
            }),
            Button({
              label: 'Next',
              variant: 'secondary',
              size: 'sm',
              disabled: filterState.page >= totalPages,
              onClick: () => {
                filterState.page += 1;
                renderTable(tableMount);
              },
            })
          )
        )
      );
    };

    const renderPage = () => {
      if (destroyed) return;
      root.innerHTML = '';

      const passCount = allVerdicts.filter((v) => v.result === 'pass').length;
      const failCount = allVerdicts.filter((v) => v.result === 'fail').length;
      const totalCount = allVerdicts.length;
      const passRate = totalCount > 0 ? Math.round((passCount / totalCount) * 100) : 0;
      const lastSigned = allVerdicts[0]?.signedAt ? relTime(allVerdicts[0].signedAt) : '—';

      const tableMount = h('div', null);

      root.appendChild(
        h(
          'div',
          { className: 'page-head' },
          h(
            'div',
            null,
            h('div', { className: 'app-label' }, `■ ${STRINGS.verdicts.label}`),
            h('h1', { className: 'app-title', style: { marginTop: '6px' } }, STRINGS.verdicts.title),
            h('p', { className: 'page-head__sub' }, STRINGS.verdicts.sub)
          )
        )
      );

      root.appendChild(
        h(
          'div',
          { className: 'net-strip', style: { marginBottom: '16px' } },
          h('span', { className: 'net-strip__item' }, `TOTAL ${totalCount}`),
          h('span', { className: 'net-strip__item', style: { color: 'var(--ok)' } }, `PASS ${passCount}`),
          h('span', { className: 'net-strip__item', style: { color: 'var(--bad)' } }, `FAIL ${failCount}`),
          h('span', { className: 'net-strip__item' }, `PASS RATE ${passRate}%`),
          h('span', { className: 'net-strip__item' }, `LAST VERDICT ${lastSigned}`)
        )
      );

      const searchInput = h('input', {
        type: 'search',
        className: 'field__input',
        style: { width: '260px', height: '36px' },
        value: filterState.q,
        placeholder: 'Search capsule, tx hash, or runner…',
        'aria-label': 'Search verdicts',
        onInput: (e) => {
          filterState.q = e.target.value;
          filterState.page = 1;
          clearTimeout(searchTimer);
          searchTimer = setTimeout(() => renderTable(tableMount), 150);
        },
      });

      const runnerSelect = h(
        'select',
        {
          className: 'field__select',
          style: { width: '170px', height: '36px' },
          'aria-label': 'Filter by runner',
          onChange: (e) => {
            filterState.runner = e.target.value;
            filterState.page = 1;
            renderTable(tableMount);
          },
        },
        [
          h('option', { value: 'all', selected: filterState.runner === 'all' }, 'All runners'),
          ...runners.map((r) =>
            h('option', { value: r.address, selected: r.address.toLowerCase() === filterState.runner.toLowerCase() }, r.handle)
          ),
        ]
      );

      root.appendChild(
        h(
          'div',
          { className: 'detail-tabs-wrap' },
          Tabs({
            items: [
              { id: 'all', label: `All (${totalCount})` },
              { id: 'pass', label: `Pass (${passCount})` },
              { id: 'fail', label: `Fail (${failCount})` },
            ],
            activeId: filterState.result,
            onChange: (id) => {
              filterState.result = id;
              filterState.page = 1;
              renderTable(tableMount);
            },
          })
        )
      );

      root.appendChild(
        h(
          'div',
          { className: 'toolbar' },
          h('div', { className: 'toolbar__left' }, searchInput),
          h('div', { className: 'toolbar__right' }, runnerSelect)
        )
      );

      root.appendChild(tableMount);
      renderTable(tableMount);
    };

    const loadAll = async () => {
      root.innerHTML = '';
      if (!isEscrowConfigured()) {
        root.appendChild(renderEscrowSetupCard());
        return;
      }

      if (!allVerdicts.length) {
        root.appendChild(Skeleton({ lines: 5, cardHeight: 100 }));
      }
      try {
        const [vRes, rList] = await Promise.all([
          api.listVerdicts(),
          api.listRunners(),
        ]);
        if (destroyed) return;
        allVerdicts = vRes.items;
        runners = rList;
        renderPage();
      } catch (err) {
        if (!destroyed) toast(err?.message || STRINGS.common.errorCardTitle, { variant: 'bad' });
      }
    };

    unsubs.push(on('tx:confirmed', loadAll));
    unsubs.push(watchEscrowEvents(loadAll));
    unsubs.push(watchChainBlocks(loadAll, 12000));
    loadAll();

    this._cleanup = () => {
      destroyed = true;
      clearTimeout(searchTimer);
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
