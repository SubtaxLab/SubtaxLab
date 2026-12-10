import {
  cancel as txCancelCapsule,
  isEscrowConfigured,
  refundExpired as txRefundExpired,
  watchChainBlocks,
  watchEscrowEvents,
} from '../../shared/chain/escrow.js';
import { STRINGS } from '../content/strings.js';
import * as api from '../data/api.js';
import { on } from '../data/events.js';
import { mulberry32, seedFromString } from '../data/rng.js';
import { navigate } from '../router.js';
import { renderWalletGate } from '../shell/walletMenu.js';
import { store } from '../state.js';
import { Badge } from '../ui/badge.js';
import { Button } from '../ui/button.js';
import { CopyButton, copyText } from '../ui/copy.js';
import { h } from '../ui/dom.js';
import { EmptyState } from '../ui/empty.js';
import { renderEscrowSetupCard } from '../ui/escrowGate.js';
import { dateTime, downloadFile, eth, relTime, shortAddr, shortId } from '../ui/format.js';
import { confirmModal } from '../ui/modal.js';
import { Skeleton } from '../ui/skeleton.js';
import { Tabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { openTxFlow } from '../ui/txFlow.js';

const ACTIVE_SET = new Set(['sealed', 'matched']);
const GRACE_SEC = 3 * 24 * 3600;

function parseWei(v) {
  try {
    return typeof v === 'bigint' ? v : BigInt(v || 0);
  } catch {
    return 0n;
  }
}

function renderStageDots(capsule) {
  const idxMap = { draft: 0, sealed: 1, matched: 2, passed: 4, failed: 4, refunded: 4 };
  const activeStep = idxMap[capsule.status] ?? 0;
  return h(
    'div',
    { className: 'stage-dots', title: capsule.status },
    [0, 1, 2, 3].map((idx) => {
      let cls = 'stage-dot';
      if (capsule.status === 'failed' && idx === 3) cls += ' is-failed';
      else if (idx < activeStep) cls += ' is-done';
      else if (idx === activeStep) cls += ' is-active';
      return h('span', { className: cls });
    })
  );
}

function buildCapsuleArtSvg(capsuleId) {
  const rng = mulberry32(seedFromString(capsuleId));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 320 110');
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '110');
  svg.setAttribute('aria-hidden', 'true');

  let markup = '';
  for (let i = 0; i < 6; i++) {
    const cx = 30 + i * 52 + (rng() - 0.5) * 14;
    const cy = 55 + (rng() - 0.5) * 28;
    const r = 18 + rng() * 24;
    const pts = [];
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
    }
    const stroke = i % 2 === 0 ? '#17C3A2' : '#2F3FA8';
    const op = (0.28 + rng() * 0.45).toFixed(2);
    markup += `<polygon points="${pts.join(' ')}" fill="none" stroke="${stroke}" stroke-opacity="${op}" stroke-width="1.3"/>`;
  }
  svg.innerHTML = markup;
  return svg;
}

function csvCell(val) {
  const s = String(val ?? '');
  return `"${s.replaceAll('"', '""')}"`;
}

function downloadFilteredCsv(rows) {
  const headers = ['ID', 'Title', 'Kind', 'Status', 'Bounty', 'Fee', 'Runner', 'Updated'];
  const lines = [headers.map(csvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [r.id, r.title, r.kind, r.status, eth(r.bountyWei ?? 0n), eth(r.feeWei ?? 0n), r.runnerId || '', r.updatedAt]
        .map(csvCell)
        .join(',')
    );
  }
  downloadFile(
    `subtexlab-capsules-${new Date().toISOString().slice(0, 10)}.csv`,
    lines.join('\n'),
    'text/csv;charset=utf-8'
  );
}

export default {
  title: STRINGS.pages.capsules.title,

  render(_params, query = {}) {
    const root = h('div', null);
    let destroyed = false;
    let searchTimer = 0;
    let openMenuEl = null;
    const unsubs = [];

    const filterState = {
      tab: query.tab || 'all',
      q: query.q || '',
      kinds: new Set(query.kind ? query.kind.split(',').filter(Boolean) : []),
      sort: query.sort || 'newest',
      view: query.view === 'grid' ? 'grid' : 'table',
      page: Math.max(1, Number(query.page) || 1),
    };

    let allCapsules = [];
    let runnersByAddr = new Map();

    const closeRowMenu = () => {
      if (openMenuEl) {
        openMenuEl.hidden = true;
        openMenuEl = null;
      }
    };
    const docClickHandler = () => closeRowMenu();
    const docKeyHandler = (e) => {
      if (e.key === 'Escape') closeRowMenu();
    };
    document.addEventListener('click', docClickHandler);
    document.addEventListener('keydown', docKeyHandler);

    const syncUrl = () => {
      const sp = new URLSearchParams();
      if (filterState.tab !== 'all') sp.set('tab', filterState.tab);
      if (filterState.q.trim()) sp.set('q', filterState.q.trim());
      if (filterState.kinds.size) sp.set('kind', Array.from(filterState.kinds).join(','));
      if (filterState.sort !== 'newest') sp.set('sort', filterState.sort);
      if (filterState.view !== 'table') sp.set('view', filterState.view);
      if (filterState.page > 1) sp.set('page', String(filterState.page));
      const qs = sp.toString();
      const nextHash = qs ? `#/capsules?${qs}` : '#/capsules';
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, '', nextHash);
      }
    };

    const filterByTab = (items, tabId) => {
      if (tabId === 'all') return items;
      if (tabId === 'active') return items.filter((c) => ACTIVE_SET.has(c.status));
      if (tabId === 'action') {
        const nowSec = Math.floor(Date.now() / 1000);
        return items.filter(
          (c) =>
            c.status === 'draft' ||
            (c.status === 'sealed' && (c.applicants?.length || 0) > 0) ||
            (ACTIVE_SET.has(c.status) && c.deadline && nowSec > Number(c.deadline) + GRACE_SEC)
        );
      }
      if (tabId === 'passed') return items.filter((c) => c.status === 'passed');
      if (tabId === 'failed') return items.filter((c) => c.status === 'failed' || c.status === 'refunded');
      if (tabId === 'drafts') return items.filter((c) => c.status === 'draft');
      return items;
    };

    const getFilteredAndSorted = () => {
      let list = filterByTab(allCapsules, filterState.tab);
      if (filterState.kinds.size > 0) {
        list = list.filter((c) => filterState.kinds.has(c.kind));
      }
      if (filterState.q.trim()) {
        const needle = filterState.q.trim().toLowerCase();
        list = list.filter(
          (c) =>
            String(c.title || '').toLowerCase().includes(needle) ||
            String(c.id || '').toLowerCase().includes(needle)
        );
      }
      list = [...list];
      if (filterState.sort === 'oldest') {
        list.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
      } else if (filterState.sort === 'bounty-desc') {
        list.sort((a, b) => {
          const d = parseWei(b.bountyWei) - parseWei(a.bountyWei);
          return d > 0n ? 1 : d < 0n ? -1 : 0;
        });
      } else if (filterState.sort === 'bounty-asc') {
        list.sort((a, b) => {
          const d = parseWei(a.bountyWei) - parseWei(b.bountyWei);
          return d > 0n ? 1 : d < 0n ? -1 : 0;
        });
      } else if (filterState.sort === 'status') {
        list.sort((a, b) => a.status.localeCompare(b.status));
      } else {
        list.sort((a, b) => Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt));
      }
      return list;
    };

    const handleCancel = async (c) => {
      if (c.status === 'draft') {
        const ok = await confirmModal({
          title: 'Delete local draft',
          body: `Remove draft ${c.id} (${c.title}) from this browser?`,
          confirmLabel: 'Delete draft',
          danger: true,
        });
        if (!ok) return;
        try {
          await api.deleteDraft(c.id);
          toast('Draft deleted', { variant: 'info' });
        } catch (err) {
          toast(err?.message || 'Could not delete draft', { variant: 'bad' });
        }
        return;
      }

      const refundTotal = parseWei(c.bountyWei) + parseWei(c.feeWei);
      openTxFlow({
        title: 'Cancel & refund capsule',
        summaryRows: [
          ['Capsule', shortId(c.id)],
          ['Refund amount', eth(refundTotal)],
        ],
        functionName: 'cancel',
        args: [c.id],
        writeFn: (onHash) => txCancelCapsule({ id: c.id, onHash }),
        onSuccess: () => {
          toast(`Refunded ${eth(refundTotal)}`, { variant: 'ok' });
          loadData();
        },
      });
    };

    const handleClaimRefund = (c) => {
      const refundTotal = parseWei(c.bountyWei) + parseWei(c.feeWei);
      openTxFlow({
        title: 'Claim expired refund',
        summaryRows: [
          ['Capsule', shortId(c.id)],
          ['Refund amount', eth(refundTotal)],
        ],
        functionName: 'refundExpired',
        args: [c.id],
        writeFn: (onHash) => txRefundExpired({ id: c.id, onHash }),
        onSuccess: () => {
          toast(`Refunded ${eth(refundTotal)}`, { variant: 'ok' });
          loadData();
        },
      });
    };

    const renderListOnly = (bodyMount) => {
      if (!bodyMount) return;
      bodyMount.innerHTML = '';
      syncUrl();

      if (allCapsules.length === 0) {
        bodyMount.appendChild(
          EmptyState({
            title: STRINGS.capsules.emptyTitle,
            body: STRINGS.capsules.emptyBody,
            actionLabel: STRINGS.capsules.emptyBtn,
            onAction: () => navigate('#/seal'),
          })
        );
        return;
      }

      const filtered = getFilteredAndSorted();
      if (filtered.length === 0) {
        bodyMount.appendChild(
          EmptyState({
            title: STRINGS.capsules.noMatchTitle,
            body: STRINGS.capsules.noMatchBody,
            actionLabel: STRINGS.capsules.clearFilters,
            onAction: () => {
              filterState.tab = 'all';
              filterState.q = '';
              filterState.kinds.clear();
              filterState.page = 1;
              renderPage();
            },
          })
        );
        return;
      }

      const pageSize = 10;
      const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
      if (filterState.page > totalPages) filterState.page = totalPages;
      const startIdx = (filterState.page - 1) * pageSize;
      const pageItems = filtered.slice(startIdx, startIdx + pageSize);
      const nowSec = Math.floor(Date.now() / 1000);

      if (filterState.view === 'grid') {
        bodyMount.appendChild(
          h(
            'div',
            { className: 'cap-grid' },
            pageItems.map((c) => {
              const runner = c.runnerId ? runnersByAddr.get(String(c.runnerId).toLowerCase()) : null;
              return h(
                'button',
                {
                  type: 'button',
                  className: 'cap-grid-card',
                  onClick: () => navigate(`#/capsules/${c.id}`),
                },
                h('div', { className: 'cap-grid-card__art' }, buildCapsuleArtSvg(c.id)),
                h(
                  'div',
                  { className: 'cap-grid-card__body' },
                  h(
                    'div',
                    { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' } },
                    h('span', { className: 'app-label' }, shortId(c.id)),
                    Badge(c.status)
                  ),
                  h('div', { style: { fontWeight: '600', fontSize: '0.96rem' } }, c.title),
                  h(
                    'div',
                    { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '8px', borderTop: '1px solid var(--line)' } },
                    renderStageDots(c),
                    h('span', { style: { fontFamily: 'var(--f-mono)', fontSize: '0.8rem' } }, eth(c.bountyWei ?? 0n))
                  ),
                  h(
                    'div',
                    { className: 'cap-card__meta' },
                    h(
                      'span',
                      { className: 'app-label' },
                      runner?.handle || (c.runnerId ? shortAddr(c.runnerId) : 'Open')
                    ),
                    h('span', { className: 'app-label' }, relTime(c.updatedAt || c.createdAt))
                  )
                )
              );
            })
          )
        );
      } else {
        const tbody = h(
          'tbody',
          null,
          pageItems.map((c) => {
            const runner = c.runnerId ? runnersByAddr.get(String(c.runnerId).toLowerCase()) : null;
            const canCancel = c.status === 'draft' || c.status === 'sealed';
            const canClaimExpired =
              (c.status === 'sealed' || c.status === 'matched') &&
              c.deadline &&
              nowSec > Number(c.deadline) + GRACE_SEC;

            const menuPanel = h(
              'div',
              { className: 'row-menu-panel', hidden: true, onClick: (e) => e.stopPropagation() },
              h(
                'button',
                {
                  type: 'button',
                  className: 'row-menu-item',
                  onClick: () => {
                    closeRowMenu();
                    navigate(`#/capsules/${c.id}`);
                  },
                },
                'Open'
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'row-menu-item',
                  onClick: async () => {
                    closeRowMenu();
                    await copyText(c.id);
                    toast(`Copied ${c.id}`, { variant: 'ok' });
                  },
                },
                'Copy ID'
              ),
              canClaimExpired
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'row-menu-item',
                      onClick: () => {
                        closeRowMenu();
                        handleClaimRefund(c);
                      },
                    },
                    'Claim refund'
                  )
                : null,
              canCancel
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'row-menu-item row-menu-item--danger',
                      onClick: () => {
                        closeRowMenu();
                        handleCancel(c);
                      },
                    },
                    c.status === 'draft' ? 'Delete' : 'Cancel & refund'
                  )
                : null
            );

            return h(
              'tr',
              {
                className: 'is-clickable',
                tabIndex: 0,
                onClick: () => navigate(`#/capsules/${c.id}`),
                onKeyDown: (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate(`#/capsules/${c.id}`);
                  }
                },
              },
              h(
                'td',
                { dataset: { label: 'ID' } },
                h(
                  'div',
                  { className: 'id-cell' },
                  h('span', { style: { fontFamily: 'var(--f-mono)', fontSize: '0.8rem' } }, shortId(c.id)),
                  h('span', { className: 'id-cell__copy' }, CopyButton({ text: c.id }))
                )
              ),
              h(
                'td',
                { dataset: { label: 'Title' } },
                h('div', { style: { fontWeight: '500' } }, c.title),
                h('span', { className: 'cap-card__kind', style: { marginTop: '4px', display: 'inline-block' } }, c.kind || 'capsule')
              ),
              h('td', { dataset: { label: 'Status' } }, Badge(c.status)),
              h('td', { dataset: { label: 'Stage' } }, renderStageDots(c)),
              h(
                'td',
                { dataset: { label: 'Runner' } },
                runner
                  ? h('span', null, `${runner.handle} · ${shortAddr(c.runnerId)}`)
                  : c.runnerId
                    ? h('span', { style: { fontFamily: 'var(--f-mono)', fontSize: '0.78rem' } }, shortAddr(c.runnerId))
                    : c.applicants?.length
                      ? h('span', { className: 'app-label', style: { color: 'var(--signal)' } }, `${c.applicants.length} applied`)
                      : '—'
              ),
              h(
                'td',
                { dataset: { label: 'Bounty' }, style: { textAlign: 'right', fontFamily: 'var(--f-mono)' } },
                eth(c.bountyWei ?? 0n)
              ),
              h(
                'td',
                { dataset: { label: 'Updated' }, title: dateTime(c.updatedAt || c.createdAt) },
                h('span', { className: 'app-label' }, relTime(c.updatedAt || c.createdAt))
              ),
              h(
                'td',
                { dataset: { label: 'Actions' }, style: { textAlign: 'right' } },
                h(
                  'div',
                  { className: 'row-menu-wrap' },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'btn btn--ghost btn--sm',
                      'aria-label': `Actions for ${c.title}`,
                      onClick: (e) => {
                        e.stopPropagation();
                        const wasHidden = menuPanel.hidden;
                        closeRowMenu();
                        menuPanel.hidden = !wasHidden;
                        if (!menuPanel.hidden) openMenuEl = menuPanel;
                      },
                    },
                    '⋯'
                  ),
                  menuPanel
                )
              )
            );
          })
        );

        bodyMount.appendChild(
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
                  h('th', { scope: 'col' }, 'ID'),
                  h('th', { scope: 'col' }, 'Title'),
                  h('th', { scope: 'col' }, 'Status'),
                  h('th', { scope: 'col' }, 'Stage'),
                  h('th', { scope: 'col' }, 'Runner'),
                  h('th', { scope: 'col', style: { textAlign: 'right' } }, 'Bounty'),
                  h('th', { scope: 'col' }, 'Updated'),
                  h('th', { scope: 'col', style: { textAlign: 'right' } }, '')
                )
              ),
              tbody
            )
          )
        );
      }

      const endIdx = Math.min(filtered.length, startIdx + pageItems.length);
      bodyMount.appendChild(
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
                renderListOnly(bodyMount);
              },
            }),
            Button({
              label: 'Next',
              variant: 'secondary',
              size: 'sm',
              disabled: filterState.page >= totalPages,
              onClick: () => {
                filterState.page += 1;
                renderListOnly(bodyMount);
              },
            })
          )
        )
      );
    };

    const renderPage = () => {
      if (destroyed) return;
      root.innerHTML = '';

      const activeCount = allCapsules.filter((c) => ACTIVE_SET.has(c.status)).length;
      const bodyMount = h('div', null);

      const tabItems = STRINGS.capsules.tabs.map((t) => ({
        id: t.id,
        label: `${t.label} (${filterByTab(allCapsules, t.id).length})`,
      }));

      const searchInput = h('input', {
        type: 'search',
        className: 'field__input',
        style: { width: '240px', height: '36px' },
        value: filterState.q,
        placeholder: STRINGS.capsules.searchPlaceholder,
        'aria-label': STRINGS.capsules.searchPlaceholder,
        onInput: (e) => {
          filterState.q = e.target.value;
          filterState.page = 1;
          clearTimeout(searchTimer);
          searchTimer = setTimeout(() => renderListOnly(bodyMount), 200);
        },
      });

      const kinds = ['code', 'dataset', 'eval', 'redteam'];
      const kindWrap = h('div', { style: { display: 'flex', gap: '4px', flexWrap: 'wrap' } });
      const drawKindChips = () => {
        kindWrap.innerHTML = '';
        for (const k of kinds) {
          const active = filterState.kinds.has(k);
          kindWrap.appendChild(
            Button({
              label: k,
              size: 'sm',
              variant: active ? 'primary' : 'secondary',
              onClick: () => {
                if (filterState.kinds.has(k)) filterState.kinds.delete(k);
                else filterState.kinds.add(k);
                filterState.page = 1;
                drawKindChips();
                renderListOnly(bodyMount);
              },
            })
          );
        }
      };
      drawKindChips();

      const sortSelect = h(
        'select',
        {
          className: 'field__select',
          style: { width: '180px', height: '36px' },
          'aria-label': 'Sort capsules',
          onChange: (e) => {
            filterState.sort = e.target.value;
            filterState.page = 1;
            renderListOnly(bodyMount);
          },
        },
        STRINGS.capsules.sorts.map((s) =>
          h('option', { value: s.value, selected: s.value === filterState.sort }, s.label)
        )
      );

      const viewSeg = h('div', { className: 'seg-group' });
      const drawViewSeg = () => {
        viewSeg.innerHTML = '';
        for (const v of ['table', 'grid']) {
          viewSeg.appendChild(
            h(
              'button',
              {
                type: 'button',
                className: filterState.view === v ? 'seg-btn is-active' : 'seg-btn',
                onClick: () => {
                  filterState.view = v;
                  drawViewSeg();
                  renderListOnly(bodyMount);
                },
              },
              v
            )
          );
        }
      };
      drawViewSeg();

      root.appendChild(
        h(
          'div',
          { className: 'page-head' },
          h(
            'div',
            null,
            h('div', { className: 'app-label' }, `■ ${STRINGS.capsules.label}`),
            h('h1', { className: 'app-title', style: { marginTop: '6px' } }, STRINGS.capsules.title),
            h('p', { className: 'page-head__sub' }, `${allCapsules.length} total · ${activeCount} active`)
          ),
          h(
            'div',
            { className: 'page-actions' },
            Button({
              label: STRINGS.capsules.exportCsv,
              variant: 'secondary',
              iconName: 'download',
              onClick: () => downloadFilteredCsv(getFilteredAndSorted()),
            }),
            Button({
              label: STRINGS.capsules.sealBtn,
              variant: 'primary',
              iconName: 'plus-square',
              onClick: () => navigate('#/seal'),
            })
          )
        )
      );

      root.appendChild(
        h(
          'div',
          { className: 'detail-tabs-wrap' },
          Tabs({
            items: tabItems,
            activeId: filterState.tab,
            onChange: (id) => {
              filterState.tab = id;
              filterState.page = 1;
              renderListOnly(bodyMount);
            },
          })
        )
      );

      root.appendChild(
        h(
          'div',
          { className: 'toolbar' },
          h('div', { className: 'toolbar__left' }, searchInput, kindWrap),
          h('div', { className: 'toolbar__right' }, sortSelect, viewSeg)
        )
      );

      root.appendChild(bodyMount);
      renderListOnly(bodyMount);
    };

    const loadData = async () => {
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
            h('div', null, h('div', { className: 'app-label' }, `■ ${STRINGS.capsules.label}`), h('h1', { className: 'app-title', style: { marginTop: '6px' } }, STRINGS.capsules.title))
          )
        );
        root.appendChild(renderWalletGate());
        return;
      }

      if (!allCapsules.length) {
        root.appendChild(Skeleton({ lines: 5, cardHeight: 100 }));
      }
      try {
        const [capRes, runners] = await Promise.all([
          api.listCapsules({ owner: wallet.address }),
          api.listRunners(),
        ]);
        if (destroyed) return;
        allCapsules = capRes.items;
        runnersByAddr = new Map(runners.map((r) => [String(r.address).toLowerCase(), r]));
        renderPage();
      } catch (err) {
        if (!destroyed) toast(err?.message || STRINGS.common.errorCardTitle, { variant: 'bad' });
      }
    };

    unsubs.push(on('capsule:updated', loadData));
    unsubs.push(on('tx:confirmed', loadData));
    unsubs.push(on('db:changed', loadData));
    unsubs.push(watchEscrowEvents(loadData));
    unsubs.push(watchChainBlocks(loadData, 12000));
    unsubs.push(store.subscribe('wallet', loadData));

    loadData();

    this._cleanup = () => {
      destroyed = true;
      clearTimeout(searchTimer);
      document.removeEventListener('click', docClickHandler);
      document.removeEventListener('keydown', docKeyHandler);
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
