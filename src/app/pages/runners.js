import { isEscrowConfigured, watchChainBlocks, watchEscrowEvents } from '../../shared/chain/escrow.js';
import { STRINGS } from '../content/strings.js';
import * as api from '../data/api.js';
import { on } from '../data/events.js';
import { Button } from '../ui/button.js';
import { h } from '../ui/dom.js';
import { EmptyState } from '../ui/empty.js';
import { renderEscrowSetupCard } from '../ui/escrowGate.js';
import { ToggleField } from '../ui/field.js';
import { eth, relTime, shortAddr } from '../ui/format.js';
import { openModal } from '../ui/modal.js';
import { Skeleton } from '../ui/skeleton.js';
import { toast } from '../ui/toast.js';
import { buildRunnerAvatar } from './runners/avatar.js';

export default {
  title: STRINGS.pages.runners.title,

  render(_params, query = {}) {
    const root = h('div', null);
    let destroyed = false;
    let searchTimer = 0;
    const unsubs = [];

    const filterState = {
      q: query.q || '',
      savedOnly: query.saved === '1',
      sort: query.sort || 'passRate',
    };

    let allRunners = [];
    const selectedCompare = new Set();

    const syncUrl = () => {
      const sp = new URLSearchParams();
      if (filterState.q.trim()) sp.set('q', filterState.q.trim());
      if (filterState.savedOnly) sp.set('saved', '1');
      if (filterState.sort !== 'passRate') sp.set('sort', filterState.sort);
      const qs = sp.toString();
      const hash = qs ? `#/runners?${qs}` : '#/runners';
      if (window.location.hash !== hash) {
        window.history.replaceState(null, '', hash);
      }
    };

    const getFilteredAndSorted = () => {
      let list = [...allRunners];
      if (filterState.q.trim()) {
        const needle = filterState.q.trim().toLowerCase();
        list = list.filter(
          (r) =>
            String(r.handle || '').toLowerCase().includes(needle) ||
            String(r.address || '').toLowerCase().includes(needle)
        );
      }
      if (filterState.savedOnly) {
        list = list.filter((r) => r.savedByMe);
      }

      if (filterState.sort === 'runs') {
        list.sort((a, b) => b.stats.runs - a.stats.runs);
      } else if (filterState.sort === 'earned') {
        list.sort((a, b) => {
          const d = BigInt(b.stats?.earnedWei || 0) - BigInt(a.stats?.earnedWei || 0);
          return d > 0n ? 1 : d < 0n ? -1 : 0;
        });
      } else if (filterState.sort === 'newest') {
        list.sort((a, b) => Date.parse(b.joinedAt || 0) - Date.parse(a.joinedAt || 0));
      } else {
        list.sort((a, b) => b.stats.passRate - a.stats.passRate);
      }

      return list;
    };

    const openCompareModal = () => {
      const picked = allRunners.filter((r) => selectedCompare.has(r.address));
      const rows = [
        ['Address', (r) => shortAddr(r.address)],
        ['Saved', (r) => (r.savedByMe ? 'Yes' : 'No')],
        ['Runs', (r) => String(r.stats.runs)],
        ['Passes', (r) => String(r.stats.passes)],
        ['Fails', (r) => String(r.stats.fails)],
        ['Pass rate', (r) => `${Math.round(r.stats.passRate * 100)}%`],
        ['Earned', (r) => eth(r.stats.earnedWei ?? 0n)],
      ];

      const table = h(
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
              h('th', { scope: 'col' }, 'Metric'),
              picked.map((r) => h('th', { scope: 'col' }, r.handle))
            )
          ),
          h(
            'tbody',
            null,
            rows.map(([label, getter]) =>
              h('tr', null, h('th', { scope: 'row' }, label), picked.map((r) => h('td', null, getter(r))))
            )
          )
        )
      );

      let handle = null;
      handle = openModal({
        title: `${STRINGS.runners.compareTitle} (${picked.length})`,
        content: h(
          'div',
          null,
          table,
          h('div', { className: 'modal__actions' }, Button({ label: STRINGS.common.close, variant: 'primary', onClick: () => handle?.close() }))
        ),
      });
    };

    const handleToggleSave = async (runner, gridMount, compareMount) => {
      const updated = await api.toggleApproveRunner(runner.address);
      allRunners = allRunners.map((r) =>
        r.address.toLowerCase() === updated.id.toLowerCase()
          ? { ...r, savedByMe: updated.savedByMe }
          : r
      );
      toast(updated.savedByMe ? `Saved ${runner.handle}` : `Removed ${runner.handle} from saved`, {
        variant: 'ok',
      });
      renderGridAndCompare(gridMount, compareMount);
    };

    const renderGridAndCompare = (gridMount, compareMount) => {
      syncUrl();
      gridMount.innerHTML = '';
      compareMount.innerHTML = '';

      const filtered = getFilteredAndSorted();
      if (!filtered.length) {
        const hasFilters = Boolean(filterState.q.trim() || filterState.savedOnly);
        gridMount.appendChild(
          EmptyState({
            title: STRINGS.runners.emptyTitle,
            body: 'No registered runner addresses match yet. Agents can register via Runner mode (#/jobs).',
            actionLabel: hasFilters ? STRINGS.runners.clearFilters : null,
            onAction: hasFilters
              ? () => {
                  filterState.q = '';
                  filterState.savedOnly = false;
                  renderPage();
                }
              : null,
          })
        );
      } else {
        gridMount.appendChild(
          h(
            'div',
            { className: 'runners-grid' },
            filtered.map((r) => {
              const passPct = Math.round(r.stats.passRate * 100);
              const isChecked = selectedCompare.has(r.address);

              const compareCheck = h('input', {
                type: 'checkbox',
                checked: isChecked,
                'aria-label': `Compare ${r.handle}`,
                onChange: (e) => {
                  if (e.target.checked) {
                    if (selectedCompare.size >= 3) {
                      e.target.checked = false;
                      toast('Select up to 3 runners to compare', { variant: 'warn' });
                      return;
                    }
                    selectedCompare.add(r.address);
                  } else {
                    selectedCompare.delete(r.address);
                  }
                  renderGridAndCompare(gridMount, compareMount);
                },
              });

              return h(
                'article',
                { className: 'runner-card' },
                h(
                  'div',
                  { className: 'runner-card__head' },
                  h(
                    'div',
                    { className: 'runner-card__id' },
                    buildRunnerAvatar(r.address, 48),
                    h(
                      'div',
                      null,
                      h('div', { className: 'runner-card__handle' }, r.handle),
                      h('div', { className: 'app-label', style: { fontFamily: 'var(--f-mono)' } }, shortAddr(r.address))
                    )
                  ),
                  h('label', { className: 'app-label', style: { display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' } }, compareCheck, 'Compare')
                ),
                h(
                  'div',
                  { className: 'field__helper', style: { fontSize: '0.78rem' } },
                  r.joinedAt ? `Registered ${relTime(r.joinedAt)}` : 'Registered on-chain'
                ),
                h(
                  'div',
                  { className: 'runner-mini-stats' },
                  h('div', null, h('div', { className: 'app-label' }, 'Runs'), h('div', { className: 'runner-mini-val' }, String(r.stats.runs))),
                  h('div', null, h('div', { className: 'app-label' }, 'Pass'), h('div', { className: 'runner-mini-val' }, `${passPct}%`)),
                  h('div', null, h('div', { className: 'app-label' }, 'Fails'), h('div', { className: 'runner-mini-val' }, String(r.stats.fails))),
                  h('div', null, h('div', { className: 'app-label' }, 'Earned'), h('div', { className: 'runner-mini-val' }, eth(r.stats.earnedWei ?? 0n)))
                ),
                h(
                  'div',
                  { className: 'pass-meter', title: `Pass rate ${passPct}%` },
                  h('div', { className: 'pass-meter__fill', style: { width: `${passPct}%` } })
                ),
                h(
                  'div',
                  { className: 'runner-card__foot' },
                  Button({
                    label: r.savedByMe ? 'Saved ★' : 'Save runner',
                    variant: 'secondary',
                    size: 'sm',
                    className: r.savedByMe ? 'btn--approved' : '',
                    onClick: () => handleToggleSave(r, gridMount, compareMount),
                  }),
                  h('a', { href: `#/runners/${encodeURIComponent(r.address)}`, className: 'btn btn--ghost btn--sm' }, STRINGS.runners.viewProfile)
                )
              );
            })
          )
        );
      }

      if (selectedCompare.size >= 2) {
        compareMount.appendChild(
          h(
            'div',
            { className: 'compare-bar' },
            h('span', { className: 'app-label' }, `${selectedCompare.size} runners selected for comparison`),
            h(
              'div',
              { style: { display: 'flex', gap: '8px' } },
              Button({
                label: 'Clear',
                variant: 'ghost',
                size: 'sm',
                onClick: () => {
                  selectedCompare.clear();
                  renderGridAndCompare(gridMount, compareMount);
                },
              }),
              Button({
                label: `${STRINGS.runners.compareTitle} (${selectedCompare.size})`,
                variant: 'primary',
                size: 'sm',
                onClick: openCompareModal,
              })
            )
          )
        );
      }
    };

    const renderPage = () => {
      if (destroyed) return;
      root.innerHTML = '';

      const gridMount = h('div', null);
      const compareMount = h('div', null);

      root.appendChild(
        h(
          'div',
          { className: 'page-head' },
          h(
            'div',
            null,
            h('div', { className: 'app-label' }, `■ ${STRINGS.runners.label}`),
            h('h1', { className: 'app-title', style: { marginTop: '6px' } }, STRINGS.runners.title),
            h('p', { className: 'page-head__sub' }, STRINGS.runners.sub)
          ),
          h(
            'div',
            { className: 'net-strip' },
            h('span', { className: 'net-strip__item', style: { color: 'var(--teal)' } }, `REGISTERED ${allRunners.length}`)
          )
        )
      );

      const searchInput = h('input', {
        type: 'search',
        className: 'field__input',
        style: { width: '240px', height: '36px' },
        value: filterState.q,
        placeholder: 'Search handle or address…',
        'aria-label': 'Search runners',
        onInput: (e) => {
          filterState.q = e.target.value;
          clearTimeout(searchTimer);
          searchTimer = setTimeout(() => renderGridAndCompare(gridMount, compareMount), 150);
        },
      });

      const savedToggle = ToggleField({
        label: 'Saved runners only',
        checked: filterState.savedOnly,
        onChange: (checked) => {
          filterState.savedOnly = checked;
          renderGridAndCompare(gridMount, compareMount);
        },
      });

      const sortSelect = h(
        'select',
        {
          className: 'field__select',
          style: { width: '170px', height: '36px' },
          'aria-label': 'Sort runners',
          onChange: (e) => {
            filterState.sort = e.target.value;
            renderGridAndCompare(gridMount, compareMount);
          },
        },
        [
          { value: 'passRate', label: 'Pass rate' },
          { value: 'runs', label: 'Runs' },
          { value: 'earned', label: 'Earned' },
          { value: 'newest', label: 'Newest' },
        ].map((s) => h('option', { value: s.value, selected: s.value === filterState.sort }, s.label))
      );

      root.appendChild(
        h(
          'div',
          { className: 'toolbar' },
          h('div', { className: 'toolbar__left' }, searchInput),
          h('div', { className: 'toolbar__right' }, savedToggle.el, sortSelect)
        )
      );

      root.appendChild(gridMount);
      root.appendChild(compareMount);
      renderGridAndCompare(gridMount, compareMount);
    };

    const loadAll = async () => {
      root.innerHTML = '';
      if (!isEscrowConfigured()) {
        root.appendChild(renderEscrowSetupCard());
        return;
      }

      if (!allRunners.length) {
        root.appendChild(Skeleton({ lines: 4, cardHeight: 140 }));
      }
      try {
        allRunners = await api.listRunners();
        if (!destroyed) renderPage();
      } catch (err) {
        if (!destroyed) toast(err?.message || STRINGS.common.errorCardTitle, { variant: 'bad' });
      }
    };

    unsubs.push(on('db:changed', loadAll));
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
