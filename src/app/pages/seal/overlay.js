import { EXPLORER } from '../../../shared/chain/config.js';
import { createCapsule, quote } from '../../../shared/chain/escrow.js';
import { STRINGS } from '../../content/strings.js';
import * as api from '../../data/api.js';
import * as cryptoLib from '../../data/crypto.js';
import { navigate } from '../../router.js';
import { Button } from '../../ui/button.js';
import { CopyButton } from '../../ui/copy.js';
import { h } from '../../ui/dom.js';
import { downloadFile, eth, shortAddr, shortId } from '../../ui/format.js';
import { icon } from '../../ui/icons.js';
import { openModal } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { openTxFlow } from '../../ui/txFlow.js';
import { parseBountyWei } from './summary.js';

const ZERO_ADDR = '0x0000000000000000000000000000000000000000';

/**
 * Encrypts files locally in browser, then launches txFlow to seal on SubtexEscrow.
 */
export async function openSealingOverlay({
  wizardState,
  draftId,
  owner,
  capWei = null,
  onSuccessReset,
  onErrorGoToStep,
}) {
  const root = document.getElementById('modal-root');
  if (!root) return;

  let lockedOpen = true;
  const bodyWrap = h('div', null);
  const titleEl = h('h2', { className: 'modal__title' }, 'Encrypting files in browser');

  const modalEl = h(
    'div',
    {
      className: 'modal',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Encrypting files',
      onClick: (e) => e.stopPropagation(),
    },
    h('div', { className: 'modal__head' }, titleEl),
    h('div', { className: 'modal__body' }, bodyWrap)
  );

  const backdrop = h(
    'div',
    {
      className: 'modal-backdrop',
      onClick: () => {
        if (!lockedOpen) closeOverlay();
      },
    },
    modalEl
  );

  function closeOverlay() {
    if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
  }

  root.appendChild(backdrop);

  const termEl = h('div', { className: 'seal-term' }, `> bundling ${wizardState.files.length} file(s)…`);
  bodyWrap.appendChild(termEl);

  let enc;
  try {
    enc = await cryptoLib.encryptFiles(wizardState.files, (stage, pct) => {
      termEl.textContent = `> ${stage} (${pct}%)`;
    });
    closeOverlay();
  } catch (err) {
    lockedOpen = false;
    titleEl.textContent = 'Encryption failed';
    const targetStep = err?.code === 'FILES_TOO_LARGE' || err?.code === 'CRYPTO_UNAVAILABLE' ? 2 : 5;
    bodyWrap.innerHTML = '';
    bodyWrap.appendChild(
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: '14px' } },
        h('p', { style: { color: 'var(--bad)' } }, err?.message || 'Could not encrypt files.'),
        h(
          'div',
          { className: 'modal__actions' },
          Button({
            label: `Back to step ${targetStep}`,
            variant: 'primary',
            onClick: () => {
              closeOverlay();
              onErrorGoToStep?.(targetStep);
            },
          })
        )
      )
    );
    return;
  }

  const bountyWei = parseBountyWei(wizardState.bountyEth);
  const { fee, total } = await quote(bountyWei);
  const capsuleId = cryptoLib.computeCapsuleId(owner, enc.ciphertextSha256, Date.now());
  const ruleHash = cryptoLib.computeRuleHash(wizardState.rule);
  const deadline = Math.floor(Date.now() / 1000) + (Number(wizardState.deadlineHours) || 48) * 3600;
  const runnerAddr =
    wizardState.runnerMode === 'choose' && wizardState.runnerId
      ? wizardState.runnerId
      : ZERO_ADDR;

  openTxFlow({
    title: 'Seal capsule in escrow',
    summaryRows: [
      ['Capsule ID', shortId(capsuleId)],
      ['Runner', runnerAddr === ZERO_ADDR ? 'Open (any runner)' : shortAddr(runnerAddr)],
      ['Bounty', eth(bountyWei)],
      ['Protocol fee', eth(fee)],
      ['Total to lock', eth(total)],
    ],
    showTreasuryLine: true,
    functionName: 'createCapsule',
    args: [capsuleId, bountyWei, BigInt(deadline), ruleHash, enc.cipherHash, runnerAddr],
    value: total,
    capWei,
    writeFn: (onHash) =>
      createCapsule({
        id: capsuleId,
        bounty: bountyWei,
        deadline,
        ruleHash,
        cipherHash: enc.cipherHash,
        runner: runnerAddr,
        value: total,
        capWei,
        onHash,
      }),
    onSuccess: async (_receipt, hash) => {
      await api.saveCapsuleMeta(capsuleId, {
        title: wizardState.title.trim(),
        kind: wizardState.kind,
        notes: wizardState.notes.trim(),
        deadlineHours: wizardState.deadlineHours,
        rule: wizardState.rule,
        ruleHash,
        ...enc,
      });

      if (draftId) {
        try {
          await api.deleteDraft(draftId);
        } catch {
          // Draft may already be cleared
        }
      }

      toast('Capsule sealed on-chain!', { variant: 'ok' });

      const pkgObj = await api.buildCapsulePackageJson(capsuleId);
      const idSlug = shortId(capsuleId).replace(/[^a-zA-Z0-9]/g, '');

      let doneModal = null;
      doneModal = openModal({
        title: STRINGS.seal.overlay.successHeading,
        content: h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: '14px' } },
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--ok)' } },
            icon('check-circle', 26),
            h('strong', { style: { fontSize: '1.1rem' } }, 'Capsule sealed on-chain')
          ),
          h(
            'div',
            { className: 'summary-rows' },
            h(
              'div',
              { className: 'summary-row' },
              h('span', { className: 'app-label' }, 'Capsule ID'),
              h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, h('span', { style: { fontFamily: 'var(--f-mono)' } }, shortId(capsuleId)), CopyButton({ text: capsuleId }))
            ),
            h(
              'div',
              { className: 'summary-row' },
              h('span', { className: 'app-label' }, 'Tx hash'),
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
          ),
          h(
            'div',
            { className: 'mono-note', style: { borderColor: 'var(--signal)', color: 'var(--chalk)' } },
            'Keep this file: it holds the decryption key. Send the capsule package (.json) and encrypted bundle (.bin) privately to the assigned runner.'
          ),
          h(
            'div',
            { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } },
            Button({
              label: 'Export capsule package (.json)',
              variant: 'primary',
              iconName: 'download',
              onClick: () =>
                downloadFile(
                  `capsule-${idSlug}.json`,
                  JSON.stringify(pkgObj, null, 2),
                  'application/json'
                ),
            }),
            Button({
              label: 'Download encrypted bundle (.bin)',
              variant: 'secondary',
              iconName: 'download',
              onClick: () =>
                downloadFile(
                  `capsule-${idSlug}.bin`,
                  enc.cipherBytes,
                  'application/octet-stream'
                ),
            })
          ),
          h(
            'div',
            { className: 'modal__actions' },
            Button({
              label: STRINGS.seal.overlay.anotherBtn,
              variant: 'ghost',
              onClick: () => {
                doneModal?.close();
                onSuccessReset?.();
              },
            }),
            Button({
              label: STRINGS.seal.overlay.openBtn,
              variant: 'secondary',
              onClick: () => {
                doneModal?.close();
                navigate(`#/capsules/${capsuleId}`);
              },
            })
          )
        ),
      });
    },
  });
}
