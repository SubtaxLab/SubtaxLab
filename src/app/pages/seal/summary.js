import { STRINGS } from '../../content/strings.js';
import { Card } from '../../ui/card.js';
import { h } from '../../ui/dom.js';
import { bytes, eth, ethToWei, shortAddr } from '../../ui/format.js';

export function parseBountyWei(bountyEthStr) {
  const s = String(bountyEthStr ?? '').trim();
  if (!s) return 0n;
  const val = ethToWei(s);
  return val && val > 0n ? val : 0n;
}

export function computeFeeWei(bountyWei, feeBps = 250) {
  const b = typeof bountyWei === 'bigint' ? bountyWei : 0n;
  if (b <= 0n) return 0n;
  return (b * BigInt(feeBps || 0)) / 10000n;
}

export function buildRuleSummary(rule) {
  const p = rule.params || {};
  if (rule.type === 'tests-fail') {
    return `Any test in ${p.path || '/tests/invariants'} fails`;
  }
  if (rule.type === 'output-match') {
    return 'Program output equals the expected value';
  }
  if (rule.type === 'score-above') {
    const metric = p.metric || 'Metric';
    const thr = p.threshold !== null && p.threshold !== '' ? p.threshold : '0';
    return `${metric} score above ${thr}`;
  }
  if (rule.type === 'exploit-succeeds') {
    return `Exploit reaches: ${p.condition || 'target condition'}`;
  }
  return rule.summary || '';
}

export function renderSummaryCard({
  state,
  walletBalanceWei,
  feeBps = 250,
  quotedFeeWei = null,
  runners = [],
  mobileOpen,
  onToggleMobile,
}) {
  const totalBytes = state.files.reduce((acc, f) => acc + (Number(f.size) || 0), 0);
  const bountyWei = parseBountyWei(state.bountyEth);
  const feeWei = quotedFeeWei !== null ? quotedFeeWei : computeFeeWei(bountyWei, feeBps);
  const totalLockWei = bountyWei + feeWei;
  const availWei = typeof walletBalanceWei === 'bigint' ? walletBalanceWei : 0n;
  const balAfterWei = availWei - totalLockWei;

  const runnerObj =
    state.runnerMode === 'choose' && state.runnerId
      ? runners.find((r) => String(r.address).toLowerCase() === String(state.runnerId).toLowerCase())
      : null;
  const runnerLabel =
    state.runnerMode === 'choose'
      ? runnerObj
        ? `${runnerObj.handle} (${shortAddr(runnerObj.address)})`
        : state.runnerId
          ? shortAddr(state.runnerId)
          : 'Select runner'
      : 'Open: let runners apply';

  const feePct = (Number(feeBps || 0) / 100).toFixed(2).replace(/\.?0+$/, '');

  const rows = [
    ['Title', state.title.trim() || '—'],
    ['Kind', state.kind || '—'],
    ['Files', `${state.files.length} (${bytes(totalBytes)})`],
    ['Rule', buildRuleSummary(state.rule)],
    ['Runner', runnerLabel],
    ['Bounty', eth(bountyWei)],
    [`Protocol fee (${feePct}%)`, eth(feeWei)],
    ['Total to lock', eth(totalLockWei)],
    ['Balance after', balAfterWei >= 0n ? eth(balAfterWei) : `-${eth(-balAfterWei)}`],
  ];

  const cardEl = Card({
    title: STRINGS.seal.summaryTitle,
    className: mobileOpen ? 'seal-summary is-mobile-open' : 'seal-summary',
    children: h(
      'div',
      { className: 'summary-rows' },
      rows.map(([k, v], idx) =>
        h(
          'div',
          { className: 'summary-row' },
          h('span', { className: 'app-label' }, k),
          h(
            'span',
            {
              className: 'summary-row__val',
              style:
                idx === 7
                  ? { fontWeight: '700', color: 'var(--signal)' }
                  : idx === 8 && balAfterWei < 0n
                    ? { color: 'var(--bad)' }
                    : null,
            },
            v
          )
        )
      )
    ),
  });

  const mobileBar = h(
    'button',
    {
      type: 'button',
      className: 'seal-mobile-bar',
      'aria-expanded': mobileOpen ? 'true' : 'false',
      onClick: onToggleMobile,
    },
    h('span', null, `Total to lock ${eth(totalLockWei)}`),
    h('span', { style: { color: 'var(--signal)' } }, mobileOpen ? 'Summary ▼' : 'Summary ▲')
  );

  return { cardEl, mobileBar, feeWei, totalLockWei, balAfterWei };
}
