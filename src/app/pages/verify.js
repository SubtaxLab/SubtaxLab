import { decodeEventLog, getAddress } from 'viem';
import { EXPLORER, TREASURY } from '../../shared/chain/config.js';
import {
  arbiter as readContractArbiter,
  getEscrowAddress,
  getTransactionReceiptAndTx,
  isEscrowConfigured,
  loadEvents,
} from '../../shared/chain/escrow.js';
import { ESCROW_ABI } from '../../shared/chain/escrowAbi.js';
import { STRINGS } from '../content/strings.js';
import * as api from '../data/api.js';
import { Button } from '../ui/button.js';
import { Card } from '../ui/card.js';
import { h } from '../ui/dom.js';
import { renderEscrowSetupCard } from '../ui/escrowGate.js';
import { TextField } from '../ui/field.js';
import { eth, shortAddr, shortId } from '../ui/format.js';
import { toast } from '../ui/toast.js';

export default {
  title: STRINGS.pages.verify.title,

  render(_params, query = {}) {
    const root = h('div', null);
    let destroyed = false;
    let isVerifying = false;

    const initialInput = query.tx || query.cap || '';
    const inputField = TextField({
      label: 'Capsule ID (bytes32) or Verdict Tx hash (0x…)',
      value: initialInput,
      placeholder: '0x…',
    });
    inputField.input.style.fontFamily = 'var(--f-mono)';

    const resultMount = h('div', { style: { marginTop: '16px' } });

    const runOnChainVerify = async () => {
      if (isVerifying) return;
      const raw = inputField.getValue().trim();
      if (!/^0x[a-fA-F0-9]{64}$/.test(raw)) {
        toast('Enter a 66-character 0x Capsule ID or Transaction Hash.', { variant: 'warn' });
        inputField.input.focus();
        return;
      }

      isVerifying = true;
      resultMount.innerHTML = '';
      resultMount.appendChild(h('p', { className: 'field__helper' }, 'Querying receipt and logs from RPC…'));

      try {
        const escrowAddr = getEscrowAddress();
        let txHash = raw;

        // First check if the input corresponds to a CapsuleSealed / VerdictSubmitted capsuleId
        const byCapsule = await loadEvents('VerdictSubmitted', { id: raw });
        if (byCapsule.length > 0) {
          txHash = byCapsule[byCapsule.length - 1].transactionHash;
        }

        const [{ receipt, tx }, currentArbiter] = await Promise.all([
          getTransactionReceiptAndTx(txHash),
          readContractArbiter(),
        ]);
        if (destroyed) return;

        const targetMatch = receipt.to && escrowAddr && getAddress(receipt.to) === escrowAddr;
        const signerAddr = getAddress(tx.from);
        const arbiterAddr = currentArbiter ? getAddress(currentArbiter) : null;
        const signerIsArbiter = arbiterAddr && signerAddr === arbiterAddr;

        let verdictEvt = null;
        const paidEvents = [];
        let refundedEvt = null;

        for (const log of receipt.logs) {
          if (!log.address || getAddress(log.address) !== escrowAddr) continue;
          try {
            const decoded = decodeEventLog({
              abi: ESCROW_ABI,
              data: log.data,
              topics: log.topics,
            });
            if (decoded.eventName === 'VerdictSubmitted') verdictEvt = decoded.args;
            if (decoded.eventName === 'Paid') paidEvents.push(decoded.args);
            if (decoded.eventName === 'Refunded') refundedEvt = decoded.args;
          } catch {
            // Skip unrelated events
          }
        }

        const ok = Boolean(targetMatch && receipt.status === 'success' && verdictEvt && signerIsArbiter);

        let payoutSummary = 'No ETH payout logs in this transaction.';
        if (verdictEvt?.passed && paidEvents.length > 0) {
          let runnerPaid = 0n;
          let treasuryPaid = 0n;
          for (const p of paidEvents) {
            if (getAddress(p.to) === TREASURY) treasuryPaid += BigInt(p.amount);
            else runnerPaid += BigInt(p.amount);
          }
          payoutSummary = `Paid runner ${eth(runnerPaid)}, treasury ${eth(treasuryPaid)}.`;
        } else if (verdictEvt && !verdictEvt.passed && refundedEvt) {
          payoutSummary = `Refunded requester ${eth(refundedEvt.amount)}.`;
        }

        resultMount.innerHTML = '';

        if (!verdictEvt || !targetMatch) {
          resultMount.appendChild(
            h(
              'div',
              { className: 'verify-result verify-result--invalid' },
              h('div', { className: 'verify-result__heading' }, 'INVALID'),
              h(
                'p',
                { style: { marginTop: '10px', color: 'var(--bad)' } },
                !targetMatch
                  ? 'Transaction was not executed against the configured SubtexEscrow contract.'
                  : 'No VerdictSubmitted event found in this transaction receipt.'
              )
            )
          );
          isVerifying = false;
          return;
        }

        await api.updateSettings({ hasVerified: true });

        resultMount.appendChild(
          h(
            'div',
            { className: ok ? 'verify-result verify-result--valid' : 'verify-result verify-result--invalid' },
            h('div', { className: 'verify-result__heading' }, ok ? 'VERIFIED ON-CHAIN' : 'ARBITER MISMATCH'),
            h(
              'p',
              { style: { marginTop: '10px' } },
              ok
                ? `Emitted by SubtexEscrow (${shortAddr(escrowAddr)}) and signed by the active contract arbiter (${shortAddr(arbiterAddr)}).`
                : `Verdict emitted by SubtexEscrow, but tx signer ${shortAddr(signerAddr)} differs from current arbiter ${shortAddr(arbiterAddr)}.`
            ),
            h(
              'div',
              { className: 'summary-rows', style: { marginTop: '14px' } },
              h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Result'), h('strong', null, verdictEvt.passed ? 'PASS' : 'FAIL')),
              h(
                'div',
                { className: 'summary-row' },
                h('span', { className: 'app-label' }, 'Capsule ID'),
                h('a', { href: `#/capsules/${verdictEvt.id}`, style: { color: 'var(--teal)', fontFamily: 'var(--f-mono)' } }, shortId(verdictEvt.id))
              ),
              h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Settlement'), h('span', null, payoutSummary)),
              h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Tx signer'), h('span', { style: { fontFamily: 'var(--f-mono)' } }, signerAddr)),
              h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Current arbiter'), h('span', { style: { fontFamily: 'var(--f-mono)' } }, arbiterAddr || '—')),
              h(
                'div',
                { className: 'summary-row' },
                h('span', { className: 'app-label' }, 'Transaction'),
                h(
                  'a',
                  {
                    href: `${EXPLORER}/tx/${txHash}`,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                    style: { color: 'var(--teal)', fontFamily: 'var(--f-mono)', textDecoration: 'underline' },
                  },
                  `${shortId(txHash)} ↗`
                )
              )
            )
          )
        );
      } catch (err) {
        if (!destroyed) {
          resultMount.innerHTML = '';
          resultMount.appendChild(
            h(
              'div',
              { className: 'verify-result verify-result--invalid' },
              h('div', { className: 'verify-result__heading' }, 'NOT FOUND'),
              h('p', { style: { marginTop: '10px', color: 'var(--bad)' } }, err?.message || 'Could not find a verdict or receipt for that hash.')
            )
          );
        }
      }

      isVerifying = false;
    };

    const renderPage = () => {
      root.innerHTML = '';

      root.appendChild(
        h(
          'div',
          { className: 'page-head' },
          h(
            'div',
            null,
            h(
              'h1',
              { className: 'verify-hero-title' },
              STRINGS.verify.titlePrefix,
              h('span', { className: 'fx-serif fx-grad' }, STRINGS.verify.titleAccent)
            ),
            h('p', { className: 'page-head__sub' }, 'Enter a capsule ID or arbiter verdict tx hash to verify logs, arbiter identity, and ETH payouts on-chain.')
          )
        )
      );

      if (!isEscrowConfigured()) {
        root.appendChild(renderEscrowSetupCard());
        return;
      }

      root.appendChild(
        Card({
          children: [
            h(
              'div',
              { style: { display: 'flex', gap: '10px', alignItems: 'flex-end', flexWrap: 'wrap' } },
              h('div', { style: { flex: '1', minWidth: '280px' } }, inputField.el),
              Button({
                label: 'Verify on-chain',
                variant: 'primary',
                size: 'lg',
                onClick: runOnChainVerify,
              })
            ),
            resultMount,
          ],
        })
      );

      root.appendChild(
        h(
          'div',
          { className: 'explainer-grid' },
          [
            {
              title: 'Contract origin',
              body: 'Confirms the receipt came directly from SubtexEscrow and exited with status success.',
            },
            {
              title: 'Arbiter check',
              body: 'Checks that tx.from equals the active arbiter() stored on the escrow contract.',
            },
            {
              title: 'ETH payouts',
              body: 'Decodes Paid and Refunded logs to show exact wei sent to runner, treasury, or requester.',
            },
          ].map((ex) =>
            Card({
              title: ex.title,
              children: h('p', { style: { color: 'var(--silver)', fontSize: '0.88rem' } }, ex.body),
            })
          )
        )
      );
    };

    renderPage();
    if (initialInput && isEscrowConfigured()) {
      runOnChainVerify();
    }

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
