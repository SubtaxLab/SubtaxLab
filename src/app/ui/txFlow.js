import { EXPLORER, NETWORK, TREASURY } from '../../shared/chain/config.js';
import {
  estimateWriteGas,
  formatContractError,
  simulateWrite,
  waitForReceipt,
} from '../../shared/chain/escrow.js';
import { emit } from '../data/events.js';
import { store } from '../state.js';
import { Button } from './button.js';
import { h } from './dom.js';
import { eth, shortAddr, shortId } from './format.js';
import { icon } from './icons.js';

const PENDING_KEY = 'subtexlab.pendingTx.v1';

let isFlowOpen = false;
let activeSubmitLock = false;

function readPendingRecord() {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function savePendingRecord(record) {
  try {
    if (!record) sessionStorage.removeItem(PENDING_KEY);
    else sessionStorage.setItem(PENDING_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage failures
  }
}

function createSpinnerHex() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 80 80');
  svg.setAttribute('width', '56');
  svg.setAttribute('height', '56');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.display = 'block';
  svg.style.margin = '4px auto 12px';
  svg.innerHTML = `
    <polygon points="40,6 70,23 70,57 40,74 10,57 10,23"
      fill="none" stroke="var(--signal)" stroke-width="2.5"
      stroke-dasharray="140 60">
      <animateTransform attributeName="transform" type="rotate"
        from="0 40 40" to="360 40 40" dur="1.8s" repeatCount="indefinite" />
    </polygon>
  `;
  return svg;
}

/**
 * Reusable transaction flow modal that persists across client-side navigation.
 */
export function openTxFlow({
  title,
  summaryRows = [],
  showTreasuryLine = false,
  functionName,
  args = [],
  value = 0n,
  capWei = null,
  writeFn,
  onSuccess = null,
  initialPendingHash = null,
}) {
  if (isFlowOpen || activeSubmitLock) return null;
  const root = document.getElementById('modal-root');
  if (!root) return null;

  isFlowOpen = true;
  let closed = false;
  let canDismiss = !initialPendingHash;

  const bodyEl = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '14px' } });
  const titleEl = h('h2', { className: 'modal__title' }, title);
  const closeHeaderBtn = h(
    'button',
    {
      type: 'button',
      className: 'btn btn--ghost btn--sm',
      'aria-label': 'Close',
      onClick: () => {
        if (canDismiss) close();
      },
    },
    icon('x', 16)
  );

  const modalEl = h(
    'div',
    {
      className: 'modal',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': title,
      onClick: (e) => e.stopPropagation(),
    },
    h('div', { className: 'modal__head' }, titleEl, closeHeaderBtn),
    h('div', { className: 'modal__body' }, bodyEl)
  );

  const backdrop = h(
    'div',
    {
      className: 'modal-backdrop tx-modal-backdrop',
      onClick: () => {
        if (canDismiss) close();
      },
    },
    modalEl
  );

  const onKeyDown = (e) => {
    if (e.key === 'Escape' && canDismiss) {
      e.stopPropagation();
      close();
    }
  };
  document.addEventListener('keydown', onKeyDown, true);
  root.appendChild(backdrop);

  function close() {
    if (closed) return;
    closed = true;
    isFlowOpen = false;
    activeSubmitLock = false;
    document.removeEventListener('keydown', onKeyDown, true);
    if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
  }

  const treasuryNote = showTreasuryLine
    ? h(
        'div',
        { className: 'mono-note' },
        `Fee goes to SubtexLab treasury ${shortAddr(TREASURY)} (`,
        h(
          'a',
          {
            href: `${EXPLORER}/address/${TREASURY}`,
            target: '_blank',
            rel: 'noopener noreferrer',
            style: { color: 'var(--teal)', textDecoration: 'underline' },
          },
          'view'
        ),
        ')'
      )
    : null;

  const enterFailure = (message) => {
    activeSubmitLock = false;
    canDismiss = true;
    closeHeaderBtn.disabled = false;
    savePendingRecord(null);
    titleEl.textContent = `${title} — failed`;
    bodyEl.innerHTML = '';
    bodyEl.appendChild(
      h(
        'div',
        { className: 'mono-note', style: { borderColor: 'var(--bad)', color: 'var(--bad)' } },
        message
      )
    );
    bodyEl.appendChild(
      h(
        'div',
        { className: 'modal__actions' },
        Button({ label: 'Close', variant: 'secondary', onClick: close }),
        !initialPendingHash
          ? Button({
              label: 'Try again',
              variant: 'primary',
              onClick: () => renderReview(),
            })
          : null
      )
    );
  };

  const enterSuccess = (hash, receipt) => {
    activeSubmitLock = false;
    canDismiss = true;
    closeHeaderBtn.disabled = false;
    savePendingRecord(null);
    emit('tx:confirmed', { hash, receipt, functionName });

    titleEl.textContent = `${title} — confirmed`;
    bodyEl.innerHTML = '';
    bodyEl.appendChild(
      h(
        'div',
        { style: { display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--ok)' } },
        icon('check-circle', 26),
        h('strong', { style: { fontSize: '1.05rem' } }, 'Transaction confirmed on-chain')
      )
    );
    bodyEl.appendChild(
      h(
        'div',
        { className: 'summary-rows' },
        h(
          'div',
          { className: 'summary-row' },
          h('span', { className: 'app-label' }, 'Block number'),
          h('span', { style: { fontFamily: 'var(--f-mono)' } }, `#${receipt.blockNumber?.toString() || '—'}`)
        ),
        h(
          'div',
          { className: 'summary-row' },
          h('span', { className: 'app-label' }, 'Transaction'),
          h(
            'a',
            {
              href: `${EXPLORER}/tx/${hash}`,
              target: '_blank',
              rel: 'noopener noreferrer',
              style: { color: 'var(--teal)', fontFamily: 'var(--f-mono)', textDecoration: 'underline' },
            },
            `${shortId(hash)} ↗`
          )
        )
      )
    );
    bodyEl.appendChild(
      h(
        'div',
        { className: 'modal__actions' },
        Button({
          label: 'Done',
          variant: 'primary',
          onClick: close,
        })
      )
    );
    onSuccess?.(receipt, hash);
  };

  const enterPending = async (hash, shouldAwait = true) => {
    canDismiss = true; // User can close or navigate while tx settles; state stays in sessionStorage
    closeHeaderBtn.disabled = false;
    savePendingRecord({ hash, title, chainId: NETWORK.id, at: Date.now() });

    titleEl.textContent = `${title} — pending`;
    bodyEl.innerHTML = '';
    bodyEl.appendChild(createSpinnerHex());
    bodyEl.appendChild(
      h(
        'div',
        { style: { textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '8px' } },
        h('strong', null, 'Waiting for confirmation…'),
        h(
          'a',
          {
            href: `${EXPLORER}/tx/${hash}`,
            target: '_blank',
            rel: 'noopener noreferrer',
            style: { color: 'var(--teal)', fontFamily: 'var(--f-mono)', fontSize: '0.84rem', textDecoration: 'underline' },
          },
          `View ${shortId(hash)} on Blockscout ↗`
        )
      )
    );

    if (shouldAwait) {
      try {
        const receipt = await waitForReceipt(hash);
        if (receipt.status === 'reverted') {
          enterFailure('Transaction reverted on-chain.');
        } else {
          enterSuccess(hash, receipt);
        }
      } catch (err) {
        enterFailure(formatContractError(err, { capWei }));
      }
    }
  };

  const handleConfirm = async () => {
    if (activeSubmitLock) return;
    activeSubmitLock = true;
    canDismiss = false;
    closeHeaderBtn.disabled = true;

    const wallet = store.get('wallet');
    titleEl.textContent = `${title} — confirm in wallet`;
    bodyEl.innerHTML = '';
    const iconNode = wallet?.icon
      ? h('img', {
          src: wallet.icon,
          alt: '',
          className: 'wallet-connector-icon',
          style: { width: '36px', height: '36px', margin: '0 auto' },
        })
      : h('span', {
          className: 'wallet-neutral-sq',
          style: { width: '36px', height: '36px', margin: '0 auto' },
          'aria-hidden': 'true',
        });

    bodyEl.appendChild(
      h(
        'div',
        { style: { textAlign: 'center', padding: '14px 0', display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center' } },
        iconNode,
        h('strong', null, 'Confirm in your wallet…'),
        h('p', { className: 'field__helper' }, `Review and sign the transaction in ${wallet?.connectorName || 'your wallet'}.`)
      )
    );

    try {
      const res = await writeFn((hash) => {
        enterPending(hash, false);
      });
      if (res?.receipt) {
        if (res.receipt.status === 'reverted') {
          enterFailure('Transaction reverted on-chain.');
        } else {
          enterSuccess(res.hash, res.receipt);
        }
      }
    } catch (err) {
      enterFailure(formatContractError(err, { capWei }));
    }
  };

  const renderReview = async () => {
    canDismiss = true;
    closeHeaderBtn.disabled = false;
    titleEl.textContent = `Review: ${title}`;

    const gasRowVal = h('span', { style: { fontFamily: 'var(--f-mono)' } }, 'Estimating…');
    const simErrorBox = h('div', { className: 'mono-note', style: { borderColor: 'var(--bad)', color: 'var(--bad)' }, hidden: true });

    const confirmBtn = Button({
      label: 'Confirm in wallet',
      variant: 'primary',
      disabled: true,
      onClick: handleConfirm,
    });

    const rows = [
      ...summaryRows,
      ['Estimated gas', gasRowVal],
    ];

    bodyEl.innerHTML = '';
    bodyEl.appendChild(
      h(
        'div',
        { className: 'summary-rows', style: { background: 'var(--panel-2)', padding: '14px', border: '1px solid var(--line)' } },
        rows.map(([k, v]) =>
          h(
            'div',
            { className: 'summary-row' },
            h('span', { className: 'app-label' }, k),
            typeof v === 'string' ? h('span', { style: { fontFamily: 'var(--f-mono)' } }, v) : v
          )
        )
      )
    );
    if (treasuryNote) bodyEl.appendChild(treasuryNote);
    bodyEl.appendChild(simErrorBox);
    bodyEl.appendChild(
      h(
        'div',
        { className: 'modal__actions' },
        Button({ label: 'Cancel', variant: 'secondary', onClick: close }),
        confirmBtn
      )
    );

    try {
      await simulateWrite({ functionName, args, value, capWei });
      if (closed) return;
      try {
        const est = await estimateWriteGas({ functionName, args, value });
        if (!closed) gasRowVal.textContent = `~${eth(est.gasCostWei)}`;
      } catch {
        if (!closed) gasRowVal.textContent = 'Estimated by wallet';
      }
      if (!closed) confirmBtn.disabled = false;
    } catch (err) {
      if (closed) return;
      gasRowVal.textContent = '—';
      simErrorBox.textContent = formatContractError(err, { capWei });
      simErrorBox.hidden = false;
      confirmBtn.disabled = true;
    }
  };

  if (initialPendingHash) {
    enterPending(initialPendingHash, true);
  } else {
    renderReview();
  }

  return { close };
}

export function resumePendingTxs() {
  const rec = readPendingRecord();
  if (!rec || rec.chainId !== NETWORK.id || !rec.hash) return;
  openTxFlow({
    title: rec.title || 'Pending transaction',
    initialPendingHash: rec.hash,
  });
}
