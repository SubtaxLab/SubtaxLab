import { formatEther } from 'viem';
import { EXPLORER, NETWORK } from '../../shared/chain/config.js';
import {
  getProtocolSnapshot,
  isEscrowConfigured,
  isTreasuryMismatch,
  purchaseStudio as txPurchaseStudio,
} from '../../shared/chain/escrow.js';
import { disconnect } from '../../shared/chain/wallet.js';
import { STRINGS } from '../content/strings.js';
import * as api from '../data/api.js';
import { on } from '../data/events.js';
import { handleRouteChange } from '../router.js';
import { store } from '../state.js';
import { Badge } from '../ui/badge.js';
import { Button } from '../ui/button.js';
import { Card } from '../ui/card.js';
import { CopyButton } from '../ui/copy.js';
import { h } from '../ui/dom.js';
import { SelectField, TextField, ToggleField } from '../ui/field.js';
import { dateTime, eth, ethToWei } from '../ui/format.js';
import { confirmModal, openModal } from '../ui/modal.js';
import { Skeleton } from '../ui/skeleton.js';
import { toast } from '../ui/toast.js';
import { openTxFlow } from '../ui/txFlow.js';

const MIN_BOUNTY_WEI = ethToWei('0.001');

function isReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function weiToEthInput(weiStr) {
  try {
    const formatted = formatEther(BigInt(weiStr || '10000000000000000'));
    return formatted.includes('.') ? formatted.replace(/\.?0+$/, '') : formatted;
  } catch {
    return '0.01';
  }
}

function downloadJson(filename, jsonString) {
  const blob = new Blob([jsonString], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default {
  title: STRINGS.pages.settings.title,

  render() {
    const root = h('div', null);
    let destroyed = false;
    let observer = null;
    const unsubs = [];

    let settings = null;
    let protocol = null;
    let activeSection = 'sec-profile';

    const makeSaveFooter = (isDirtyFn, onSaveFn) => {
      const savedTick = h('span', { className: 'app-label', style: { color: 'var(--ok)' }, hidden: true }, '✓ Saved');
      const saveBtn = Button({
        label: 'Save',
        variant: 'primary',
        size: 'sm',
        disabled: !isDirtyFn(),
        onClick: async () => {
          const res = await onSaveFn();
          if (res === false) return;
          savedTick.hidden = false;
          saveBtn.disabled = true;
          toast('Settings saved in this browser', { variant: 'ok' });
        },
      });
      const refresh = () => {
        const dirty = isDirtyFn();
        saveBtn.disabled = !dirty;
        if (dirty) savedTick.hidden = true;
      };
      return {
        el: h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: '12px', marginTop: '16px', paddingTop: '14px', borderTop: '1px solid var(--line)' } },
          saveBtn,
          savedTick
        ),
        refresh,
      };
    };

    const openClearPhraseModal = (returnFocusTo) => {
      let modalHandle = null;
      const phrase = STRINGS.settingsPage.clearConfirmPhrase;
      const phraseField = TextField({
        label: `Type ${phrase} to confirm`,
        placeholder: phrase,
        onInput: (v) => {
          confirmBtn.disabled = v.trim() !== phrase;
        },
      });
      const confirmBtn = Button({
        label: 'Clear browser metadata',
        variant: 'danger',
        disabled: true,
        onClick: async () => {
          await api.clearLocalData();
          modalHandle?.close();
          toast('Local browser metadata cleared.', { variant: 'ok' });
          await handleRouteChange();
        },
      });
      modalHandle = openModal({
        title: 'Clear local browser metadata?',
        content: h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: '14px' } },
          h(
            'p',
            { style: { color: 'var(--muted)' } },
            'Removes local drafts, capsule metadata/keys, preferences, and local activity stored in this browser. On-chain data is untouched.'
          ),
          phraseField.el,
          h(
            'div',
            { className: 'modal__actions' },
            Button({ label: STRINGS.common.cancel, variant: 'secondary', onClick: () => modalHandle?.close() }),
            confirmBtn
          )
        ),
        returnFocusTo,
      });
    };

    const renderPage = () => {
      if (destroyed || !settings) return;
      root.innerHTML = '';
      observer?.disconnect();

      const wallet = store.get('wallet');
      const navBtns = new Map();

      const subnav = h(
        'nav',
        { className: 'subnav-sticky', 'aria-label': 'Settings sections' },
        STRINGS.settingsPage.navItems.map((item) => {
          const btn = h(
            'button',
            {
              type: 'button',
              className: item.id === activeSection ? 'subnav-link is-active' : 'subnav-link',
              onClick: () => {
                activeSection = item.id;
                updateNavActive(item.id);
                const target = document.getElementById(item.id);
                target?.scrollIntoView({
                  behavior: isReducedMotion() ? 'auto' : 'smooth',
                  block: 'start',
                });
              },
            },
            item.label
          );
          navBtns.set(item.id, btn);
          return btn;
        })
      );

      const updateNavActive = (id) => {
        for (const [k, btn] of navBtns.entries()) {
          btn.classList.toggle('is-active', k === id);
        }
      };

      // 1. Profile
      let draftDisplayName = settings.displayName || '';
      const nameField = TextField({
        label: 'Display name (max 32 chars)',
        value: draftDisplayName,
        placeholder: 'Team or operator name',
        helper: STRINGS.common.savedInBrowser,
        validate: (v) => (v.trim().length > 32 ? 'Max 32 characters.' : null),
        onInput: (v) => {
          draftDisplayName = v;
          profileFooter.refresh();
        },
      });
      const profileFooter = makeSaveFooter(
        () => draftDisplayName.trim() !== (settings.displayName || ''),
        async () => {
          if (!nameField.validateNow()) return false;
          settings = await api.updateSettings({ displayName: draftDisplayName.trim() });
        }
      );

      const walletAvatar = wallet?.icon
        ? h('img', {
            src: wallet.icon,
            alt: '',
            className: 'wallet-connector-icon',
            style: { width: '36px', height: '36px' },
          })
        : h('span', {
            className: 'wallet-neutral-sq',
            style: { width: '36px', height: '36px' },
            'aria-hidden': 'true',
          });

      const secProfile = Card({
        title: '01 Profile',
        children: [
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '16px', flexWrap: 'wrap' } },
            walletAvatar,
            h(
              'div',
              null,
              h('div', { className: 'app-label' }, 'Connected address'),
              wallet?.connected && wallet.address
                ? h(
                    'div',
                    { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '4px' } },
                    wallet.ensName ? h('strong', null, wallet.ensName) : null,
                    h('span', { style: { fontFamily: 'var(--f-mono)', fontSize: '0.8rem', wordBreak: 'break-all' } }, wallet.address),
                    CopyButton({ text: wallet.address })
                  )
                : h('span', { className: 'field__helper' }, 'No wallet connected')
            )
          ),
          nameField.el,
          profileFooter.el,
        ],
      });
      secProfile.id = 'sec-profile';

      // 2. Defaults
      const initialBountyEth = weiToEthInput(settings.defaultBountyWei);
      let draftDef = {
        defaultBountyEth: initialBountyEth,
        defaultDeadlineHours: Number(settings.defaultDeadlineHours ?? 48),
        defaultRunsRequired: Number(settings.defaultRunsRequired ?? 2),
        defaultKind: settings.defaultKind || 'code',
      };
      const bountyField = TextField({
        label: 'Default bounty (ETH)',
        type: 'text',
        value: draftDef.defaultBountyEth,
        placeholder: '0.01',
        helper: 'Minimum 0.001 ETH',
        validate: (v) => {
          const s = String(v ?? '').trim();
          if (!s) return 'Enter a default ETH bounty.';
          const parsed = ethToWei(s);
          if (parsed === null) return 'Enter a valid ETH amount.';
          if (parsed < MIN_BOUNTY_WEI) return 'Minimum bounty is 0.001 ETH.';
          return null;
        },
        onInput: (v) => {
          draftDef.defaultBountyEth = v;
          defaultsFooter.refresh();
        },
      });
      bountyField.input.inputMode = 'decimal';

      const kindSelect = SelectField({
        label: 'Default kind',
        value: draftDef.defaultKind,
        options: [
          { value: 'code', label: 'Code' },
          { value: 'dataset', label: 'Dataset' },
          { value: 'eval', label: 'Eval' },
          { value: 'redteam', label: 'Red team' },
        ],
        onChange: (v) => {
          draftDef.defaultKind = v;
          defaultsFooter.refresh();
        },
      });
      const deadlineSeg = h('div', { className: 'seg-group' });
      const drawDeadlines = () => {
        deadlineSeg.innerHTML = '';
        for (const d of STRINGS.seal.deadlines) {
          deadlineSeg.appendChild(
            h(
              'button',
              {
                type: 'button',
                className: draftDef.defaultDeadlineHours === d.hours ? 'seg-btn is-active' : 'seg-btn',
                onClick: () => {
                  draftDef.defaultDeadlineHours = d.hours;
                  drawDeadlines();
                  defaultsFooter.refresh();
                },
              },
              d.label
            )
          );
        }
      };
      drawDeadlines();

      const runsVal = h('span', { style: { fontFamily: 'var(--f-mono)', minWidth: '24px', textAlign: 'center' } }, String(draftDef.defaultRunsRequired));
      const defaultsFooter = makeSaveFooter(
        () =>
          draftDef.defaultBountyEth.trim() !== initialBountyEth ||
          draftDef.defaultDeadlineHours !== Number(settings.defaultDeadlineHours ?? 48) ||
          draftDef.defaultRunsRequired !== Number(settings.defaultRunsRequired ?? 2) ||
          draftDef.defaultKind !== (settings.defaultKind || 'code'),
        async () => {
          if (!bountyField.validateNow()) return false;
          const weiStr = String(ethToWei(draftDef.defaultBountyEth.trim()));
          settings = await api.updateSettings({
            defaultBountyWei: weiStr,
            defaultDeadlineHours: draftDef.defaultDeadlineHours,
            defaultRunsRequired: draftDef.defaultRunsRequired,
            defaultKind: draftDef.defaultKind,
          });
        }
      );

      const secDefaults = Card({
        title: '02 Defaults',
        children: [
          h('div', { className: 'kind-grid', style: { marginBottom: '14px' } }, bountyField.el, kindSelect.el),
          h(
            'div',
            { className: 'kind-grid' },
            h('div', { className: 'field' }, h('span', { className: 'app-label' }, 'Default deadline'), deadlineSeg),
            h(
              'div',
              { className: 'field' },
              h('span', { className: 'app-label' }, 'Default replications (1–3)'),
              h(
                'div',
                { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
                Button({
                  label: '−',
                  variant: 'secondary',
                  size: 'sm',
                  onClick: () => {
                    if (draftDef.defaultRunsRequired > 1) {
                      draftDef.defaultRunsRequired -= 1;
                      runsVal.textContent = String(draftDef.defaultRunsRequired);
                      defaultsFooter.refresh();
                    }
                  },
                }),
                runsVal,
                Button({
                  label: '+',
                  variant: 'secondary',
                  size: 'sm',
                  onClick: () => {
                    if (draftDef.defaultRunsRequired < 3) {
                      draftDef.defaultRunsRequired += 1;
                      runsVal.textContent = String(draftDef.defaultRunsRequired);
                      defaultsFooter.refresh();
                    }
                  },
                })
              )
            )
          ),
          defaultsFooter.el,
        ],
      });
      secDefaults.id = 'sec-defaults';

      // 3. Plan (On-chain Studio pass)
      const nowSec = Math.floor(Date.now() / 1000);
      const studioActive = Boolean(protocol?.studioUntil && protocol.studioUntil >= nowSec);
      const studioPriceWei = protocol?.studioPrice ?? 0n;
      const canBuyStudio = Boolean(
        isEscrowConfigured() &&
        wallet?.connected &&
        wallet?.chainId === NETWORK.id &&
        studioPriceWei > 0n &&
        !protocol?.paused &&
        !isTreasuryMismatch()
      );

      const secPlan = Card({
        title: '03 Plan (On-chain Studio)',
        action: studioActive ? Badge('passed', 'STUDIO ACTIVE') : Badge('sealed', 'STANDARD'),
        children: !isEscrowConfigured()
          ? h('p', { className: 'field__helper' }, 'Escrow contract not configured yet.')
          : [
              h(
                'div',
                { className: 'summary-rows', style: { marginBottom: '14px' } },
                h(
                  'div',
                  { className: 'summary-row' },
                  h('span', { className: 'app-label' }, 'Current bounty cap'),
                  h('strong', null, protocol?.bountyCap ? eth(protocol.bountyCap) : '—')
                ),
                h(
                  'div',
                  { className: 'summary-row' },
                  h('span', { className: 'app-label' }, 'Studio cap'),
                  h('span', null, protocol?.studioMaxBounty ? eth(protocol.studioMaxBounty) : '—')
                ),
                h(
                  'div',
                  { className: 'summary-row' },
                  h('span', { className: 'app-label' }, 'Studio expires'),
                  h('span', null, studioActive ? dateTime(protocol.studioUntil * 1000) : 'Not active')
                )
              ),
              Button({
                label: studioPriceWei > 0n
                  ? `${studioActive ? 'Extend' : 'Buy'} Studio — ${eth(studioPriceWei)} / 30 days`
                  : 'Studio unavailable',
                variant: 'primary',
                disabled: !canBuyStudio,
                onClick: () =>
                  openTxFlow({
                    title: studioActive ? 'Extend Studio (+30 days)' : 'Buy Studio (30 days)',
                    summaryRows: [
                      ['Price', eth(studioPriceWei)],
                      ['New cap', eth(protocol?.studioMaxBounty ?? 0n)],
                    ],
                    showTreasuryLine: true,
                    functionName: 'purchaseStudio',
                    args: [],
                    value: studioPriceWei,
                    writeFn: (onHash) => txPurchaseStudio({ value: studioPriceWei, onHash }),
                    onSuccess: (_receipt, hash) => {
                      toast('Studio activated for 30 days', { variant: 'ok' });
                      load();
                      if (hash) {
                        h('a', { href: `${EXPLORER}/tx/${hash}` });
                      }
                    },
                  }),
              }),
              h(
                'p',
                { className: 'field__helper', style: { marginTop: '10px' } },
                'purchaseStudio() sends 100% of the Studio price to the contract treasury.'
              ),
            ],
      });
      secPlan.id = 'sec-plan';

      // 4. Notifications
      let draftNotif = {
        notifyOnVerdict: Boolean(settings.notifyOnVerdict),
        notifyOnStageChange: Boolean(settings.notifyOnStageChange),
        soundOnPass: Boolean(settings.soundOnPass),
      };
      const tVerdict = ToggleField({
        label: 'Toast on verdict',
        checked: draftNotif.notifyOnVerdict,
        onChange: (c) => {
          draftNotif.notifyOnVerdict = c;
          notifFooter.refresh();
        },
      });
      const tStage = ToggleField({
        label: 'Toast on stage change',
        checked: draftNotif.notifyOnStageChange,
        onChange: (c) => {
          draftNotif.notifyOnStageChange = c;
          notifFooter.refresh();
        },
      });
      const tSound = ToggleField({
        label: 'Sound on PASS',
        checked: draftNotif.soundOnPass,
        onChange: (c) => {
          draftNotif.soundOnPass = c;
          notifFooter.refresh();
        },
      });
      const notifFooter = makeSaveFooter(
        () =>
          draftNotif.notifyOnVerdict !== Boolean(settings.notifyOnVerdict) ||
          draftNotif.notifyOnStageChange !== Boolean(settings.notifyOnStageChange) ||
          draftNotif.soundOnPass !== Boolean(settings.soundOnPass),
        async () => {
          settings = await api.updateSettings(draftNotif);
        }
      );
      const secNotifications = Card({
        title: '04 Notifications',
        children: [
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, tVerdict.el, tStage.el, tSound.el),
          notifFooter.el,
        ],
      });
      secNotifications.id = 'sec-notifications';

      // 5. Local data
      const importInput = h('input', {
        type: 'file',
        accept: '.json,application/json',
        className: 'sr-only',
        onChange: async (e) => {
          const f = e.target.files?.[0];
          importInput.value = '';
          if (!f) return;
          const ok = await confirmModal({
            title: 'Import local metadata',
            body: `Replace private browser drafts, capsule metadata, and preferences with contents of "${f.name}"?`,
            confirmLabel: 'Import & replace',
            danger: true,
          });
          if (!ok) return;
          try {
            const text = await f.text();
            await api.importData(text);
            toast('Local browser metadata imported', { variant: 'ok' });
            await handleRouteChange();
          } catch (err) {
            toast(err?.message || 'Import failed', { variant: 'bad' });
          }
        },
      });

      const secData = Card({
        title: '05 Local metadata',
        children: [
          h('p', { className: 'field__helper', style: { marginBottom: '12px' } }, 'Drafts, capsule titles/keys, saved runners, and preferences saved in this browser only.'),
          h(
            'div',
            { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } },
            Button({
              label: 'Export local metadata',
              variant: 'secondary',
              iconName: 'download',
              onClick: async () => {
                const json = await api.exportData();
                downloadJson(`subtexlab-local-${new Date().toISOString().slice(0, 10)}.json`, json);
              },
            }),
            importInput,
            Button({
              label: 'Import metadata',
              variant: 'secondary',
              iconName: 'upload',
              onClick: () => importInput.click(),
            })
          ),
        ],
      });
      secData.id = 'sec-data';

      // 6. Danger zone
      const secDanger = Card({
        title: '06 Danger zone',
        className: 'card--danger',
        children: h(
          'div',
          { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } },
          Button({
            label: 'Clear local browser metadata',
            variant: 'danger',
            onClick: (e) => openClearPhraseModal(e.currentTarget),
          }),
          Button({
            label: 'Disconnect wallet',
            variant: 'secondary',
            disabled: !wallet?.connected,
            onClick: async () => {
              await disconnect();
              toast('Wallet disconnected', { variant: 'info' });
            },
          })
        ),
      });
      secDanger.id = 'sec-danger';

      const sections = [secProfile, secDefaults, secPlan, secNotifications, secData, secDanger];

      root.appendChild(
        h(
          'div',
          { className: 'page-head' },
          h(
            'div',
            null,
            h('div', { className: 'app-label' }, `■ ${STRINGS.settingsPage.label}`),
            h('h1', { className: 'app-title', style: { marginTop: '6px' } }, STRINGS.settingsPage.title),
            h('p', { className: 'page-head__sub' }, STRINGS.settingsPage.sub)
          )
        )
      );

      root.appendChild(
        h(
          'div',
          { className: 'split-doc-grid' },
          subnav,
          h('div', { className: 'settings-stack' }, ...sections)
        )
      );

      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              activeSection = entry.target.id;
              updateNavActive(entry.target.id);
            }
          }
        },
        { rootMargin: '-15% 0px -70% 0px', threshold: 0.05 }
      );
      sections.forEach((s) => observer.observe(s));
    };

    const load = async () => {
      root.innerHTML = '';
      root.appendChild(Skeleton({ lines: 4, cardHeight: 160 }));
      try {
        const wallet = store.get('wallet');
        const [s, p] = await Promise.all([
          api.getSettings(),
          isEscrowConfigured() ? getProtocolSnapshot(wallet?.address || null) : Promise.resolve(null),
        ]);
        if (destroyed) return;
        settings = s;
        protocol = p;
        renderPage();
      } catch (err) {
        if (!destroyed) toast(err?.message || STRINGS.common.errorCardTitle, { variant: 'bad' });
      }
    };

    unsubs.push(on('db:reset', load));
    unsubs.push(on('tx:confirmed', load));
    unsubs.push(store.subscribe('wallet', load));
    load();

    this._cleanup = () => {
      destroyed = true;
      observer?.disconnect();
      for (const fn of unsubs) fn();
    };

    return root;
  },

  destroy() {
    this._cleanup?.();
    this._cleanup = null;
  },
};
