import { ESCROW_ADDRESS, EXPLORER, NETWORK } from '../../shared/chain/config.js';
import {
  isEscrowConfigured,
  isTreasuryMismatch,
  watchChainBlocks,
  watchEscrowEvents,
} from '../../shared/chain/escrow.js';
import { openConnect } from '../../shared/chain/wallet.js';
import { STRINGS } from '../content/strings.js';
import * as api from '../data/api.js';
import { isSecure } from '../data/crypto.js';
import { on } from '../data/events.js';
import { navigate } from '../router.js';
import { store } from '../state.js';
import { Badge } from '../ui/badge.js';
import { Button } from '../ui/button.js';
import { Card } from '../ui/card.js';
import { CopyButton } from '../ui/copy.js';
import { h } from '../ui/dom.js';
import { openDrawer } from '../ui/drawer.js';
import { renderEscrowSetupCard } from '../ui/escrowGate.js';
import { eth, relTime, shortAddr, shortId } from '../ui/format.js';
import { icon } from '../ui/icons.js';
import { Skeleton } from '../ui/skeleton.js';
import { toast } from '../ui/toast.js';

const BOARD_COLS = [
  { key: 'sealed', label: 'SEALED' },
  { key: 'matched', label: 'MATCHED' },
  { key: 'passed', label: 'PASSED' },
  { key: 'failed', label: 'FAILED' },
  { key: 'refunded', label: 'REFUNDED' },
];

const STAGE_PROGRESS = {
  sealed: 0.35,
  matched: 0.65,
  passed: 1,
  failed: 1,
  refunded: 1,
};

function isReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function buildSparkline(values) {
  const pts = values && values.length >= 2 ? values : [0, 0, 0, 0, 0, 0, 0];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(1, max - min);
  const w = 100;
  const hPx = 28;
  const pad = 4;

  const coords = pts.map((v, i) => {
    const x = (i / (pts.length - 1)) * (w - pad * 2) + pad;
    const y = hPx - pad - ((v - min) / span) * (hPx - pad * 2);
    return [x.toFixed(1), y.toFixed(1)];
  });

  const last = coords[coords.length - 1];
  const polyPoints = coords.map((c) => `${c[0]},${c[1]}`).join(' ');

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${hPx}`);
  svg.setAttribute('class', 'kpi-card__spark');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `
    <polyline fill="none" stroke="var(--teal)" stroke-width="1.5" points="${polyPoints}"/>
    <rect x="${(Number(last[0]) - 2.5).toFixed(1)}" y="${(Number(last[1]) - 2.5).toFixed(1)}" width="5" height="5" fill="var(--signal)"/>
  `;
  return svg;
}

function animateInteger(el, target, formatFn, shouldAnimate) {
  if (!shouldAnimate || isReducedMotion()) {
    el.textContent = formatFn(target);
    return;
  }
  const start = performance.now();
  const dur = 480;
  const tick = (now) => {
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = formatFn(Math.round(target * eased));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function activityIconName(type) {
  switch (type) {
    case 'capsule':
      return 'plus-square';
    case 'verdict':
      return 'shield-check';
    case 'settle':
    case 'refund':
    case 'wallet':
      return 'wallet';
    case 'run':
      return 'cpu';
    default:
      return 'clock';
  }
}

function isToday(iso) {
  const d = new Date(iso);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function parseWei(val) {
  try {
    return typeof val === 'bigint' ? val : BigInt(val || 0);
  } catch {
    return 0n;
  }
}

export default {
  render() {
    const root = h('div', null);
    const unsubs = [];
    let destroyed = false;
    let firstKpiLoad = true;

    let stateCache = {
      summary: null,
      capsules: [],
      runners: [],
      verdicts: [],
      activity: [],
      settings: null,
    };

    let headerMount = null;
    let checklistMount = null;
    let kpiMount = null;
    let netMount = null;
    let boardMount = null;
    let donutMount = null;
    let verdictsMount = null;
    let activityMount = null;

    const renderNetworkStrip = (target) => {
      if (!target) return;
      target.innerHTML = '';
      const proto = stateCache.summary?.protocol;
      const runnersCount = proto?.runnersCount ?? stateCache.runners?.length ?? 0;
      const verdictsCount = proto?.verdictsCount ?? stateCache.verdicts?.length ?? 0;
      const isPaused = Boolean(proto?.paused);
      const mismatch = isTreasuryMismatch();
      const cryptoReady = isSecure();

      target.appendChild(
        h(
          'div',
          { className: 'net-strip' },
          h(
            'div',
            { className: 'net-strip__item' },
            h('span', { className: 'net-strip__sq', 'aria-hidden': 'true' }),
            h('span', null, `RUNNERS ${runnersCount}`)
          ),
          h(
            'div',
            { className: 'net-strip__item' },
            h('span', { className: 'net-strip__sq', 'aria-hidden': 'true' }),
            h('span', null, `VERDICTS ${verdictsCount}`)
          ),
          h(
            'div',
            { className: 'net-strip__item' },
            h('span', { className: 'net-strip__sq', 'aria-hidden': 'true' }),
            h('span', null, 'ESCROW '),
            ESCROW_ADDRESS
              ? h(
                  'a',
                  {
                    href: `${EXPLORER}/address/${ESCROW_ADDRESS}`,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                    style: { color: 'var(--teal)', textDecoration: 'underline' },
                  },
                  shortAddr(ESCROW_ADDRESS)
                )
              : h('span', null, 'Not configured')
          ),
          isPaused
            ? Badge('failed', 'PAUSED')
            : mismatch
              ? Badge('failed', 'TREASURY MISMATCH')
              : h(
                  'div',
                  { className: 'net-strip__item' },
                  h('span', {
                    className: cryptoReady ? 'net-strip__sq net-strip__sq--live' : 'net-strip__sq',
                    'aria-hidden': 'true',
                  }),
                  h('span', null, `${NETWORK.name.toUpperCase()} · ${cryptoReady ? STRINGS.dashboard.netRuntime : STRINGS.topbar.cryptoUnavailableWarning}`)
                )
        )
      );
    };

    const renderHeader = () => {
      if (!headerMount) return;
      headerMount.innerHTML = '';
      const wallet = store.get('wallet');
      const displayName = stateCache.settings?.displayName?.trim();
      const who = wallet.ensName || displayName || shortAddr(wallet.address);
      const activeCount = stateCache.summary?.activeCount ?? 0;
      const verdictsCount = stateCache.summary?.protocol?.verdictsCount ?? stateCache.verdicts?.length ?? 0;

      headerMount.appendChild(
        h(
          'div',
          { className: 'page-head' },
          h(
            'div',
            null,
            h('div', { className: 'app-label' }, `■ ${STRINGS.dashboard.overviewLabel}`),
            h('h1', { className: 'app-title', style: { marginTop: '6px' } }, `${STRINGS.dashboard.greetingPrefix} ${who}.`),
            h('p', { className: 'page-head__sub' }, `${activeCount} capsules active · ${verdictsCount} verdicts on-chain`)
          ),
          h(
            'div',
            { className: 'page-actions' },
            Button({
              label: STRINGS.dashboard.sealBtn,
              variant: 'primary',
              iconName: 'plus-square',
              onClick: () => navigate('#/seal'),
            }),
            Button({
              label: STRINGS.dashboard.viewCapsulesBtn,
              variant: 'secondary',
              onClick: () => navigate('#/capsules'),
            })
          )
        )
      );
    };

    const renderChecklist = () => {
      if (!checklistMount) return;
      checklistMount.innerHTML = '';
      const settings = stateCache.settings || {};
      if (settings.onboardingDismissed) return;

      const walletConnected = Boolean(store.get('wallet')?.connected);
      const hasSavedRunner = (stateCache.runners || []).some((r) => r.savedByMe);
      const hasCapsule = (stateCache.capsules || []).length > 0;
      const hasVerified = Boolean(settings.hasVerified);

      const doneMap = {
        wallet: walletConnected,
        runner: hasSavedRunner,
        seal: hasCapsule,
        verify: hasVerified,
      };
      const doneCount = Object.values(doneMap).filter(Boolean).length;
      if (doneCount >= 4) return;

      const pct = Math.round((doneCount / 4) * 100);

      checklistMount.appendChild(
        h(
          'section',
          { className: 'checklist' },
          h(
            'div',
            { className: 'checklist__head' },
            h('span', { className: 'app-label' }, `${STRINGS.dashboard.checklistTitle} — ${doneCount}/4 done`),
            Button({
              label: STRINGS.dashboard.checklistDismiss,
              variant: 'ghost',
              size: 'sm',
              onClick: async () => {
                stateCache.settings = await api.updateSettings({ onboardingDismissed: true });
                renderChecklist();
              },
            })
          ),
          h('div', { className: 'checklist__bar' }, h('div', { className: 'checklist__fill', style: { width: `${pct}%` } })),
          h(
            'div',
            { className: 'checklist__steps' },
            STRINGS.dashboard.checklistSteps.map((st) => {
              const isDone = doneMap[st.id];
              const cls = isDone ? 'checklist__step is-done' : 'checklist__step';
              const inner = [
                h('span', { className: 'checklist__mark', 'aria-hidden': 'true' }, isDone ? '✓' : ''),
                h('span', null, st.label),
              ];
              return st.route
                ? h('a', { href: st.route, className: cls }, inner)
                : h('div', { className: cls }, inner);
            })
          )
        )
      );
    };

    const renderKpis = () => {
      if (!kpiMount) return;
      kpiMount.innerHTML = '';

      const wallet = store.get('wallet');
      const activeStrict = stateCache.summary?.activeCount ?? 0;
      const lockedWei = parseWei(stateCache.summary?.lockedTotalWei);
      const balanceWei = parseWei(wallet?.balanceWei ?? stateCache.summary?.balanceWei);

      const passed = stateCache.summary?.passedCount ?? 0;
      const failed = stateCache.summary?.failedCount ?? 0;
      const totalResolved = passed + failed;
      const passRatePct = totalResolved > 0 ? Math.round((passed / totalResolved) * 100) : 0;

      const cards = [
        {
          label: STRINGS.dashboard.kpiActive,
          animateInt: activeStrict,
          display: (v) => String(v),
          delta: `${stateCache.summary?.draftCount || 0} drafts in browser`,
          deltaOk: activeStrict > 0,
          spark: [0, 0, 0, 0, 0, 0, activeStrict],
        },
        {
          label: STRINGS.dashboard.kpiLocked,
          animateInt: null,
          staticText: eth(lockedWei),
          delta: `${activeStrict} escrowed capsules`,
          deltaOk: lockedWei > 0n,
          spark: [0, 0, 0, 0, 0, 0, lockedWei > 0n ? 1 : 0],
        },
        {
          label: STRINGS.dashboard.kpiPassRate,
          animateInt: passRatePct,
          display: (v) => `${v}%`,
          delta: totalResolved > 0 ? `${passed}/${totalResolved} passed` : 'No verdicts yet',
          deltaOk: totalResolved > 0,
          spark: [0, 0, 0, 0, 0, 0, passRatePct],
        },
        {
          label: STRINGS.dashboard.kpiBalance,
          animateInt: null,
          staticText: eth(balanceWei),
          delta: NETWORK.name,
          action: h('a', { href: '#/wallet', className: 'app-label', style: { color: 'var(--signal)' } }, STRINGS.dashboard.walletLink),
          spark: [0, 0, 0, 0, 0, 0, balanceWei > 0n ? 1 : 0],
        },
      ];

      const shouldAnimate = firstKpiLoad;
      firstKpiLoad = false;

      for (const c of cards) {
        const initialText =
          c.animateInt !== null ? c.display(shouldAnimate ? 0 : c.animateInt) : c.staticText;
        const valEl = h('div', { className: 'kpi-card__val' }, initialText);
        kpiMount.appendChild(
          h(
            'article',
            { className: 'kpi-card span-3' },
            h(
              'div',
              { className: 'kpi-card__top' },
              h('span', { className: 'app-label' }, c.label),
              c.action || null
            ),
            valEl,
            h(
              'div',
              { className: 'kpi-card__foot' },
              h('span', { className: c.deltaOk ? 'kpi-card__delta is-ok' : 'kpi-card__delta' }, c.delta || ''),
              buildSparkline(c.spark)
            )
          )
        );
        if (c.animateInt !== null) {
          animateInteger(valEl, c.animateInt, c.display, shouldAnimate);
        }
      }
    };

    const renderPipelineBoard = () => {
      if (!boardMount) return;

      const runnersByAddr = new Map(
        (stateCache.runners || []).map((r) => [String(r.address).toLowerCase(), r])
      );
      const capsules = (stateCache.capsules || []).filter((c) => c.status !== 'draft');

      const buckets = {
        sealed: [],
        matched: [],
        passed: [],
        failed: [],
        refunded: [],
      };

      for (const c of capsules) {
        if (buckets[c.status]) buckets[c.status].push(c);
      }

      const makeCard = (c) => {
        const runner = c.runnerId ? runnersByAddr.get(String(c.runnerId).toLowerCase()) : null;
        const pct = Math.round((STAGE_PROGRESS[c.status] ?? 0.5) * 100);

        return h(
          'button',
          {
            type: 'button',
            className: 'cap-card',
            dataset: { capsuleCard: c.id },
            onClick: () => navigate(`#/capsules/${c.id}`),
          },
          h(
            'div',
            { className: 'cap-card__top' },
            h('span', { className: 'cap-card__id' }, shortId(c.id)),
            h('span', { className: 'cap-card__kind' }, c.kind || 'capsule')
          ),
          h('div', { className: 'cap-card__title' }, c.title),
          h(
            'div',
            { className: 'cap-card__meta' },
            h(
              'span',
              { className: 'cap-card__runner-name' },
              runner?.handle || (c.runnerId ? shortAddr(c.runnerId) : 'Open')
            ),
            h('span', null, eth(c.bountyWei ?? 0n))
          ),
          h(
            'div',
            { className: 'cap-card__bar', 'aria-hidden': 'true' },
            h('div', { className: 'cap-card__bar-fill', style: { width: `${pct}%` } })
          )
        );
      };

      const desktopBoard = h(
        'div',
        { className: 'board-wrap' },
        BOARD_COLS.map((col) => {
          const items = buckets[col.key] || [];
          return h(
            'div',
            { className: 'board-col' },
            h(
              'div',
              { className: 'board-col__head' },
              h('span', { className: 'app-label' }, col.label),
              h('span', { className: 'app-label' }, String(items.length))
            ),
            h(
              'div',
              { className: 'board-col__list' },
              items.length
                ? items.map(makeCard)
                : h('div', { className: 'board-empty' }, STRINGS.dashboard.boardEmpty)
            )
          );
        })
      );

      const mobileList = h(
        'div',
        { className: 'board-mobile-details' },
        BOARD_COLS.map((col) => {
          const items = buckets[col.key] || [];
          return h(
            'details',
            { className: 'board-mobile-group', open: items.length > 0 ? true : null },
            h(
              'summary',
              { className: 'board-mobile-summary' },
              h('span', { className: 'app-label' }, col.label),
              h('span', { className: 'app-label' }, String(items.length))
            ),
            h(
              'div',
              { className: 'board-mobile-body' },
              items.length
                ? items.map(makeCard)
                : h('div', { className: 'board-empty' }, STRINGS.dashboard.boardEmpty)
            )
          );
        })
      );

      boardMount.innerHTML = '';
      boardMount.appendChild(
        Card({
          title: STRINGS.dashboard.boardTitle,
          action: h('a', { href: '#/capsules', className: 'app-label' }, 'All capsules →'),
          children: [desktopBoard, mobileList],
        })
      );
    };

    const renderDonut = () => {
      if (!donutMount) return;
      donutMount.innerHTML = '';

      const wallet = store.get('wallet');
      const availWei = parseWei(wallet?.balanceWei ?? stateCache.summary?.balanceWei);
      const lockedWei = parseWei(stateCache.summary?.lockedTotalWei);
      const spentWei = parseWei(stateCache.summary?.spent30dWei);
      const totalWei = availWei + lockedWei + spentWei;

      const r = 60;
      const circ = 2 * Math.PI * r;

      const segs = [
        { label: STRINGS.dashboard.donutAvail, value: availWei, color: 'var(--silver)' },
        { label: STRINGS.dashboard.donutLocked, value: lockedWei, color: 'var(--teal)' },
        { label: 'Paid / settled', value: spentWei, color: 'var(--blue)' },
      ];

      let accum = 0;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 160 160');
      svg.setAttribute('class', 'donut-svg');
      svg.setAttribute('role', 'img');

      const titleNode = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      titleNode.textContent = `${STRINGS.dashboard.donutTitle}: ${eth(totalWei)}`;
      svg.appendChild(titleNode);

      const bgCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      bgCircle.setAttribute('cx', '80');
      bgCircle.setAttribute('cy', '80');
      bgCircle.setAttribute('r', String(r));
      bgCircle.setAttribute('fill', 'none');
      bgCircle.setAttribute('stroke', 'var(--panel-2)');
      bgCircle.setAttribute('stroke-width', '18');
      svg.appendChild(bgCircle);

      const circleEls = [];
      for (const s of segs) {
        let len = 0;
        if (totalWei > 0n && s.value > 0n) {
          const bps = Number((s.value * 10000n) / totalWei);
          len = (bps / 10000) * circ;
        }
        const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        c.setAttribute('cx', '80');
        c.setAttribute('cy', '80');
        c.setAttribute('r', String(r));
        c.setAttribute('fill', 'none');
        c.setAttribute('stroke', s.color);
        c.setAttribute('stroke-width', '18');
        c.setAttribute('class', 'donut-seg');
        c.setAttribute('stroke-dasharray', `0 ${circ.toFixed(2)}`);
        c.setAttribute('stroke-dashoffset', (-accum).toFixed(2));
        svg.appendChild(c);
        circleEls.push({ el: c, len });
        accum += len;
      }

      requestAnimationFrame(() => {
        for (const item of circleEls) {
          item.el.setAttribute('stroke-dasharray', `${item.len.toFixed(2)} ${circ.toFixed(2)}`);
        }
      });

      const srTable = h(
        'table',
        { className: 'sr-only' },
        h('caption', null, STRINGS.dashboard.donutTitle),
        segs.map((s) =>
          h('tr', null, h('th', { scope: 'row' }, s.label), h('td', null, eth(s.value)))
        )
      );

      donutMount.appendChild(
        Card({
          title: STRINGS.dashboard.donutTitle,
          children: [
            h(
              'div',
              { className: 'donut-wrap' },
              h(
                'div',
                { className: 'donut-svg-box' },
                svg,
                h(
                  'div',
                  { className: 'donut-center' },
                  h('span', { className: 'app-label' }, STRINGS.dashboard.donutTotal),
                  h('span', { className: 'donut-center__val' }, eth(totalWei))
                )
              ),
              h(
                'div',
                { className: 'donut-legend' },
                segs.map((s) =>
                  h(
                    'div',
                    { className: 'donut-legend__row' },
                    h(
                      'span',
                      { className: 'donut-legend__left' },
                      h('span', { className: 'donut-swatch', style: { backgroundColor: s.color } }),
                      h('span', null, s.label)
                    ),
                    h('span', { style: { fontFamily: 'var(--f-mono)', fontSize: '0.8rem' } }, eth(s.value))
                  )
                )
              ),
              srTable
            ),
          ],
        })
      );
    };

    const renderVerdicts = () => {
      if (!verdictsMount) return;
      verdictsMount.innerHTML = '';

      const capsById = new Map((stateCache.capsules || []).map((c) => [String(c.id).toLowerCase(), c]));
      const items = (stateCache.verdicts || []).slice(0, 5);

      const list = items.length
        ? h(
            'div',
            { className: 'verdict-list' },
            items.map((v) => {
              const cap = capsById.get(String(v.capsuleId).toLowerCase());
              return h(
                'div',
                { className: 'verdict-row' },
                Badge(v.result === 'pass' ? 'passed' : 'failed', v.result.toUpperCase()),
                h(
                  'div',
                  { style: { minWidth: 0 } },
                  h('div', { className: 'verdict-row__title' }, cap?.title || shortId(v.capsuleId)),
                  h(
                    'div',
                    { className: 'verdict-row__meta' },
                    `${v.signedAt ? relTime(v.signedAt) : `Block #${v.blockNumber}`} · ${shortId(v.txHash)}`
                  )
                ),
                h(
                  'a',
                  {
                    href: `#/verify?tx=${encodeURIComponent(v.txHash)}`,
                    className: 'btn btn--secondary btn--sm',
                  },
                  STRINGS.dashboard.verifyLink
                )
              );
            })
          )
        : h('p', { className: 'field__helper' }, STRINGS.dashboard.verdictsEmpty);

      verdictsMount.appendChild(
        Card({
          title: STRINGS.dashboard.verdictsTitle,
          action: h('a', { href: '#/verdicts', className: 'app-label' }, 'Explorer →'),
          children: list,
        })
      );
    };

    const openActivityDrawer = async () => {
      const wallet = store.get('wallet');
      const allItems = await api.listActivity({ limit: 100, address: wallet?.address });
      const listWrap = h('div', null);

      if (!allItems.length) {
        listWrap.appendChild(h('p', { className: 'field__helper' }, STRINGS.topbar.notificationsEmpty));
      } else {
        for (const a of allItems) {
          listWrap.appendChild(
            h(
              'div',
              { className: 'activity-row' },
              icon(activityIconName(a.type), 15, 'activity-row__icon'),
              h('div', { className: 'activity-row__text' }, a.text),
              a.txHash
                ? h(
                    'a',
                    {
                      href: `${EXPLORER}/tx/${a.txHash}`,
                      target: '_blank',
                      rel: 'noopener noreferrer',
                      className: 'activity-row__time',
                      style: { color: 'var(--teal)', textDecoration: 'underline' },
                    },
                    relTime(a.at)
                  )
                : h('span', { className: 'activity-row__time' }, relTime(a.at))
            )
          );
        }
      }

      openDrawer({
        title: STRINGS.dashboard.activityDrawerTitle,
        content: listWrap,
      });
    };

    const renderActivity = () => {
      if (!activityMount) return;
      activityMount.innerHTML = '';

      const items = (stateCache.activity || []).slice(0, 12);
      const todayItems = items.filter((a) => isToday(a.at));
      const earlierItems = items.filter((a) => !isToday(a.at));

      const renderGroup = (label, list) => {
        if (!list.length) return null;
        return h(
          'div',
          null,
          h('div', { className: 'activity-group-label' }, label),
          list.map((a) =>
            h(
              'div',
              { className: 'activity-row' },
              icon(activityIconName(a.type), 15, 'activity-row__icon'),
              h('div', { className: 'activity-row__text' }, a.text),
              a.txHash
                ? h(
                    'a',
                    {
                      href: `${EXPLORER}/tx/${a.txHash}`,
                      target: '_blank',
                      rel: 'noopener noreferrer',
                      className: 'activity-row__time',
                      style: { color: 'var(--teal)', textDecoration: 'underline' },
                    },
                    relTime(a.at)
                  )
                : h('span', { className: 'activity-row__time' }, relTime(a.at))
            )
          )
        );
      };

      activityMount.appendChild(
        Card({
          title: STRINGS.dashboard.activityTitle,
          action: Button({
            label: STRINGS.dashboard.activityViewAll,
            variant: 'ghost',
            size: 'sm',
            onClick: openActivityDrawer,
          }),
          children: items.length
            ? [
                renderGroup(STRINGS.dashboard.activityToday, todayItems),
                renderGroup(STRINGS.dashboard.activityEarlier, earlierItems),
              ]
            : h('p', { className: 'field__helper' }, STRINGS.topbar.notificationsEmpty),
        })
      );
    };

    const renderQuickActions = () =>
      h(
        'div',
        { className: 'quick-grid span-12' },
        STRINGS.dashboard.quickActions.map((qa) =>
          h(
            'a',
            { href: qa.href, className: 'quick-tile' },
            h(
              'div',
              { className: 'quick-tile__top' },
              icon(qa.icon, 18),
              icon('arrow-up-right', 16, 'quick-tile__arrow')
            ),
            h(
              'div',
              null,
              h('div', { className: 'quick-tile__title' }, qa.title),
              h('p', { className: 'quick-tile__desc' }, qa.desc)
            )
          )
        )
      );

    const loadAllAndRender = async () => {
      const wallet = store.get('wallet');
      root.innerHTML = '';

      if (!isEscrowConfigured()) {
        root.appendChild(renderEscrowSetupCard());
        return;
      }

      if (!wallet?.connected || !wallet.address) {
        const publicNetMount = h('div', null);
        root.appendChild(
          h(
            'section',
            { className: 'dash-hero' },
            h(
              'h1',
              { className: 'dash-hero__title' },
              STRINGS.dashboard.heroTitleA,
              h('br'),
              h('span', { className: 'fx-serif fx-grad' }, STRINGS.dashboard.heroTitleB)
            ),
            h('p', { className: 'dash-hero__sub' }, STRINGS.dashboard.heroBody),
            h(
              'div',
              { className: 'dash-hero__actions' },
              Button({
                label: STRINGS.dashboard.heroConnect,
                variant: 'primary',
                size: 'lg',
                onClick: () => openConnect(),
              }),
              h(
                'a',
                { href: '#/runners', className: 'btn btn--secondary btn--lg' },
                STRINGS.dashboard.heroRunners
              )
            )
          )
        );
        root.appendChild(publicNetMount);
        try {
          stateCache.summary = await api.getSummary(null);
          if (!destroyed) renderNetworkStrip(publicNetMount);
        } catch {
          renderNetworkStrip(publicNetMount);
        }
        return;
      }

      root.appendChild(Skeleton({ lines: 4, cardHeight: 160 }));

      try {
        const [summary, runners, activity, settings] = await Promise.all([
          api.getSummary(wallet.address),
          api.listRunners(),
          api.listActivity({ limit: 12, address: wallet.address }),
          api.getSettings(),
        ]);

        if (destroyed) return;
        stateCache = {
          summary,
          capsules: summary.capsules || [],
          runners,
          verdicts: summary.recentVerdicts || [],
          activity,
          settings,
        };

        root.innerHTML = '';
        headerMount = h('div', { className: 'span-12' });
        checklistMount = h('div', { className: 'span-12' });
        kpiMount = h('div', { className: 'dash-grid span-12' });
        netMount = h('div', { className: 'span-12' });
        boardMount = h('div', { className: 'span-8' });
        donutMount = h('div', { className: 'span-4' });
        verdictsMount = h('div', { className: 'span-6' });
        activityMount = h('div', { className: 'span-6' });

        root.appendChild(
          h(
            'div',
            { className: 'dash-grid' },
            headerMount,
            checklistMount,
            kpiMount,
            netMount,
            boardMount,
            donutMount,
            verdictsMount,
            activityMount,
            renderQuickActions()
          )
        );

        renderHeader();
        renderChecklist();
        renderKpis();
        renderNetworkStrip(netMount);
        renderPipelineBoard();
        renderDonut();
        renderVerdicts();
        renderActivity();
      } catch (err) {
        if (!destroyed) {
          toast(err?.message || STRINGS.common.errorCardTitle, { variant: 'bad' });
        }
      }
    };

    unsubs.push(on('capsule:updated', loadAllAndRender));
    unsubs.push(on('tx:confirmed', loadAllAndRender));
    unsubs.push(on('chain:treasury-checked', () => {
      if (netMount && !destroyed) renderNetworkStrip(netMount);
    }));
    unsubs.push(on('settings:updated', async (settings) => {
      if (destroyed) return;
      stateCache.settings = settings;
      renderHeader();
      renderChecklist();
    }));
    unsubs.push(watchEscrowEvents(() => {
      if (!destroyed) loadAllAndRender();
    }));
    unsubs.push(watchChainBlocks(() => {
      if (!destroyed) loadAllAndRender();
    }, 12000));
    unsubs.push(store.subscribe('wallet', () => {
      if (!destroyed) {
        firstKpiLoad = true;
        loadAllAndRender();
      }
    }));

    loadAllAndRender();

    this._cleanup = () => {
      destroyed = true;
      for (const fn of unsubs) {
        try {
          fn();
        } catch {
          // Ignore
        }
      }
      unsubs.length = 0;
    };

    return root;
  },

  destroy() {
    this._cleanup?.();
    this._cleanup = null;
  },
};
