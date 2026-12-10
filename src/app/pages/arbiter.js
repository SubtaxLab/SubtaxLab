import { keccak256, toBytes } from 'viem';
import { EXPLORER, NETWORK, TREASURY } from '../../shared/chain/config.js';
import {
  getProtocolSnapshot,
  isEscrowConfigured,
  pauseEscrow,
  setArbiter as txSetArbiter,
  setParams as txSetParams,
  submitVerdict as txSubmitVerdict,
  unpauseEscrow,
  watchChainBlocks,
  watchEscrowEvents,
} from '../../shared/chain/escrow.js';
import { STRINGS } from '../content/strings.js';
import * as api from '../data/api.js';
import { decryptCapsuleBundle } from '../data/crypto.js';
import { on } from '../data/events.js';
import { store } from '../state.js';
import { Badge } from '../ui/badge.js';
import { Button } from '../ui/button.js';
import { Card } from '../ui/card.js';
import { CopyButton } from '../ui/copy.js';
import { h } from '../ui/dom.js';
import { openDrawer } from '../ui/drawer.js';
import { EmptyState } from '../ui/empty.js';
import { renderEscrowSetupCard } from '../ui/escrowGate.js';
import { TextArea, TextField } from '../ui/field.js';
import { bytes, dateTime, downloadFile, eth, ethToWei, shortAddr, shortId, weiToInputStr } from '../ui/format.js';
import { confirmModal, openModal } from '../ui/modal.js';
import { Skeleton } from '../ui/skeleton.js';
import { Tabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { openTxFlow } from '../ui/txFlow.js';

const GRACE_SEC = 3 * 24 * 3600;

function formatRem(sec) {
  if (sec <= 0) return 'Expired';
  const d = Math.floor(sec / 86400);
  const hr = Math.floor((sec % 86400) / 3600);
  const min = Math.floor((sec % 3600) / 60);
  return d > 0 ? `${d}d ${hr}h ${min}m` : `${hr}h ${min}m`;
}

function noteKey(capsuleId) {
  return `subtexlab.arbiter.note.${NETWORK.id}.${String(capsuleId || '').toLowerCase()}`;
}

function loadLocalNote(capsuleId) {
  try {
    return localStorage.getItem(noteKey(capsuleId)) || '';
  } catch {
    return '';
  }
}

function saveLocalNote(capsuleId, text) {
  try {
    localStorage.setItem(noteKey(capsuleId), String(text || ''));
  } catch {
    // Ignore storage quota errors
  }
}

function isTextFile(name, type) {
  if (type && type.startsWith('text/')) return true;
  if (type && /json|javascript|xml|markdown/.test(type)) return true;
  return /\.(txt|md|json|js|ts|sol|py|rs|go|toml|yaml|yml|csv|html|css|sh|c|cpp|h|log)$/i.test(name || '');
}

export default {
  title: 'Arbiter panel',

  render() {
    const root = h('div', null);
    let destroyed = false;
    const unsubs = [];

    let protocol = null;
    let queueCapsules = [];
    let verdictHistory = [];
    let runnersByAddr = new Map();
    let activeTab = 'queue';

    const openReviewDrawer = (capsule) => {
      const wallet = store.get('wallet');
      const isArbiterAddr = Boolean(
        wallet?.address && protocol?.arbiter && wallet.address.toLowerCase() === protocol.arbiter.toLowerCase()
      );
      const runner = capsule.runnerId ? runnersByAddr.get(String(capsule.runnerId).toLowerCase()) : null;
      const bountyWei = BigInt(capsule.bountyWei || 0);
      const feeWei = BigInt(capsule.feeWei || 0);
      const totalWei = bountyWei + feeWei;

      let noteText = loadLocalNote(capsule.id);
      const reportHashEl = h('div', { className: 'code-block', style: { fontSize: '0.74rem', wordBreak: 'break-all' } }, keccak256(toBytes(noteText)));

      const noteField = TextArea({
        label: 'Arbiter review note (saved locally in this browser)',
        rows: 4,
        value: noteText,
        placeholder: 'Summarize findings or reproduction results…',
        onInput: (val) => {
          noteText = val;
          saveLocalNote(capsule.id, val);
          reportHashEl.textContent = keccak256(toBytes(noteText));
        },
      });

      // Local decryption box (no uploads)
      let pkgFile = null;
      let binFile = null;
      const decryptStatus = h('div', { className: 'mono-note', hidden: true });
      const decryptedList = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' } });
      const runnerFilesList = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' } });

      const pkgInput = h('input', {
        type: 'file',
        accept: '.json,application/json',
        className: 'field__input',
        onChange: (e) => {
          pkgFile = e.target.files?.[0] || null;
        },
      });
      const binInput = h('input', {
        type: 'file',
        accept: '.bin,application/octet-stream',
        className: 'field__input',
        onChange: (e) => {
          binFile = e.target.files?.[0] || null;
        },
      });
      const reportFilesInput = h('input', {
        type: 'file',
        multiple: true,
        className: 'field__input',
        onChange: async (e) => {
          runnerFilesList.innerHTML = '';
          const list = Array.from(e.target.files || []);
          for (const f of list) {
            const textPreview = isTextFile(f.name, f.type) && f.size <= 131072
              ? await f.text()
              : `Binary file (${bytes(f.size)})`;
            runnerFilesList.appendChild(
              Card({
                title: `${f.name} (${bytes(f.size)})`,
                children: h('pre', { className: 'code-block', style: { maxHeight: '160px', overflow: 'auto' } }, textPreview),
              })
            );
          }
        },
      });

      const handleDecrypt = async () => {
        decryptStatus.hidden = true;
        decryptedList.innerHTML = '';
        if (!pkgFile || !binFile) {
          decryptStatus.hidden = false;
          decryptStatus.style.borderColor = 'var(--warn)';
          decryptStatus.style.color = 'var(--warn)';
          decryptStatus.textContent = 'Select both the capsule package (.json) and encrypted bundle (.bin).';
          return;
        }
        try {
          const pkg = JSON.parse(await pkgFile.text());
          const binBuf = await binFile.arrayBuffer();
          const res = await decryptCapsuleBundle(binBuf, capsule.cipherHash, pkg.ivHex, pkg.keyJwk);

          decryptStatus.hidden = false;
          decryptStatus.style.borderColor = 'var(--ok)';
          decryptStatus.style.color = 'var(--ok)';
          decryptStatus.textContent = 'Verified sha256(bin) == on-chain cipherHash and decrypted locally.';

          for (const f of res.files) {
            const contentPreview = isTextFile(f.name, f.type) && f.bytes.byteLength <= 131072
              ? h('pre', { className: 'code-block', style: { maxHeight: '160px', overflow: 'auto' } }, new TextDecoder().decode(f.bytes))
              : h('p', { className: 'field__helper' }, `Binary file (${bytes(f.size)})`);
            decryptedList.appendChild(
              Card({
                title: `${f.name} (${bytes(f.size)})`,
                action: Button({
                  label: 'Download',
                  size: 'sm',
                  variant: 'secondary',
                  onClick: () => downloadFile(f.name.split('/').pop() || 'file', f.bytes, f.type || 'application/octet-stream'),
                }),
                children: contentPreview,
              })
            );
          }
        } catch (err) {
          decryptStatus.hidden = false;
          decryptStatus.style.borderColor = 'var(--bad)';
          decryptStatus.style.color = 'var(--bad)';
          decryptStatus.textContent = err?.message || 'Decryption failed.';
        }
      };

      const promptVerdictConfirm = (passed) => {
        const expectedPrefix = capsule.id.slice(0, 6).toLowerCase();
        const rHash = keccak256(toBytes(noteText));
        let modalCtrl = null;

        const confirmInput = TextField({
          label: `Type ${capsule.id.slice(0, 6)} to confirm ${passed ? 'PASS' : 'FAIL'}`,
          placeholder: capsule.id.slice(0, 6),
          onInput: (val) => {
            goBtn.disabled = val.trim().toLowerCase() !== expectedPrefix;
          },
        });
        confirmInput.input.style.fontFamily = 'var(--f-mono)';

        const destinationSummary = passed
          ? `${eth(bountyWei)} to runner ${shortAddr(capsule.runnerId)}, ${eth(feeWei)} fee to treasury ${shortAddr(TREASURY)}`
          : `${eth(totalWei)} back to requester ${shortAddr(capsule.requester)} (0 ETH fee)`;

        const goBtn = Button({
          label: passed ? 'Submit PASS verdict' : 'Submit FAIL verdict',
          variant: passed ? 'primary' : 'danger',
          disabled: true,
          onClick: () => {
            modalCtrl?.close();
            openTxFlow({
              title: passed ? 'Submit PASS verdict' : 'Submit FAIL verdict',
              summaryRows: [
                ['Capsule', shortId(capsule.id)],
                ['Payout', destinationSummary],
                ['reportHash', shortId(rHash)],
              ],
              showTreasuryLine: passed,
              functionName: 'submitVerdict',
              args: [capsule.id, passed, rHash],
              writeFn: (onHash) => txSubmitVerdict({ id: capsule.id, passed, reportHash: rHash, onHash }),
              onSuccess: () => {
                toast(`Verdict ${passed ? 'PASS' : 'FAIL'} confirmed on-chain`, { variant: 'ok' });
                loadAll();
              },
            });
          },
        });

        modalCtrl = openModal({
          title: passed ? 'Confirm PASS verdict' : 'Confirm FAIL verdict',
          content: h(
            'div',
            { style: { display: 'flex', flexDirection: 'column', gap: '14px' } },
            h('div', { className: 'mono-note', style: { borderColor: passed ? 'var(--signal)' : 'var(--bad)', color: 'var(--chalk)' } }, destinationSummary),
            confirmInput.el,
            h(
              'div',
              { className: 'modal__actions' },
              Button({ label: STRINGS.common.cancel, variant: 'secondary', onClick: () => modalCtrl?.close() }),
              goBtn
            )
          ),
        });
      };

      const nowSec = Math.floor(Date.now() / 1000);
      const graceEnded = capsule.deadline && nowSec > Number(capsule.deadline) + GRACE_SEC;

      const drawerContent = h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: '16px' } },
        Card({
          title: 'On-chain facts',
          children: h(
            'div',
            { className: 'summary-rows' },
            h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Requester'), h('span', { style: { fontFamily: 'var(--f-mono)' } }, shortAddr(capsule.requester))),
            h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Runner'), h('span', { style: { fontFamily: 'var(--f-mono)' } }, `${runner?.handle || ''} ${shortAddr(capsule.runnerId)}`.trim())),
            h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Bounty / Fee'), h('span', null, `${eth(bountyWei)} / ${eth(feeWei)}`)),
            h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'ruleHash'), CopyButton({ text: capsule.ruleHash, label: shortId(capsule.ruleHash) })),
            h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'cipherHash'), CopyButton({ text: capsule.cipherHash, label: shortId(capsule.cipherHash) })),
            capsule.sealTxHash
              ? h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Seal tx'), h('a', { href: `${EXPLORER}/tx/${capsule.sealTxHash}`, target: '_blank', rel: 'noopener noreferrer', style: { color: 'var(--teal)' } }, `${shortId(capsule.sealTxHash)} ↗`))
              : null,
            capsule.assignTxHash
              ? h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Assign tx'), h('a', { href: `${EXPLORER}/tx/${capsule.assignTxHash}`, target: '_blank', rel: 'noopener noreferrer', style: { color: 'var(--teal)' } }, `${shortId(capsule.assignTxHash)} ↗`))
              : null
          ),
        }),
        Card({
          title: 'Local file inspection (nothing uploaded)',
          children: [
            h('p', { className: 'field__helper', style: { marginBottom: '10px' } }, 'Optional: drop the capsule package (.json + .bin) or runner output files to inspect locally in your browser.'),
            h('div', { className: 'field' }, h('label', { className: 'app-label' }, 'Capsule package (.json)'), pkgInput),
            h('div', { className: 'field', style: { marginTop: '8px' } }, h('label', { className: 'app-label' }, 'Encrypted bundle (.bin)'), binInput),
            Button({ label: 'Decrypt capsule locally', variant: 'secondary', size: 'sm', onClick: handleDecrypt }),
            decryptStatus,
            decryptedList,
            h('div', { className: 'field', style: { marginTop: '12px' } }, h('label', { className: 'app-label' }, 'Runner report files (optional)'), reportFilesInput),
            runnerFilesList,
          ],
        }),
        Card({
          title: 'Arbiter report & verdict',
          children: [
            noteField.el,
            h(
              'div',
              { style: { marginTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
              h('span', { className: 'app-label' }, 'reportHash (keccak256 of note)'),
              Button({
                label: 'Export report',
                size: 'sm',
                variant: 'secondary',
                iconName: 'download',
                onClick: () =>
                  downloadFile(
                    `arbiter-report-${capsule.id.slice(0, 10)}.json`,
                    JSON.stringify(
                      {
                        capsuleId: capsule.id,
                        note: noteText,
                        reportHash: keccak256(toBytes(noteText)),
                        exportedAt: new Date().toISOString(),
                      },
                      null,
                      2
                    ),
                    'application/json'
                  ),
              })
            ),
            reportHashEl,
            !isArbiterAddr
              ? h('div', { className: 'mono-note', style: { marginTop: '12px', borderColor: 'var(--warn)', color: 'var(--warn)' } }, 'Switch to the arbiter wallet to sign a verdict.')
              : graceEnded
                ? h('div', { className: 'mono-note', style: { marginTop: '12px', borderColor: 'var(--bad)', color: 'var(--bad)' } }, 'The 3-day grace window has expired; requester can claim refund.')
                : null,
            h(
              'div',
              { style: { display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '16px' } },
              Button({
                label: 'Sign PASS — pay runner',
                variant: 'primary',
                size: 'lg',
                disabled: !isArbiterAddr || graceEnded,
                onClick: () => promptVerdictConfirm(true),
              }),
              Button({
                label: 'Sign FAIL — refund requester',
                variant: 'danger',
                size: 'lg',
                disabled: !isArbiterAddr || graceEnded,
                onClick: () => promptVerdictConfirm(false),
              })
            ),
          ],
        })
      );

      openDrawer({
        title: `Review ${shortId(capsule.id)}`,
        content: drawerContent,
      });
    };

    const renderPage = () => {
      if (destroyed) return;
      root.innerHTML = '';

      if (!isEscrowConfigured()) {
        root.appendChild(renderEscrowSetupCard());
        return;
      }

      const wallet = store.get('wallet');
      const addrLow = wallet?.connected && wallet.address ? wallet.address.toLowerCase() : null;
      const isArbiter = Boolean(addrLow && protocol?.arbiter && protocol.arbiter.toLowerCase() === addrLow);
      const isOwner = Boolean(addrLow && protocol?.owner && protocol.owner.toLowerCase() === addrLow);

      root.appendChild(
        h(
          'div',
          { className: 'page-head' },
          h(
            'div',
            null,
            h('div', { className: 'app-label' }, '■ GOVERNANCE'),
            h('h1', { className: 'app-title', style: { marginTop: '6px' } }, 'Arbiter panel'),
            h('p', { className: 'page-head__sub' }, 'Queue inspection, on-chain verdict submission, and owner parameters.')
          )
        )
      );

      if (!isArbiter && !isOwner) {
        root.appendChild(
          EmptyState({
            title: 'This page is for the SubtexLab arbiter.',
            body: 'Connect the active arbiter or contract owner wallet to access queue controls.',
          })
        );
        return;
      }

      const tabItems = [
        { id: 'queue', label: `Queue (${queueCapsules.length})` },
        { id: 'history', label: `History (${verdictHistory.length})` },
      ];
      if (isOwner) tabItems.push({ id: 'owner', label: 'Owner' });
      if (!tabItems.some((t) => t.id === activeTab)) activeTab = 'queue';

      const tabBody = h('div', null);

      const renderTab = () => {
        tabBody.innerHTML = '';
        const nowSec = Math.floor(Date.now() / 1000);

        if (activeTab === 'queue') {
          if (!queueCapsules.length) {
            tabBody.appendChild(
              EmptyState({
                title: 'Queue is clear',
                body: 'No Matched capsules are currently waiting for an arbiter verdict.',
              })
            );
            return;
          }

          tabBody.appendChild(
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
                    h('th', { scope: 'col' }, 'Requester'),
                    h('th', { scope: 'col' }, 'Runner'),
                    h('th', { scope: 'col' }, 'Bounty / Fee'),
                    h('th', { scope: 'col' }, 'Deadline'),
                    h('th', { scope: 'col' }, 'Grace window'),
                    h('th', { scope: 'col', style: { textAlign: 'right' } }, '')
                  )
                ),
                h(
                  'tbody',
                  null,
                  queueCapsules.map((c) => {
                    const runner = c.runnerId ? runnersByAddr.get(String(c.runnerId).toLowerCase()) : null;
                    const dlRem = Number(c.deadline || 0) - nowSec;
                    const graceRem = Number(c.deadline || 0) + GRACE_SEC - nowSec;
                    const graceUrgent = graceRem < 86400;

                    return h(
                      'tr',
                      null,
                      h('td', { dataset: { label: 'Capsule' }, style: { fontFamily: 'var(--f-mono)' } }, shortId(c.id)),
                      h('td', { dataset: { label: 'Requester' }, style: { fontFamily: 'var(--f-mono)' } }, shortAddr(c.requester)),
                      h(
                        'td',
                        { dataset: { label: 'Runner' } },
                        runner ? `${runner.handle} (${shortAddr(c.runnerId)})` : shortAddr(c.runnerId)
                      ),
                      h(
                        'td',
                        { dataset: { label: 'Bounty / Fee' }, style: { fontFamily: 'var(--f-mono)' } },
                        `${eth(c.bountyWei)} / ${eth(c.feeWei)}`
                      ),
                      h('td', { dataset: { label: 'Deadline' } }, formatRem(dlRem)),
                      h(
                        'td',
                        { dataset: { label: 'Grace window' }, style: graceUrgent ? { color: 'var(--bad)', fontWeight: '600' } : null },
                        formatRem(graceRem)
                      ),
                      h(
                        'td',
                        { dataset: { label: 'Action' }, style: { textAlign: 'right' } },
                        Button({
                          label: 'Review',
                          variant: 'primary',
                          size: 'sm',
                          onClick: () => openReviewDrawer(c),
                        })
                      )
                    );
                  })
                )
              )
            )
          );
        } else if (activeTab === 'history') {
          if (!verdictHistory.length) {
            tabBody.appendChild(
              EmptyState({
                title: 'No verdict history yet',
                body: 'Submitted on-chain verdicts appear here.',
              })
            );
            return;
          }

          tabBody.appendChild(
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
                    h('th', { scope: 'col' }, 'Bounty'),
                    h('th', { scope: 'col' }, 'Transaction'),
                    h('th', { scope: 'col' }, 'Time')
                  )
                ),
                h(
                  'tbody',
                  null,
                  verdictHistory.map((v) =>
                    h(
                      'tr',
                      null,
                      h('td', { dataset: { label: 'Capsule' } }, h('a', { href: `#/capsules/${v.capsuleId}`, style: { fontFamily: 'var(--f-mono)', color: 'var(--teal)' } }, shortId(v.capsuleId))),
                      h('td', { dataset: { label: 'Result' } }, Badge(v.passed ? 'passed' : 'failed', v.passed ? 'PASS' : 'FAIL')),
                      h('td', { dataset: { label: 'Bounty' }, style: { fontFamily: 'var(--f-mono)' } }, eth(v.bountyWei ?? 0n)),
                      h(
                        'td',
                        { dataset: { label: 'Transaction' } },
                        h('a', { href: `${EXPLORER}/tx/${v.txHash}`, target: '_blank', rel: 'noopener noreferrer', style: { color: 'var(--teal)', fontFamily: 'var(--f-mono)', textDecoration: 'underline' } }, `${shortId(v.txHash)} ↗`)
                      ),
                      h('td', { dataset: { label: 'Time' } }, v.signedAt ? dateTime(v.signedAt) : `Block #${v.blockNumber}`)
                    )
                  )
                )
              )
            )
          );
        } else if (activeTab === 'owner' && isOwner) {
          const feePctInit = String(Number(protocol.feeBps || 0) / 100);
          const feeInput = TextField({
            label: 'Platform fee (%, max 5%)',
            value: feePctInit,
            validate: (v) => {
              const n = Number(v);
              if (Number.isNaN(n) || n < 0 || n > 5) return 'Fee must be between 0% and 5% (500 bps max).';
              return null;
            },
          });
          const maxBountyInput = TextField({
            label: 'Standard max bounty (ETH)',
            value: weiToInputStr(protocol.maxBounty, '0.05'),
          });
          const studioMaxInput = TextField({
            label: 'Studio max bounty (ETH)',
            value: weiToInputStr(protocol.studioMaxBounty, '0.5'),
          });
          const studioPriceInput = TextField({
            label: 'Studio price (ETH / 30d)',
            value: weiToInputStr(protocol.studioPrice, '0.01'),
          });

          const arbiterInput = TextField({
            label: 'Arbiter wallet address',
            value: protocol.arbiter || '',
            placeholder: '0x…',
          });
          arbiterInput.input.style.fontFamily = 'var(--f-mono)';

          tabBody.appendChild(
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: '16px' } },
              Card({
                title: 'Treasury (permanent & immutable)',
                children: h(
                  'div',
                  { className: 'mono-note' },
                  `Treasury (permanent): ${TREASURY}`
                ),
              }),
              Card({
                title: 'Protocol parameters',
                children: [
                  h('div', { className: 'kind-grid' }, feeInput.el, maxBountyInput.el, studioMaxInput.el, studioPriceInput.el),
                  h(
                    'div',
                    { style: { marginTop: '14px' } },
                    Button({
                      label: 'Update parameters',
                      variant: 'primary',
                      onClick: () => {
                        if (!feeInput.validateNow()) return;
                        const feeBpsVal = Math.round(Number(feeInput.getValue()) * 100);
                        const nextMax = ethToWei(maxBountyInput.getValue());
                        const nextStudioMax = ethToWei(studioMaxInput.getValue());
                        const nextStudioPrice = ethToWei(studioPriceInput.getValue());
                        if (feeBpsVal > 500 || nextMax === null || nextStudioMax === null || nextStudioPrice === null) {
                          toast('Enter valid non-negative ETH numbers and fee <= 5%.', { variant: 'bad' });
                          return;
                        }
                        openTxFlow({
                          title: 'Update protocol parameters',
                          summaryRows: [
                            ['Fee', `${(feeBpsVal / 100).toFixed(2)}%`],
                            ['Max bounty', eth(nextMax)],
                            ['Studio max', eth(nextStudioMax)],
                            ['Studio price', eth(nextStudioPrice)],
                          ],
                          functionName: 'setParams',
                          args: [feeBpsVal, nextMax, nextStudioMax, nextStudioPrice],
                          writeFn: (onHash) =>
                            txSetParams({
                              feeBps: feeBpsVal,
                              maxBounty: nextMax,
                              studioMaxBounty: nextStudioMax,
                              studioPrice: nextStudioPrice,
                              onHash,
                            }),
                          onSuccess: () => {
                            toast('Parameters updated on-chain', { variant: 'ok' });
                            loadAll();
                          },
                        });
                      },
                    })
                  ),
                ],
              }),
              Card({
                title: 'Arbiter & emergency pause',
                children: [
                  h(
                    'div',
                    { style: { display: 'flex', gap: '10px', alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: '18px' } },
                    h('div', { style: { flex: '1', minWidth: '260px' } }, arbiterInput.el),
                    Button({
                      label: 'Update arbiter',
                      variant: 'secondary',
                      onClick: () => {
                        const val = arbiterInput.getValue().trim();
                        if (!/^0x[a-fA-F0-9]{40}$/.test(val)) {
                          toast('Enter a valid 0x arbiter address.', { variant: 'bad' });
                          return;
                        }
                        openTxFlow({
                          title: 'Set contract arbiter',
                          summaryRows: [['New arbiter', val]],
                          functionName: 'setArbiter',
                          args: [val],
                          writeFn: (onHash) => txSetArbiter({ arbiterAddress: val, onHash }),
                          onSuccess: () => {
                            toast('Arbiter updated', { variant: 'ok' });
                            loadAll();
                          },
                        });
                      },
                    })
                  ),
                  h(
                    'div',
                    { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', paddingTop: '14px', borderTop: '1px solid var(--line)', flexWrap: 'wrap' } },
                    h(
                      'div',
                      null,
                      h('strong', null, protocol.paused ? 'Contract is PAUSED' : 'Contract is LIVE'),
                      h('div', { className: 'field__helper' }, 'Pausing blocks new capsules and Studio purchases; cancels and refunds still work.')
                    ),
                    Button({
                      label: protocol.paused ? 'Unpause contract' : 'Pause contract',
                      variant: protocol.paused ? 'primary' : 'danger',
                      onClick: async () => {
                        const isPausedNow = Boolean(protocol.paused);
                        const ok = await confirmModal({
                          title: isPausedNow ? 'Unpause escrow contract?' : 'Pause escrow contract?',
                          body: isPausedNow
                            ? 'Allow new capsule creations and Studio purchases again?'
                            : 'Pause new seals and Studio purchases? Existing users can still cancel and claim expired refunds.',
                          confirmLabel: isPausedNow ? 'Unpause' : 'Pause',
                          danger: !isPausedNow,
                        });
                        if (!ok) return;
                        openTxFlow({
                          title: isPausedNow ? 'Unpause escrow' : 'Pause escrow',
                          summaryRows: [['Action', isPausedNow ? 'unpause()' : 'pause()']],
                          functionName: isPausedNow ? 'unpause' : 'pause',
                          args: [],
                          writeFn: (onHash) => (isPausedNow ? unpauseEscrow({ onHash }) : pauseEscrow({ onHash })),
                          onSuccess: () => {
                            toast(isPausedNow ? 'Contract unpaused' : 'Contract paused', { variant: 'ok' });
                            loadAll();
                          },
                        });
                      },
                    })
                  ),
                ],
              })
            )
          );
        }
      };

      root.appendChild(
        h(
          'div',
          { className: 'detail-tabs-wrap' },
          Tabs({
            items: tabItems,
            activeId: activeTab,
            onChange: (next) => {
              activeTab = next;
              renderTab();
            },
          })
        )
      );
      root.appendChild(tabBody);
      renderTab();
    };

    const loadAll = async () => {
      if (!isEscrowConfigured()) {
        renderPage();
        return;
      }
      root.innerHTML = '';
      root.appendChild(Skeleton({ lines: 4, cardHeight: 140 }));
      try {
        const wallet = store.get('wallet');
        const [proto, capRes, verdictsRes, runners] = await Promise.all([
          getProtocolSnapshot(wallet?.address || null),
          api.listCapsules({ owner: null }),
          api.listVerdicts(),
          api.listRunners(),
        ]);
        if (destroyed) return;
        protocol = proto;
        queueCapsules = (capRes.items || [])
          .filter((c) => c.status === 'matched')
          .sort((a, b) => Number(a.deadline || 0) - Number(b.deadline || 0));
        verdictHistory = verdictsRes.items || [];
        runnersByAddr = new Map(runners.map((r) => [String(r.address).toLowerCase(), r]));
        renderPage();
      } catch (err) {
        if (!destroyed) toast(err?.message || STRINGS.common.errorCardTitle, { variant: 'bad' });
      }
    };

    unsubs.push(on('tx:confirmed', loadAll));
    unsubs.push(watchEscrowEvents(loadAll));
    unsubs.push(watchChainBlocks(loadAll, 12000));
    unsubs.push(store.subscribe('wallet', loadAll));

    loadAll();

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
