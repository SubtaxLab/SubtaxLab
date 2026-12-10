import { EXPLORER } from '../../shared/chain/config.js';
import {
  applyToRun as txApplyToRun,
  isEscrowConfigured,
  pendingWithdrawals as readPendingWithdrawals,
  registerRunner as txRegisterRunner,
  watchChainBlocks,
  watchEscrowEvents,
  withdraw as txWithdraw,
} from '../../shared/chain/escrow.js';
import { STRINGS } from '../content/strings.js';
import * as api from '../data/api.js';
import { decryptCapsuleBundle } from '../data/crypto.js';
import { on } from '../data/events.js';
import { renderWalletGate } from '../shell/walletMenu.js';
import { store } from '../state.js';
import { Badge } from '../ui/badge.js';
import { Button } from '../ui/button.js';
import { Card } from '../ui/card.js';
import { h } from '../ui/dom.js';
import { EmptyState } from '../ui/empty.js';
import { renderEscrowSetupCard } from '../ui/escrowGate.js';
import { TextField } from '../ui/field.js';
import { bytes, dateTime, downloadFile, eth, shortAddr, shortId } from '../ui/format.js';
import { openModal } from '../ui/modal.js';
import { Skeleton } from '../ui/skeleton.js';
import { Tabs } from '../ui/tabs.js';
import { toast } from '../ui/toast.js';
import { openTxFlow } from '../ui/txFlow.js';

function isTextFile(name, type) {
  if (type && type.startsWith('text/')) return true;
  if (type && /json|javascript|xml|markdown/.test(type)) return true;
  return /\.(txt|md|json|js|ts|sol|py|rs|go|toml|yaml|yml|csv|html|css|sh|c|cpp|h)$/i.test(name || '');
}

export default {
  title: STRINGS.pages.jobs.title,

  render() {
    const root = h('div', null);
    let destroyed = false;
    const unsubs = [];

    let activeTab = 'open';
    let myRunner = null;
    let openJobs = [];
    let myJobs = [];
    let payouts = [];
    let pendingWei = 0n;

    const openRegisterModal = (returnFocusTo) => {
      let modalHandle = null;
      const handleField = TextField({
        label: 'Runner handle',
        value: myRunner?.handle || '',
        placeholder: 'e.g. Cipher-9',
        helper: '3–20 bytes on-chain',
        validate: (v) => {
          const clean = v.trim();
          const byteLen = new TextEncoder().encode(clean).length;
          if (byteLen < 3 || byteLen > 20) return 'Handle must be 3–20 characters.';
          return null;
        },
      });

      modalHandle = openModal({
        title: myRunner ? 'Update runner handle' : 'Register as runner',
        content: h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: '14px' } },
          handleField.el,
          h(
            'div',
            { className: 'modal__actions' },
            Button({ label: STRINGS.common.cancel, variant: 'secondary', onClick: () => modalHandle?.close() }),
            Button({
              label: 'Continue to wallet',
              variant: 'primary',
              onClick: () => {
                if (!handleField.validateNow()) {
                  handleField.input.focus();
                  return;
                }
                const clean = handleField.getValue().trim();
                modalHandle?.close();
                openTxFlow({
                  title: 'Register runner handle',
                  summaryRows: [['Handle', clean]],
                  functionName: 'registerRunner',
                  args: [clean],
                  writeFn: (onHash) => txRegisterRunner({ handle: clean, onHash }),
                  onSuccess: () => {
                    toast(`Registered handle "${clean}"`, { variant: 'ok' });
                    loadData();
                  },
                });
              },
            })
          )
        ),
        returnFocusTo,
      });
    };

    const openPackageDecryptModal = (job, returnFocusTo) => {
      let pkgFile = null;
      let binFile = null;

      const statusBox = h('div', { className: 'mono-note', hidden: true });
      const outputMount = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } });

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

      const decryptAndDisplay = async () => {
        statusBox.hidden = true;
        outputMount.innerHTML = '';

        if (!pkgFile || !binFile) {
          statusBox.hidden = false;
          statusBox.style.borderColor = 'var(--warn)';
          statusBox.style.color = 'var(--warn)';
          statusBox.textContent = 'Select both the capsule package (.json) and encrypted bundle (.bin).';
          return;
        }

        try {
          const pkg = JSON.parse(await pkgFile.text());
          const binBuf = await binFile.arrayBuffer();
          const res = await decryptCapsuleBundle(binBuf, job.cipherHash, pkg.ivHex, pkg.keyJwk);

          statusBox.hidden = false;
          statusBox.style.borderColor = 'var(--ok)';
          statusBox.style.color = 'var(--ok)';
          statusBox.textContent = 'Verified sha256(bundle) == on-chain cipherHash and decrypted read-only.';

          if (pkg.rule) {
            outputMount.appendChild(
              Card({
                title: 'Rule & Notes (read-only)',
                children: [
                  h('p', { style: { fontWeight: '600' } }, pkg.rule.summary || pkg.rule.type || 'Rule'),
                  pkg.notes ? h('p', { className: 'field__helper', style: { marginTop: '6px' } }, pkg.notes) : null,
                ],
              })
            );
          }

          for (const f of res.files) {
            const canPreview = isTextFile(f.name, f.type) && f.bytes.byteLength <= 131072;
            const previewEl = canPreview
              ? h('pre', { className: 'code-block', style: { maxHeight: '220px', overflow: 'auto', marginTop: '8px' } }, new TextDecoder().decode(f.bytes))
              : h('p', { className: 'field__helper', style: { marginTop: '6px' } }, `Binary file (${bytes(f.size)})`);

            outputMount.appendChild(
              Card({
                title: `${f.name} (${bytes(f.size)})`,
                action: Button({
                  label: 'Download',
                  size: 'sm',
                  variant: 'secondary',
                  iconName: 'download',
                  onClick: () => downloadFile(f.name.split('/').pop() || 'file', f.bytes, f.type || 'application/octet-stream'),
                }),
                children: previewEl,
              })
            );
          }
        } catch (err) {
          statusBox.hidden = false;
          statusBox.style.borderColor = 'var(--bad)';
          statusBox.style.color = 'var(--bad)';
          statusBox.textContent = err?.message || 'Failed to verify or decrypt capsule package.';
        }
      };

      openModal({
        title: `Open package — ${shortId(job.id)}`,
        content: h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: '14px' } },
          h(
            'div',
            { className: 'mono-note' },
            `On-chain cipherHash: ${job.cipherHash}`
          ),
          h('div', { className: 'field' }, h('label', { className: 'app-label' }, '1. Capsule package (.json with AES key)'), pkgInput),
          h('div', { className: 'field' }, h('label', { className: 'app-label' }, '2. Encrypted bundle (.bin)'), binInput),
          Button({ label: 'Verify hash & decrypt', variant: 'primary', onClick: decryptAndDisplay }),
          statusBox,
          outputMount
        ),
        returnFocusTo,
      });
    };

    const renderPage = () => {
      if (destroyed) return;
      const wallet = store.get('wallet');
      const myLow = String(wallet?.address || '').toLowerCase();
      root.innerHTML = '';

      root.appendChild(
        h(
          'div',
          { className: 'page-head' },
          h(
            'div',
            null,
            h('div', { className: 'app-label' }, `■ ${STRINGS.jobsPage.label}`),
            h('h1', { className: 'app-title', style: { marginTop: '6px' } }, STRINGS.jobsPage.title),
            h('p', { className: 'page-head__sub' }, STRINGS.pages.jobs.desc)
          ),
          h(
            'div',
            { className: 'page-actions' },
            Button({
              label: myRunner ? `Runner: ${myRunner.handle}` : 'Register as runner',
              variant: myRunner ? 'secondary' : 'primary',
              onClick: (e) => openRegisterModal(e.currentTarget),
            })
          )
        )
      );

      if (pendingWei > 0n) {
        root.appendChild(
          Card({
            title: 'Pending withdrawal ready',
            action: Button({
              label: `Withdraw ${eth(pendingWei)}`,
              variant: 'primary',
              onClick: () =>
                openTxFlow({
                  title: 'Withdraw pending ETH',
                  summaryRows: [['Amount', eth(pendingWei)]],
                  functionName: 'withdraw',
                  args: [],
                  writeFn: (onHash) => txWithdraw({ onHash }),
                  onSuccess: () => {
                    toast(`Withdrew ${eth(pendingWei)}`, { variant: 'ok' });
                    loadData();
                  },
                }),
            }),
            children: h('p', { className: 'field__helper' }, 'A push payout fell back to pull withdrawal. Claim your ETH anytime.'),
          })
        );
      }

      const bodyMount = h('div', null);

      const drawTabBody = () => {
        bodyMount.innerHTML = '';

        if (activeTab === 'open') {
          if (!openJobs.length) {
            bodyMount.appendChild(
              EmptyState({
                title: STRINGS.jobsPage.emptyTitle,
                body: 'No other requester currently has an unassigned Sealed capsule.',
              })
            );
            return;
          }

          bodyMount.appendChild(
            h(
              'div',
              { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' } },
              openJobs.map((job) => {
                const alreadyApplied = (job.applicants || []).some(
                  (ap) => String(ap.address).toLowerCase() === myLow
                );
                return Card({
                  title: `${shortId(job.id)} · ${eth(job.bountyWei)}`,
                  action: Badge(job.status),
                  children: [
                    h(
                      'div',
                      { className: 'summary-rows' },
                      h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Requester'), h('span', { style: { fontFamily: 'var(--f-mono)' } }, shortAddr(job.requester))),
                      h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Deadline'), h('span', null, job.deadline ? dateTime(job.deadline * 1000) : '—')),
                      h(
                        'div',
                        { className: 'summary-row' },
                        h('span', { className: 'app-label' }, 'Seal tx'),
                        h('a', { href: `${EXPLORER}/tx/${job.sealTxHash}`, target: '_blank', rel: 'noopener noreferrer', style: { color: 'var(--teal)' } }, `${shortId(job.sealTxHash)} ↗`)
                      )
                    ),
                    h(
                      'div',
                      { style: { marginTop: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' } },
                      Button({
                        label: alreadyApplied ? 'Applied ✓' : 'Apply',
                        variant: alreadyApplied ? 'secondary' : 'primary',
                        size: 'sm',
                        disabled: alreadyApplied,
                        onClick: () =>
                          openTxFlow({
                            title: 'Apply to run capsule',
                            summaryRows: [
                              ['Capsule', shortId(job.id)],
                              ['Bounty on PASS', eth(job.bountyWei)],
                            ],
                            functionName: 'applyToRun',
                            args: [job.id],
                            writeFn: (onHash) => txApplyToRun({ id: job.id, onHash }),
                            onSuccess: () => {
                              toast('Application recorded on-chain', { variant: 'ok' });
                              loadData();
                            },
                          }),
                      }),
                      h('a', { href: `#/capsules/${job.id}`, className: 'btn btn--ghost btn--sm' }, 'Inspect →')
                    ),
                  ],
                });
              })
            )
          );
        } else if (activeTab === 'mine') {
          if (!myJobs.length) {
            bodyMount.appendChild(
              EmptyState({
                title: 'No assigned jobs yet',
                body: 'Apply to an open Sealed capsule or share your runner address with requesters.',
              })
            );
            return;
          }

          bodyMount.appendChild(
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: '14px' } },
              myJobs.map((job) =>
                Card({
                  title: `${shortId(job.id)} · ${eth(job.bountyWei)}`,
                  action: Badge(job.status),
                  children: [
                    h(
                      'p',
                      { className: 'field__helper', style: { marginBottom: '12px' } },
                      job.status === 'matched'
                        ? 'Waiting for the requester to send you the capsule package (.json + .bin).'
                        : `Completed (${job.status}).`
                    ),
                    h(
                      'div',
                      { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } },
                      Button({
                        label: 'Open capsule package',
                        variant: 'primary',
                        size: 'sm',
                        onClick: (e) => openPackageDecryptModal(job, e.currentTarget),
                      }),
                      h('a', { href: `#/capsules/${job.id}`, className: 'btn btn--secondary btn--sm' }, 'View capsule →')
                    ),
                  ],
                })
              )
            )
          );
        } else {
          if (!payouts.length) {
            bodyMount.appendChild(
              EmptyState({
                title: 'No payouts yet',
                body: 'Payouts from Paid events to your connected address will appear here.',
              })
            );
            return;
          }
          bodyMount.appendChild(
            Card({
              title: 'Escrow payouts received',
              children: h(
                'div',
                { className: 'summary-rows' },
                payouts.map((p) =>
                  h(
                    'div',
                    { className: 'summary-row' },
                    h('span', null, `${eth(p.amount)} · ${p.pushed ? 'Direct push' : 'Queued withdrawal'}`),
                    h(
                      'div',
                      { style: { display: 'flex', gap: '10px', alignItems: 'center' } },
                      p.at ? h('span', { className: 'app-label' }, dateTime(p.at)) : null,
                      h(
                        'a',
                        { href: `${EXPLORER}/tx/${p.txHash}`, target: '_blank', rel: 'noopener noreferrer', style: { color: 'var(--teal)', fontFamily: 'var(--f-mono)' } },
                        `${shortId(p.txHash)} ↗`
                      )
                    )
                  )
                )
              ),
            })
          );
        }
      };

      root.appendChild(
        h(
          'div',
          { className: 'detail-tabs-wrap' },
          Tabs({
            items: [
              { id: 'open', label: `Open jobs (${openJobs.length})` },
              { id: 'mine', label: `My jobs (${myJobs.length})` },
              { id: 'payouts', label: `Payouts (${payouts.length})` },
            ],
            activeId: activeTab,
            onChange: (next) => {
              activeTab = next;
              drawTabBody();
            },
          })
        )
      );
      root.appendChild(bodyMount);
      drawTabBody();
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
            h(
              'div',
              null,
              h('div', { className: 'app-label' }, `■ ${STRINGS.jobsPage.label}`),
              h('h1', { className: 'app-title', style: { marginTop: '6px' } }, STRINGS.jobsPage.title),
              h('p', { className: 'page-head__sub' }, STRINGS.pages.jobs.desc)
            )
          )
        );
        root.appendChild(renderWalletGate());
        return;
      }

      root.appendChild(Skeleton({ lines: 4, cardHeight: 160 }));

      try {
        const [runnerRec, openList, mineRes, pend] = await Promise.all([
          api.getRunner(wallet.address),
          api.listOpenJobs(wallet.address),
          api.listMyJobs(wallet.address),
          readPendingWithdrawals(wallet.address),
        ]);
        if (destroyed) return;
        myRunner = runnerRec;
        openJobs = openList;
        myJobs = mineRes.assigned || [];
        payouts = mineRes.payouts || [];
        pendingWei = pend ?? 0n;
        renderPage();
      } catch (err) {
        if (!destroyed) toast(err?.message || STRINGS.common.errorCardTitle, { variant: 'bad' });
      }
    };

    unsubs.push(on('tx:confirmed', loadData));
    unsubs.push(watchEscrowEvents(loadData));
    unsubs.push(watchChainBlocks(loadData, 12000));
    unsubs.push(store.subscribe('wallet', loadData));

    loadData();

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
