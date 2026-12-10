import { getProtocolSnapshot, isEscrowConfigured } from '../../shared/chain/escrow.js';
import { STRINGS } from '../content/strings.js';
import * as api from '../data/api.js';
import { renderWalletGate } from '../shell/walletMenu.js';
import { store } from '../state.js';
import { Button } from '../ui/button.js';
import { Card } from '../ui/card.js';
import { h } from '../ui/dom.js';
import { renderEscrowSetupCard } from '../ui/escrowGate.js';
import { relTime, weiToInputStr } from '../ui/format.js';
import { Skeleton } from '../ui/skeleton.js';
import { toast } from '../ui/toast.js';
import { openSealingOverlay } from './seal/overlay.js';
import {
  isStepValid,
  renderStep1,
  renderStep2,
  renderStep3,
  renderStep4,
  renderStep5,
} from './seal/steps.js';
import { parseBountyWei, renderSummaryCard } from './seal/summary.js';

function stepStorageKey(draftId) {
  return `subtexlab.seal.step.${draftId}`;
}

export default {
  title: STRINGS.pages.seal.title,

  render(_params, query = {}) {
    const root = h('div', null);
    let destroyed = false;
    let unsubWallet = null;
    let statusInterval = 0;
    let autosaveTimer = 0;
    let savePending = false;
    let lastSavedAt = null;
    let mobileSummaryOpen = false;

    let draftId = query.draft || null;
    let currentStep = 1;
    let maxReachedStep = 1;
    let settings = { defaultBountyWei: '10000000000000000', defaultDeadlineHours: 48 };
    let runners = [];
    let protocol = null;
    let walletBalanceWei = 0n;

    const wizardState = {
      title: '',
      kind: 'code',
      notes: '',
      deadlineHours: 48,
      files: [],
      restoredWithoutFiles: false,
      rule: {
        type: 'tests-fail',
        summary: 'Any test in /tests/invariants fails',
        params: { path: '/tests/invariants', threshold: null, expected: '', metric: 'Accuracy', condition: '' },
        runsRequired: 2,
      },
      runnerMode: 'auto',
      runnerId: null,
      bountyEth: '0.01',
      ackChecked: false,
    };

    const beforeUnloadHandler = (e) => {
      if (!savePending) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', beforeUnloadHandler);

    const persistStepIndex = () => {
      if (!draftId) return;
      try {
        sessionStorage.setItem(stepStorageKey(draftId), String(currentStep));
      } catch {
        // Ignore storage errors
      }
    };

    const saveDraftNow = async (statusEl, manual = false) => {
      clearTimeout(autosaveTimer);
      const wallet = store.get('wallet');
      if (!wallet?.connected || !wallet.address) return;

      const titleTrim = wizardState.title.trim();
      if (!titleTrim && !manual) {
        savePending = false;
        return;
      }

      if (statusEl) statusEl.textContent = STRINGS.seal.draftSaving;

      try {
        const bountyWei = parseBountyWei(wizardState.bountyEth);
        const payload = {
          title: titleTrim || 'Untitled sealed capsule',
          kind: wizardState.kind,
          notes: wizardState.notes,
          deadlineHours: Number(wizardState.deadlineHours) || 48,
          bountyWei: String(bountyWei > 0n ? bountyWei : BigInt(settings.defaultBountyWei || '10000000000000000')),
          rule: wizardState.rule,
          runnerId: wizardState.runnerMode === 'choose' ? wizardState.runnerId : null,
        };

        if (!draftId) {
          const created = await api.createDraft(wallet.address, payload);
          if (destroyed) return;
          draftId = created.id;
          window.history.replaceState(null, '', `#/seal?draft=${encodeURIComponent(draftId)}`);
          persistStepIndex();
        } else {
          await api.updateDraft(draftId, payload);
        }

        savePending = false;
        lastSavedAt = new Date();
        if (statusEl) statusEl.textContent = `${STRINGS.seal.draftSavedPrefix} · ${relTime(lastSavedAt)}`;
        if (manual) toast('Draft saved in this browser', { variant: 'ok' });
      } catch (err) {
        savePending = false;
        if (manual) toast(err?.message || 'Could not save draft', { variant: 'bad' });
      }
    };

    const initWizard = async () => {
      const wallet = store.get('wallet');
      root.innerHTML = '';

      if (!isEscrowConfigured()) {
        root.appendChild(
          h(
            'div',
            { className: 'page-head' },
            h('div', null, h('h1', { className: 'app-title' }, STRINGS.pages.seal.title))
          )
        );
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
              h('h1', { className: 'app-title' }, STRINGS.pages.seal.title),
              h('p', { className: 'page-head__sub' }, STRINGS.pages.seal.desc)
            )
          )
        );
        root.appendChild(renderWalletGate());
        return;
      }

      root.appendChild(Skeleton({ lines: 4, cardHeight: 220 }));

      try {
        const [loadedSettings, loadedRunners, loadedBalWei, loadedProtocol, loadedDraft] = await Promise.all([
          api.getSettings(),
          api.listRunners(),
          api.getWalletBalance(wallet.address),
          getProtocolSnapshot(wallet.address),
          draftId ? api.getCapsule(draftId) : Promise.resolve(null),
        ]);
        if (destroyed) return;

        settings = loadedSettings;
        runners = loadedRunners;
        protocol = loadedProtocol;
        walletBalanceWei = typeof wallet.balanceWei === 'bigint' ? wallet.balanceWei : loadedBalWei;

        if (loadedDraft && loadedDraft.status === 'draft') {
          wizardState.title = loadedDraft.title || '';
          wizardState.kind = loadedDraft.kind || 'code';
          wizardState.notes = loadedDraft.notes || '';
          wizardState.deadlineHours = loadedDraft.deadlineHours || settings.defaultDeadlineHours;
          wizardState.bountyEth = weiToInputStr(loadedDraft.bountyWei || settings.defaultBountyWei);
          if (loadedDraft.rule) {
            wizardState.rule = {
              type: loadedDraft.rule.type || 'tests-fail',
              summary: loadedDraft.rule.summary || '',
              params: {
                path: loadedDraft.rule.params?.path ?? '/tests/invariants',
                threshold: loadedDraft.rule.params?.threshold ?? null,
                expected: loadedDraft.rule.params?.expected ?? '',
                metric: loadedDraft.rule.params?.metric ?? 'Accuracy',
                condition: loadedDraft.rule.params?.condition ?? '',
              },
              runsRequired: loadedDraft.rule.runsRequired || 2,
            };
          }
          if (loadedDraft.runnerId) {
            wizardState.runnerMode = 'choose';
            wizardState.runnerId = loadedDraft.runnerId;
          }
          wizardState.restoredWithoutFiles = true;
          lastSavedAt = new Date(loadedDraft.updatedAt);

          try {
            const savedStep = Number(sessionStorage.getItem(stepStorageKey(draftId)));
            if (savedStep >= 1 && savedStep <= 5) {
              currentStep = savedStep;
              maxReachedStep = Math.max(maxReachedStep, savedStep);
            }
          } catch {
            // Ignore
          }
        } else {
          draftId = null;
          wizardState.deadlineHours = settings.defaultDeadlineHours || 48;
          wizardState.bountyEth = weiToInputStr(settings.defaultBountyWei);
          if (settings.defaultKind) {
            wizardState.kind = settings.defaultKind;
          }
          if (settings.defaultRunsRequired) {
            wizardState.rule.runsRequired = Number(settings.defaultRunsRequired) || 2;
          }
          if (query.runner) {
            const preRunner = runners.find(
              (r) => String(r.address).toLowerCase() === String(query.runner).toLowerCase()
            );
            if (preRunner) {
              wizardState.runnerMode = 'choose';
              wizardState.runnerId = preRunner.address;
            }
          }
        }

        renderWizardUI();
      } catch (err) {
        if (!destroyed) toast(err?.message || STRINGS.common.errorCardTitle, { variant: 'bad' });
      }
    };

    const renderWizardUI = () => {
      if (destroyed) return;
      root.innerHTML = '';

      const statusEl = h(
        'span',
        { className: 'app-label' },
        lastSavedAt
          ? `${STRINGS.seal.draftSavedPrefix} · ${relTime(lastSavedAt)}`
          : savePending
            ? STRINGS.seal.draftUnsaved
            : STRINGS.common.savedInBrowser
      );

      clearInterval(statusInterval);
      statusInterval = setInterval(() => {
        if (lastSavedAt && !savePending) {
          statusEl.textContent = `${STRINGS.seal.draftSavedPrefix} · ${relTime(lastSavedAt)}`;
        }
      }, 5000);

      const stepperMount = h('div', null);
      const stepBodyMount = h('div', null);
      const summaryMount = h('div', null);
      const mobileBarMount = h('div', null);
      let activeStepController = null;
      let continueBtn = null;

      const updateContinueVisual = () => {
        if (!continueBtn) return;
        const valid = isStepValid(currentStep, wizardState, walletBalanceWei, protocol);
        continueBtn.classList.toggle('is-soft-disabled', !valid);
        continueBtn.setAttribute('aria-disabled', valid ? 'false' : 'true');
      };

      const renderSummary = () => {
        const { cardEl, mobileBar } = renderSummaryCard({
          state: wizardState,
          walletBalanceWei,
          feeBps: protocol?.feeBps ?? 250,
          runners,
          mobileOpen: mobileSummaryOpen,
          onToggleMobile: () => {
            mobileSummaryOpen = !mobileSummaryOpen;
            renderSummary();
          },
        });
        summaryMount.innerHTML = '';
        summaryMount.appendChild(cardEl);
        mobileBarMount.innerHTML = '';
        mobileBarMount.appendChild(mobileBar);
      };

      const renderStepper = () => {
        stepperMount.innerHTML = '';
        stepperMount.appendChild(
          h(
            'div',
            { className: 'stepper', role: 'navigation', 'aria-label': 'Sealing steps' },
            STRINGS.seal.steps.map((st, idx) => {
              const stepNum = idx + 1;
              const isCurrent = stepNum === currentStep;
              const isDone = stepNum < currentStep || (stepNum <= maxReachedStep && stepNum < currentStep);
              const canClick = stepNum < currentStep;
              const cls = [
                'stepper__item',
                isCurrent ? 'is-current' : '',
                isDone ? 'is-done' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return h(
                'button',
                {
                  type: 'button',
                  className: cls,
                  disabled: !canClick && !isCurrent,
                  onClick: () => {
                    if (canClick) {
                      currentStep = stepNum;
                      persistStepIndex();
                      renderActiveStep();
                    }
                  },
                },
                h('span', { className: 'stepper__num' }, isDone ? '✓' : st.num),
                h('span', { className: 'stepper__label' }, st.label)
              );
            })
          )
        );
      };

      const handleMutate = ({ rerenderStep = false } = {}) => {
        savePending = true;
        statusEl.textContent = STRINGS.seal.draftUnsaved;
        clearTimeout(autosaveTimer);
        autosaveTimer = setTimeout(() => saveDraftNow(statusEl, false), 600);
        renderSummary();
        updateContinueVisual();
        if (rerenderStep) renderActiveStep();
      };

      const startSealing = () => {
        const wallet = store.get('wallet');
        clearTimeout(autosaveTimer);
        savePending = false;

        openSealingOverlay({
          wizardState,
          draftId,
          owner: wallet.address,
          capWei: protocol?.bountyCap ?? null,
          onSuccessReset: () => {
            draftId = null;
            currentStep = 1;
            maxReachedStep = 1;
            wizardState.title = '';
            wizardState.notes = '';
            wizardState.files = [];
            wizardState.ackChecked = false;
            window.history.replaceState(null, '', '#/seal');
            initWizard();
          },
          onErrorGoToStep: (targetStep) => {
            currentStep = targetStep;
            persistStepIndex();
            renderActiveStep();
          },
        });
      };

      const renderActiveStep = () => {
        renderStepper();
        stepBodyMount.innerHTML = '';

        const stepArgs = {
          state: wizardState,
          walletBalanceWei,
          runners,
          protocol,
          onRefreshRunners: async () => {
            runners = await api.listRunners();
            return runners;
          },
          onMutate: handleMutate,
          onSealClick: startSealing,
        };

        if (currentStep === 1) activeStepController = renderStep1(stepArgs);
        else if (currentStep === 2) activeStepController = renderStep2(stepArgs);
        else if (currentStep === 3) activeStepController = renderStep3(stepArgs);
        else if (currentStep === 4) activeStepController = renderStep4(stepArgs);
        else activeStepController = renderStep5(stepArgs);

        const backBtn =
          currentStep > 1
            ? Button({
                label: STRINGS.seal.backBtn,
                variant: 'secondary',
                onClick: () => {
                  currentStep -= 1;
                  persistStepIndex();
                  renderActiveStep();
                },
              })
            : h('span');

        const saveBtn = Button({
          label: STRINGS.seal.saveDraftBtn,
          variant: 'ghost',
          onClick: () => saveDraftNow(statusEl, true),
        });

        continueBtn =
          currentStep < 5
            ? Button({
                label: STRINGS.seal.continueBtn,
                variant: 'primary',
                onClick: () => {
                  const ok = activeStepController?.validateAndFocus();
                  if (!ok) return;
                  currentStep += 1;
                  maxReachedStep = Math.max(maxReachedStep, currentStep);
                  persistStepIndex();
                  renderActiveStep();
                },
              })
            : null;

        const footer = h(
          'div',
          { className: 'seal-footer' },
          backBtn,
          h('div', { className: 'seal-footer__right' }, saveBtn, continueBtn)
        );

        stepBodyMount.appendChild(
          Card({
            title: `${STRINGS.seal.steps[currentStep - 1].num} ${STRINGS.seal.steps[currentStep - 1].label}`,
            children: [activeStepController.el, footer],
          })
        );

        renderSummary();
        updateContinueVisual();
      };

      root.appendChild(
        h(
          'div',
          { className: 'seal-head' },
          h(
            'div',
            null,
            h('h1', { className: 'app-title' }, STRINGS.pages.seal.title),
            h('p', { className: 'page-head__sub' }, STRINGS.pages.seal.desc)
          ),
          statusEl
        )
      );
      root.appendChild(stepperMount);
      root.appendChild(h('div', { className: 'seal-grid' }, stepBodyMount, summaryMount));
      root.appendChild(mobileBarMount);

      renderActiveStep();
    };

    initWizard();
    unsubWallet = store.subscribe('wallet', () => {
      if (!destroyed) initWizard();
    });

    this._cleanup = () => {
      destroyed = true;
      clearTimeout(autosaveTimer);
      clearInterval(statusInterval);
      window.removeEventListener('beforeunload', beforeUnloadHandler);
      unsubWallet?.();
    };

    return root;
  },

  destroy() {
    this._cleanup?.();
    this._cleanup = null;
  },
};
