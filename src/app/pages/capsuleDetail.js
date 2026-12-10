import { EXPLORER } from '../../shared/chain/config.js';
import {
  assignRunner as txAssignRunner,
  cancel as txCancelCapsule,
  isEscrowConfigured,
  refundExpired as txRefundExpired,
  watchChainBlocks,
  watchEscrowEvents,
} from '../../shared/chain/escrow.js';
import { STRINGS } from '../content/strings.js';
import * as api from '../data/api.js';
import { canonicalJSON } from '../data/crypto.js';
import { on } from '../data/events.js';
import { seedFromString } from '../data/rng.js';
import { navigate } from '../router.js';
import { store } from '../state.js';
import { Badge } from '../ui/badge.js';
import { Button } from '../ui/button.js';
import { Card } from '../ui/card.js';
import { CopyButton } from '../ui/copy.js';
import { h } from '../ui/dom.js';
import { renderEscrowSetupCard } from '../ui/escrowGate.js';
import { TextField } from '../ui/field.js';
import { bytes, dateTime, downloadFile, eth, relTime, shortAddr, shortId } from '../ui/format.js';
import { confirmModal } from '../ui/modal.js';
import { Skeleton } from '../ui/skeleton.js';
import { Tabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { openTxFlow } from '../ui/txFlow.js';
import { renderNotFoundView } from './notFound.js';

const GRACE_SEC = 3 * 24 * 3600;

function parseWei(v) {
  try {
    return typeof v === 'bigint' ? v : BigInt(v || 0);
  } catch {
    return 0n;
  }
}

function renderRunnerIdenticon(seedStr) {
  const palette = ['#17C3A2', '#2F3FA8', '#C4C9D1'];
  const hash = seedFromString(seedStr || 'runner');
  const color = palette[hash % palette.length];
  const cells = [];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const mc = c < 3 ? c : 4 - c;
      const onBit = (((hash >>> ((r * 3 + mc) % 24)) ^ (r + mc)) & 1) === 1;
      cells.push(
        h('span', {
          style: {
            backgroundColor: onBit ? color : 'transparent',
            display: 'block',
            width: '100%',
            height: '100%',
          },
        })
      );
    }
  }
  return h('span', { className: 'identicon', style: { width: '24px', height: '24px' }, 'aria-hidden': 'true' }, cells);
}

function renderColoredJson(obj) {
  const pre = h('pre', { className: 'code-block' });
  const jsonText = JSON.stringify(JSON.parse(canonicalJSON(obj)), null, 2);
  const lines = jsonText.split('\n');

  lines.forEach((line, idx) => {
    const keyMatch = line.match(/^(\s*)"([^"]+)":\s*(.*)$/);
    if (keyMatch) {
      const [, indent, key, rest] = keyMatch;
      pre.appendChild(document.createTextNode(indent));
      pre.appendChild(h('span', { className: 'json-key' }, `"${key}"`));
      pre.appendChild(document.createTextNode(': '));
      if (rest.startsWith('"')) {
        pre.appendChild(h('span', { className: 'json-str' }, rest));
      } else if (/^-?\d/.test(rest)) {
        pre.appendChild(h('span', { className: 'json-num' }, rest));
      } else {
        pre.appendChild(document.createTextNode(rest));
      }
    } else {
      pre.appendChild(document.createTextNode(line));
    }
    if (idx < lines.length - 1) pre.appendChild(document.createTextNode('\n'));
  });

  return pre;
}

function describeStage(capsule, runner) {
  const handle = runner?.handle || (capsule.runnerId ? shortAddr(capsule.runnerId) : 'a registered runner');
  if (capsule.status === 'draft') return 'Saved as a local draft in this browser. Seal on-chain to lock ETH escrow.';
  if (capsule.status === 'sealed') return 'Sealed on-chain. Waiting for an applicant or runner assignment.';
  if (capsule.status === 'matched') return `Assigned to ${handle}. Export and send the capsule package privately so the runner can execute it.`;
  if (capsule.status === 'passed') return `Arbiter submitted PASS. Bounty released to ${handle} and fee sent to treasury.`;
  if (capsule.status === 'failed') return 'Arbiter submitted FAIL. Full bounty + fee refunded to requester.';
  if (capsule.status === 'refunded') return 'Cancelled or expired — full escrow refunded to requester.';
  return '';
}

function formatCountdown(targetSec) {
  const diff = targetSec - Math.floor(Date.now() / 1000);
  if (diff <= 0) return 'Available now';
  const days = Math.floor(diff / 86400);
  const hrs = Math.floor((diff % 86400) / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  return days > 0 ? `${days}d ${hrs}h ${mins}m` : `${hrs}h ${mins}m`;
}

function txLink(hash, label = null) {
  if (!hash) return null;
  return h(
    'a',
    {
      href: `${EXPLORER}/tx/${hash}`,
      target: '_blank',
      rel: 'noopener noreferrer',
      style: { color: 'var(--teal)', fontFamily: 'var(--f-mono)', fontSize: '0.76rem', textDecoration: 'underline' },
    },
    label || `${shortId(hash)} ↗`
  );
}

export default {
  title: (params) => `${shortId(params?.id || 'Capsule')} — Capsule`,

  render(params) {
    const root = h('div', null);
    const id = params?.id;
    let destroyed = false;
    let activeTab = 'overview';
    let countdownTimer = 0;
    const unsubs = [];

    let capsule = null;
    let runner = null;
    let allRunners = [];

    const renderView = async () => {
      if (destroyed) return;
      clearInterval(countdownTimer);
      root.innerHTML = '';

      if (!isEscrowConfigured() && String(id || '').startsWith('0x')) {
        root.appendChild(renderEscrowSetupCard());
        return;
      }

      if (!capsule) {
        root.appendChild(renderNotFoundView('Capsule not found'));
        return;
      }

      const wallet = store.get('wallet');
      const isRequester = Boolean(
        wallet?.connected &&
        wallet.address &&
        capsule.requester &&
        wallet.address.toLowerCase() === capsule.requester.toLowerCase()
      );
      const bountyWei = parseWei(capsule.bountyWei);
      const feeWei = parseWei(capsule.feeWei);
      const totalWei = bountyWei + feeWei;
      const nowSec = Math.floor(Date.now() / 1000);
      const refundUnlockSec = capsule.deadline ? Number(capsule.deadline) + GRACE_SEC : 0;
      const canClaimExpired =
        isRequester &&
        (capsule.status === 'sealed' || capsule.status === 'matched') &&
        refundUnlockSec > 0 &&
        nowSec > refundUnlockSec;

      const actions = [];
      if (capsule.status === 'draft') {
        actions.push(
          Button({
            label: STRINGS.capsuleDetail.continueEdit,
            variant: 'primary',
            onClick: () => navigate(`#/seal?draft=${encodeURIComponent(capsule.id)}`),
          }),
          Button({
            label: STRINGS.capsuleDetail.deleteDraft,
            variant: 'danger',
            onClick: async () => {
              const ok = await confirmModal({
                title: 'Delete draft',
                body: `Permanently delete draft "${capsule.title}"?`,
                confirmLabel: STRINGS.capsuleDetail.deleteDraft,
                danger: true,
              });
              if (!ok) return;
              await api.deleteDraft(capsule.id);
              toast('Draft deleted', { variant: 'info' });
              navigate('#/capsules');
            },
          })
        );
      }

      if (isRequester && capsule.status === 'sealed') {
        actions.push(
          Button({
            label: STRINGS.capsuleDetail.cancelRefund,
            variant: 'danger',
            onClick: () => {
              openTxFlow({
                title: 'Cancel & refund capsule',
                summaryRows: [
                  ['Capsule', shortId(capsule.id)],
                  ['Refund amount', eth(totalWei)],
                ],
                functionName: 'cancel',
                args: [capsule.id],
                writeFn: (onHash) => txCancelCapsule({ id: capsule.id, onHash }),
                onSuccess: () => {
                  toast(`Refunded ${eth(totalWei)}`, { variant: 'ok' });
                  loadDetail();
                },
              });
            },
          })
        );
      }

      if (canClaimExpired) {
        actions.push(
          Button({
            label: 'Claim refund',
            variant: 'danger',
            onClick: () => {
              openTxFlow({
                title: 'Claim expired refund',
                summaryRows: [
                  ['Capsule', shortId(capsule.id)],
                  ['Refund amount', eth(totalWei)],
                ],
                functionName: 'refundExpired',
                args: [capsule.id],
                writeFn: (onHash) => txRefundExpired({ id: capsule.id, onHash }),
                onSuccess: () => {
                  toast(`Refunded ${eth(totalWei)}`, { variant: 'ok' });
                  loadDetail();
                },
              });
            },
          })
        );
      }

      actions.push(
        CopyButton({
          text: window.location.href,
          label: STRINGS.capsuleDetail.copyLink,
          toastMsg: STRINGS.capsuleDetail.linkCopied,
        })
      );

      root.appendChild(
        h(
          'div',
          { className: 'page-head' },
          h(
            'div',
            null,
            h(
              'div',
              { className: 'app-label' },
              h('a', { href: '#/capsules' }, 'CAPSULES'),
              ` / ${shortId(capsule.id)}`
            ),
            h('h1', { className: 'app-title', style: { marginTop: '6px' } }, capsule.title),
            h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '10px' } },
              Badge(capsule.status),
              h('span', { className: 'cap-card__kind' }, capsule.kind || 'capsule'),
              capsule.hasLocalMeta
                ? h('span', { className: 'app-label', style: { color: 'var(--teal)' } }, STRINGS.common.savedInBrowser)
                : null,
              h('span', { className: 'app-label' }, `Created ${dateTime(capsule.createdAt)}`)
            )
          ),
          h('div', { className: 'page-actions' }, actions)
        )
      );

      // 4-step on-chain lifecycle tracker
      const stages = [
        {
          key: 'sealed',
          label: 'Sealed',
          done: ['sealed', 'matched', 'passed', 'failed', 'refunded'].includes(capsule.status),
          active: capsule.status === 'sealed',
          tx: capsule.sealTxHash,
        },
        {
          key: 'matched',
          label: 'Matched',
          done: ['matched', 'passed', 'failed'].includes(capsule.status),
          active: capsule.status === 'matched',
          tx: capsule.assignTxHash || (capsule.runnerId ? capsule.sealTxHash : null),
        },
        {
          key: 'arbiter',
          label: 'Arbiter',
          done: ['passed', 'failed'].includes(capsule.status),
          active: capsule.status === 'matched',
          tx: null,
        },
        {
          key: 'outcome',
          label:
            capsule.status === 'passed'
              ? 'Passed'
              : capsule.status === 'failed'
                ? 'Failed'
                : capsule.status === 'refunded'
                  ? 'Refunded'
                  : 'Outcome',
          done: ['passed', 'failed', 'refunded'].includes(capsule.status),
          failed: capsule.status === 'failed' || capsule.status === 'refunded',
          active: false,
          tx: capsule.verdictTxHash || capsule.refundTxHash,
        },
      ];

      const countdownEl = h('div', { className: 'stage-countdown' }, '');
      const refreshCountdown = () => {
        if (!capsule.deadline) {
          countdownEl.textContent = capsule.status === 'draft' ? 'Draft' : '—';
          return;
        }
        const remDl = formatCountdown(Number(capsule.deadline));
        if (['passed', 'failed', 'refunded'].includes(capsule.status)) {
          countdownEl.textContent = 'Completed';
        } else if (nowSec <= Number(capsule.deadline)) {
          countdownEl.textContent = `Deadline in ${remDl}`;
        } else if (nowSec <= refundUnlockSec) {
          countdownEl.textContent = `Grace ends in ${formatCountdown(refundUnlockSec)}`;
          countdownEl.className = 'stage-countdown is-warn';
        } else {
          countdownEl.textContent = 'Refund eligible now';
          countdownEl.className = 'stage-countdown is-warn';
        }
      };
      refreshCountdown();
      countdownTimer = setInterval(refreshCountdown, 30000);

      root.appendChild(
        h(
          'section',
          { className: 'stage-tracker' },
          h(
            'div',
            { className: 'stage-tracker__row' },
            stages.map((s) => {
              const cls = [
                'stage-node',
                s.done ? 'is-done' : '',
                s.active ? 'is-active' : '',
                s.failed ? 'is-failed' : '',
              ]
                .filter(Boolean)
                .join(' ');
              return h(
                'div',
                { className: cls },
                h(
                  'div',
                  { className: 'stage-node__head' },
                  h('span', { className: 'stage-node__sq' }, s.done ? '✓' : ''),
                  h('span', { className: 'app-label' }, s.label)
                ),
                h(
                  'div',
                  { className: 'stage-node__time' },
                  s.tx ? txLink(s.tx) : s.active ? 'Waiting…' : 'Pending'
                )
              );
            }),
            countdownEl
          ),
          h('div', { className: 'stage-desc' }, describeStage(capsule, runner))
        )
      );

      const tabItems = [
        { id: 'overview', label: 'Overview' },
        { id: 'applicants', label: `Applicants (${capsule.applicants?.length || 0})` },
        { id: 'package', label: 'Encryption & Package' },
        { id: 'verdict', label: 'Verdict & Proof' },
      ];
      const tabBody = h('div', null);

      const renderAssignBlock = () => {
        if (!isRequester || capsule.status !== 'sealed') return null;
        const customField = TextField({
          label: 'Or assign by registered runner address',
          placeholder: '0x…',
        });

        const triggerAssign = (runnerAddr) => {
          openTxFlow({
            title: 'Assign runner',
            summaryRows: [
              ['Capsule', shortId(capsule.id)],
              ['Runner', shortAddr(runnerAddr)],
            ],
            functionName: 'assignRunner',
            args: [capsule.id, runnerAddr],
            writeFn: (onHash) => txAssignRunner({ id: capsule.id, runner: runnerAddr, onHash }),
            onSuccess: () => {
              toast(`Assigned ${shortAddr(runnerAddr)}`, { variant: 'ok' });
              loadDetail();
            },
          });
        };

        return Card({
          title: 'Assign a runner',
          children: [
            capsule.applicants?.length
              ? h(
                  'div',
                  { style: { display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' } },
                  capsule.applicants.map((ap) =>
                    h(
                      'div',
                      { className: 'runner-pick', style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' } },
                      h(
                        'div',
                        { style: { display: 'flex', alignItems: 'center', gap: '10px' } },
                        renderRunnerIdenticon(ap.address),
                        h(
                          'div',
                          null,
                          h('strong', null, ap.handle || shortAddr(ap.address)),
                          h('div', { className: 'field__helper', style: { fontFamily: 'var(--f-mono)' } }, ap.address)
                        )
                      ),
                      Button({
                        label: 'Assign runner',
                        variant: 'primary',
                        size: 'sm',
                        onClick: () => triggerAssign(ap.address),
                      })
                    )
                  )
                )
              : h('p', { className: 'field__helper', style: { marginBottom: '12px' } }, 'No runner applications on-chain yet.'),
            h(
              'div',
              { style: { display: 'flex', gap: '10px', alignItems: 'flex-end', flexWrap: 'wrap' } },
              h('div', { style: { flex: '1', minWidth: '240px' } }, customField.el),
              Button({
                label: 'Assign address',
                variant: 'secondary',
                onClick: () => {
                  const val = customField.getValue().trim();
                  if (!/^0x[a-fA-F0-9]{40}$/.test(val)) {
                    toast('Enter a valid 0x Ethereum address.', { variant: 'bad' });
                    return;
                  }
                  triggerAssign(val);
                },
              })
            ),
          ],
        });
      };

      const renderTabContent = async () => {
        tabBody.innerHTML = '';

        if (activeTab === 'overview') {
          const escrowStatus =
            capsule.status === 'passed'
              ? 'Released (runner + treasury)'
              : capsule.status === 'failed' || capsule.status === 'refunded'
                ? 'Refunded'
                : capsule.status === 'draft'
                  ? 'Not locked (local draft)'
                  : 'Locked in escrow';

          tabBody.appendChild(
            h(
              'div',
              { className: 'overview-grid' },
              h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: '16px' } },
                capsule.rule
                  ? Card({
                      title: 'Committed rule',
                      children: h(
                        'div',
                        { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
                        h('p', { style: { fontWeight: '600' } }, capsule.rule.summary || capsule.rule.type),
                        renderColoredJson(capsule.rule),
                        h(
                          'div',
                          { className: 'summary-row' },
                          h('span', { className: 'app-label' }, 'ruleHash'),
                          h('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } }, h('span', { style: { fontFamily: 'var(--f-mono)', fontSize: '0.75rem' } }, shortId(capsule.ruleHash)), CopyButton({ text: capsule.ruleHash }))
                        )
                      ),
                    })
                  : Card({
                      title: 'Committed hashes (on-chain)',
                      children: h(
                        'div',
                        { className: 'summary-rows' },
                        h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'ruleHash'), CopyButton({ text: capsule.ruleHash, label: shortId(capsule.ruleHash) })),
                        h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'cipherHash'), CopyButton({ text: capsule.cipherHash, label: shortId(capsule.cipherHash) }))
                      ),
                    }),
                renderAssignBlock()
              ),
              h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: '16px' } },
                Card({
                  title: 'Escrow',
                  children: h(
                    'div',
                    { className: 'summary-rows' },
                    h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Bounty'), h('span', null, eth(bountyWei))),
                    h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Protocol fee'), h('span', null, eth(feeWei))),
                    h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Total locked'), h('strong', null, eth(totalWei))),
                    h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Status'), h('span', null, escrowStatus)),
                    capsule.deadline
                      ? h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Refund after'), h('span', { className: 'app-label' }, dateTime(refundUnlockSec * 1000)))
                      : null
                  ),
                }),
                Card({
                  title: 'Assigned runner',
                  children: capsule.runnerId
                    ? h(
                        'div',
                        { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' } },
                        h(
                          'div',
                          { style: { display: 'flex', alignItems: 'center', gap: '10px' } },
                          renderRunnerIdenticon(capsule.runnerId),
                          h(
                            'div',
                            null,
                            h('strong', null, runner?.handle || shortAddr(capsule.runnerId)),
                            h('div', { className: 'field__helper', style: { fontFamily: 'var(--f-mono)' } }, shortAddr(capsule.runnerId))
                          )
                        ),
                        h('a', { href: `#/runners/${capsule.runnerId}`, className: 'btn btn--secondary btn--sm' }, 'Profile')
                      )
                    : h('p', { className: 'field__helper' }, 'Open for runner applications.'),
                })
              )
            )
          );
        } else if (activeTab === 'applicants') {
          tabBody.appendChild(
            renderAssignBlock() ||
              Card({
                title: 'Applicants & runner history',
                children: capsule.applicants?.length
                  ? capsule.applicants.map((ap) =>
                      h(
                        'div',
                        { className: 'summary-row' },
                        h('span', null, `${ap.handle || 'Runner'} · ${ap.address}`),
                        txLink(ap.txHash)
                      )
                    )
                  : h('p', { className: 'field__helper' }, 'No applicants recorded for this capsule.'),
              })
          );
        } else if (activeTab === 'package') {
          const pkgAvailable = Boolean(capsule.hasLocalMeta);
          const bundleBytes = pkgAvailable ? await api.getEncryptedBundleForCapsule(capsule.id) : null;
          const idSlug = shortId(capsule.id).replace(/[^a-zA-Z0-9]/g, '');

          tabBody.appendChild(
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: '16px' } },
              Card({
                title: 'Capsule package & private delivery',
                children: [
                  h(
                    'p',
                    { className: 'field__helper', style: { marginBottom: '12px' } },
                    'There is no file server in this version. Your AES-GCM-256 key, title, and rule are saved in this browser only. Export the capsule package (.json) and encrypted bundle (.bin) and send both privately to the assigned runner.'
                  ),
                  pkgAvailable
                    ? h(
                        'div',
                        { style: { display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px' } },
                        Button({
                          label: 'Export capsule package (.json)',
                          variant: 'primary',
                          iconName: 'download',
                          onClick: async () => {
                            try {
                              const pkg = await api.buildCapsulePackageJson(capsule.id);
                              downloadFile(`capsule-${idSlug}.json`, JSON.stringify(pkg, null, 2), 'application/json');
                            } catch (err) {
                              toast(err?.message || 'Could not export package', { variant: 'bad' });
                            }
                          },
                        }),
                        Button({
                          label: bundleBytes ? 'Download encrypted bundle (.bin)' : 'Encrypted .bin not cached in browser',
                          variant: 'secondary',
                          iconName: 'download',
                          disabled: !bundleBytes,
                          onClick: () => {
                            if (bundleBytes) {
                              downloadFile(`capsule-${idSlug}.bin`, bundleBytes, 'application/octet-stream');
                            }
                          },
                        })
                      )
                    : h('div', { className: 'mono-note' }, 'Local metadata & AES key for this capsule are not stored in this browser.'),
                  h(
                    'div',
                    { className: 'summary-rows' },
                    h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'On-chain cipherHash'), CopyButton({ text: capsule.cipherHash || '—', label: shortId(capsule.cipherHash || '—') })),
                    h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'On-chain ruleHash'), CopyButton({ text: capsule.ruleHash || '—', label: shortId(capsule.ruleHash || '—') })),
                    capsule.cipher?.ivHex
                      ? h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'AES-GCM IV'), h('span', { style: { fontFamily: 'var(--f-mono)', fontSize: '0.76rem' } }, capsule.cipher.ivHex))
                      : null,
                    capsule.cipher?.bytes
                      ? h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Encrypted size'), h('span', null, bytes(capsule.cipher.bytes)))
                      : null
                  ),
                ],
              })
            )
          );
        } else if (activeTab === 'verdict') {
          if (!capsule.verdict) {
            tabBody.appendChild(
              Card({
                title: STRINGS.capsuleDetail.waitingWitnessTitle,
                children: h('p', { className: 'field__helper' }, STRINGS.capsuleDetail.waitingWitnessBody),
              })
            );
          } else {
            const isPass = capsule.verdict.passed;
            tabBody.appendChild(
              Card({
                title: 'On-chain arbiter verdict',
                children: [
                  h(
                    'div',
                    { className: isPass ? 'verdict-big verdict-big--pass' : 'verdict-big verdict-big--fail' },
                    isPass ? 'PASS' : 'FAIL'
                  ),
                  h(
                    'div',
                    { className: 'summary-rows', style: { marginTop: '14px' } },
                    h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'reportHash'), CopyButton({ text: capsule.verdict.reportHash, label: shortId(capsule.verdict.reportHash) })),
                    h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Block number'), h('span', null, `#${capsule.verdict.blockNumber}`)),
                    h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Explorer tx'), txLink(capsule.verdict.txHash))
                  ),
                  h(
                    'div',
                    { style: { marginTop: '14px' } },
                    h('a', { href: `#/verify?tx=${encodeURIComponent(capsule.verdict.txHash)}`, className: 'btn btn--primary btn--md' }, 'Verify on-chain receipt →')
                  ),
                ],
              })
            );
          }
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
              renderTabContent();
            },
          })
        )
      );
      root.appendChild(tabBody);
      await renderTabContent();
    };

    const loadDetail = async () => {
      if (!capsule) {
        root.innerHTML = '';
        root.appendChild(Skeleton({ lines: 4, cardHeight: 160 }));
      }
      try {
        const cap = await api.getCapsule(id);
        if (destroyed) return;
        capsule = cap;
        if (!cap) {
          await renderView();
          return;
        }
        allRunners = await api.listRunners();
        if (destroyed) return;
        runner = cap.runnerId
          ? allRunners.find((r) => String(r.address).toLowerCase() === String(cap.runnerId).toLowerCase()) || null
          : null;
        await renderView();
      } catch (err) {
        if (!destroyed) toast(err?.message || STRINGS.common.errorCardTitle, { variant: 'bad' });
      }
    };

    unsubs.push(on('capsule:updated', loadDetail));
    unsubs.push(on('tx:confirmed', loadDetail));
    unsubs.push(watchEscrowEvents(loadDetail));
    unsubs.push(watchChainBlocks(loadDetail, 12000));
    unsubs.push(store.subscribe('wallet', loadDetail));

    loadDetail();

    this._cleanup = () => {
      destroyed = true;
      clearInterval(countdownTimer);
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
