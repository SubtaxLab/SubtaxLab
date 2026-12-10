import { EXPLORER, NETWORK, TREASURY } from '../../../shared/chain/config.js';
import {
  estimateWriteGas,
  isEscrowConfigured,
  isTreasuryMismatch,
  quote,
} from '../../../shared/chain/escrow.js';
import { switchToTargetNetwork } from '../../../shared/chain/wallet.js';
import { STRINGS } from '../../content/strings.js';
import * as api from '../../data/api.js';
import { canonicalJSON, computeCapsuleId, computeRuleHash, sha256Hex } from '../../data/crypto.js';
import { store } from '../../state.js';
import { Button } from '../../ui/button.js';
import { CopyButton } from '../../ui/copy.js';
import { h } from '../../ui/dom.js';
import { FileDropZone, TextArea, TextField, ToggleField } from '../../ui/field.js';
import { bytes, eth, ethToWei, shortAddr, shortId } from '../../ui/format.js';
import { icon } from '../../ui/icons.js';
import { Table } from '../../ui/table.js';
import { toast } from '../../ui/toast.js';
import { buildRuleSummary, computeFeeWei, parseBountyWei } from './summary.js';

export const MAX_CAPSULE_BYTES = 25 * 1024 * 1024;
export const MIN_BOUNTY_WEI = ethToWei('0.001');
const fileHashes = new WeakMap();

export function isStepValid(step, state, walletBalanceWei, protocol = null) {
  if (step === 1) {
    const len = state.title.trim().length;
    const descLen = state.notes.length;
    return len >= 6 && len <= 80 && descLen <= 400 && Boolean(state.kind);
  }
  if (step === 2) {
    const totalBytes = state.files.reduce((acc, f) => acc + (Number(f.size) || 0), 0);
    return state.files.length >= 1 && totalBytes <= MAX_CAPSULE_BYTES;
  }
  if (step === 3) {
    const p = state.rule.params || {};
    const runs = Number(state.rule.runsRequired);
    if (Number.isNaN(runs) || runs < 1 || runs > 3) return false;
    if (state.rule.type === 'tests-fail') return Boolean(String(p.path || '').trim());
    if (state.rule.type === 'output-match') return Boolean(String(p.expected || '').trim());
    if (state.rule.type === 'score-above') {
      const thr = Number(p.threshold);
      return Boolean(String(p.metric || '').trim()) && !Number.isNaN(thr) && thr >= 0 && thr <= 100;
    }
    if (state.rule.type === 'exploit-succeeds') return Boolean(String(p.condition || '').trim());
    return false;
  }
  if (step === 4) {
    if (state.runnerMode === 'auto') return true;
    return Boolean(state.runnerId);
  }
  if (step === 5) {
    const bountyWei = parseBountyWei(state.bountyEth);
    if (bountyWei < MIN_BOUNTY_WEI) return false;
    const capWei = protocol?.bountyCap;
    if (capWei && bountyWei > capWei) return false;
    const feeWei = computeFeeWei(bountyWei, protocol?.feeBps ?? 250);
    const totalWei = bountyWei + feeWei;
    const availWei = typeof walletBalanceWei === 'bigint' ? walletBalanceWei : 0n;
    const wallet = store.get('wallet');
    const onRightNetwork = wallet?.chainId === NETWORK.id;
    return (
      state.ackChecked &&
      availWei >= totalWei &&
      onRightNetwork &&
      isEscrowConfigured() &&
      !protocol?.paused &&
      !isTreasuryMismatch()
    );
  }
  return false;
}

export function renderStep1({ state, onMutate }) {
  const counterEl = h('span', { className: 'app-label' }, `${state.title.trim().length} / 80`);

  const titleField = TextField({
    label: STRINGS.seal.step1.titleLabel,
    value: state.title,
    placeholder: STRINGS.seal.step1.titlePlaceholder,
    validate: (val) => {
      const len = val.trim().length;
      if (len < 6) return 'Title must be at least 6 characters.';
      if (len > 80) return 'Title must be 80 characters or fewer.';
      return null;
    },
    onInput: (val) => {
      state.title = val;
      counterEl.textContent = `${val.trim().length} / 80`;
      onMutate({ rerenderStep: false });
    },
  });

  const kindWrap = h('div', { className: 'kind-grid', role: 'radiogroup', 'aria-label': 'Capsule kind' });
  const renderKinds = () => {
    kindWrap.innerHTML = '';
    for (const k of STRINGS.seal.kinds) {
      const active = state.kind === k.value;
      kindWrap.appendChild(
        h(
          'button',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': active ? 'true' : 'false',
            className: active ? 'radio-card is-selected' : 'radio-card',
            onClick: () => {
              state.kind = k.value;
              renderKinds();
              onMutate({ rerenderStep: false });
            },
          },
          h(
            'div',
            { style: { display: 'flex', gap: '10px', alignItems: 'flex-start' } },
            icon(k.icon, 18),
            h('div', null, h('strong', null, k.label), h('p', { className: 'field__helper' }, k.desc))
          )
        )
      );
    }
  };
  renderKinds();

  const descField = TextArea({
    label: STRINGS.seal.step1.descLabel,
    value: state.notes,
    placeholder: STRINGS.seal.step1.descPlaceholder,
    helper: STRINGS.seal.step1.descHelper,
    validate: (val) => (val.length > 400 ? 'Description must be 400 characters or fewer.' : null),
    onInput: (val) => {
      state.notes = val;
      onMutate({ rerenderStep: false });
    },
  });

  const segWrap = h('div', { className: 'seg-group', role: 'radiogroup', 'aria-label': STRINGS.seal.step1.deadlineLabel });
  const renderDeadlines = () => {
    segWrap.innerHTML = '';
    for (const d of STRINGS.seal.deadlines) {
      const active = Number(state.deadlineHours) === d.hours;
      segWrap.appendChild(
        h(
          'button',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': active ? 'true' : 'false',
            className: active ? 'seg-btn is-active' : 'seg-btn',
            onClick: () => {
              state.deadlineHours = d.hours;
              renderDeadlines();
              onMutate({ rerenderStep: false });
            },
          },
          d.label
        )
      );
    }
  };
  renderDeadlines();

  const el = h(
    'div',
    { className: 'seal-step-card' },
    h(
      'div',
      null,
      h('div', { style: { display: 'flex', justifyContent: 'space-between', marginBottom: '4px' } }, h('span', null), counterEl),
      titleField.el
    ),
    h('div', { className: 'field' }, h('span', { className: 'app-label' }, 'Capsule kind'), kindWrap),
    descField.el,
    h('div', { className: 'field' }, h('span', { className: 'app-label' }, STRINGS.seal.step1.deadlineLabel), segWrap)
  );

  return {
    el,
    validateAndFocus() {
      const ok1 = titleField.validateNow();
      const ok2 = descField.validateNow();
      if (!ok1) titleField.input.focus();
      else if (!ok2) descField.input.focus();
      return ok1 && ok2;
    },
  };
}

export function renderStep2({ state, onMutate }) {
  const errorBox = h('div', { className: 'field__error', hidden: true });
  const tableMount = h('div', null);
  const sizeMount = h('div', null);

  const computeHashes = () => {
    for (const f of state.files) {
      if (fileHashes.has(f)) continue;
      fileHashes.set(f, 'hashing');
      f.arrayBuffer()
        .then((buf) => sha256Hex(buf))
        .then((hex) => {
          fileHashes.set(f, hex);
          renderFilesList();
        })
        .catch(() => {
          fileHashes.set(f, 'error');
          renderFilesList();
        });
    }
  };

  const addFiles = (newFiles) => {
    const existingKeys = new Set(state.files.map((f) => `${f.name}:${f.size}`));
    for (const f of newFiles) {
      const key = `${f.name}:${f.size}`;
      if (!existingKeys.has(key)) {
        state.files.push(f);
        existingKeys.add(key);
      }
    }
    computeHashes();
    renderFilesList();
    onMutate({ rerenderStep: false });
  };

  const renderFilesList = () => {
    const totalBytes = state.files.reduce((acc, f) => acc + (Number(f.size) || 0), 0);
    const pct = Math.min(100, Math.round((totalBytes / MAX_CAPSULE_BYTES) * 100));
    const overLimit = totalBytes > MAX_CAPSULE_BYTES;
    const warnLimit = !overLimit && pct > 80;

    sizeMount.innerHTML = '';
    sizeMount.appendChild(
      h(
        'div',
        { className: 'field' },
        h(
          'div',
          { style: { display: 'flex', justifyContent: 'space-between' } },
          h('span', { className: 'app-label' }, `Total size (${bytes(totalBytes)} / 25.0 MB)`),
          h('span', { className: 'app-label' }, `${pct}%`)
        ),
        h(
          'div',
          { className: 'size-bar' },
          h('div', {
            className: overLimit
              ? 'size-bar__fill is-bad'
              : warnLimit
                ? 'size-bar__fill is-warn'
                : 'size-bar__fill',
            style: { width: `${pct}%` },
          })
        )
      )
    );

    if (overLimit) {
      errorBox.textContent = STRINGS.seal.step2.limitError;
      errorBox.hidden = false;
    } else if (state.files.length === 0 && errorBox.dataset.forced === '1') {
      errorBox.textContent = 'Select at least one file to encrypt.';
      errorBox.hidden = false;
    } else {
      errorBox.hidden = true;
    }

    tableMount.innerHTML = '';
    if (!state.files.length) return;

    tableMount.appendChild(
      Table({
        columns: [
          { key: 'name', label: 'File' },
          { key: 'size', label: 'Size', render: (f) => bytes(f.size) },
          { key: 'type', label: 'Type', render: (f) => f.type || 'binary' },
          {
            key: 'hash',
            label: 'SHA-256',
            render: (f) => {
              const hash = fileHashes.get(f);
              if (!hash || hash === 'hashing') {
                return h(
                  'span',
                  { className: 'btn__loader', 'aria-label': 'Hashing' },
                  h('span', { className: 'btn__sq' }),
                  h('span', { className: 'btn__sq' }),
                  h('span', { className: 'btn__sq' })
                );
              }
              return h(
                'div',
                { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
                h('span', { style: { fontFamily: 'var(--f-mono)', fontSize: '0.74rem' } }, shortId(hash)),
                CopyButton({ text: hash })
              );
            },
          },
          {
            key: 'remove',
            label: '',
            render: (f) =>
              Button({
                label: 'Remove',
                variant: 'ghost',
                size: 'sm',
                onClick: () => {
                  state.files = state.files.filter((x) => x !== f);
                  renderFilesList();
                  onMutate({ rerenderStep: false });
                },
              }),
          },
        ],
        rows: state.files,
      })
    );
  };

  const folderInput = h('input', {
    type: 'file',
    className: 'sr-only',
    multiple: true,
    webkitdirectory: true,
    onChange: (e) => {
      if (e.target.files?.length) addFiles(Array.from(e.target.files));
    },
  });

  const dropzone = FileDropZone({
    label: STRINGS.seal.step2.dropLabel,
    helper: STRINGS.seal.step2.dropHint,
    onFiles: addFiles,
  });

  computeHashes();
  renderFilesList();

  const el = h(
    'div',
    { className: 'seal-step-card' },
    state.restoredWithoutFiles
      ? h('div', { className: 'mono-note', style: { borderColor: 'var(--warn)', color: 'var(--warn)' } }, STRINGS.seal.step2.restoreHint)
      : null,
    dropzone,
    h(
      'div',
      { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' } },
      h(
        'div',
        null,
        folderInput,
        Button({
          label: STRINGS.seal.step2.browseFolderBtn,
          variant: 'secondary',
          size: 'sm',
          iconName: 'file',
          onClick: () => folderInput.click(),
        })
      )
    ),
    sizeMount,
    errorBox,
    tableMount,
    h('div', { className: 'mono-note' }, STRINGS.seal.step2.note)
  );

  return {
    el,
    validateAndFocus() {
      const totalBytes = state.files.reduce((acc, f) => acc + (Number(f.size) || 0), 0);
      if (state.files.length === 0) {
        errorBox.dataset.forced = '1';
        renderFilesList();
        dropzone.focus();
        return false;
      }
      if (totalBytes > MAX_CAPSULE_BYTES) {
        renderFilesList();
        dropzone.focus();
        return false;
      }
      return true;
    },
  };
}

export function renderStep3({ state, onMutate }) {
  const paramsMount = h('div', null);
  const previewCode = h('div', { className: 'code-block' });
  const hashCode = h('span', { style: { fontFamily: 'var(--f-mono)', fontSize: '0.74rem' } }, '…');
  let activeValidateFn = () => true;
  let activeFocusEl = null;

  const updatePreview = () => {
    state.rule.summary = buildRuleSummary(state.rule);
    const canon = canonicalJSON(state.rule);
    previewCode.textContent = canon;
    hashCode.textContent = computeRuleHash(state.rule);
  };

  const renderParams = () => {
    paramsMount.innerHTML = '';
    const t = state.rule.type;
    const p = state.rule.params;

    if (t === 'tests-fail') {
      const f = TextField({
        label: 'Test path',
        value: p.path ?? '/tests/invariants',
        placeholder: '/tests/invariants',
        validate: (v) => (!v.trim() ? 'Test path is required.' : null),
        onInput: (v) => {
          p.path = v;
          updatePreview();
          onMutate({ rerenderStep: false });
        },
      });
      activeValidateFn = f.validateNow;
      activeFocusEl = f.input;
      paramsMount.appendChild(f.el);
    } else if (t === 'output-match') {
      const f = TextArea({
        label: 'Expected output',
        value: p.expected ?? '',
        placeholder: 'Exact stdout or SHA-256 vector…',
        validate: (v) => (!v.trim() ? 'Expected output is required.' : null),
        onInput: (v) => {
          p.expected = v;
          updatePreview();
          onMutate({ rerenderStep: false });
        },
      });
      f.input.style.fontFamily = 'var(--f-mono)';
      activeValidateFn = f.validateNow;
      activeFocusEl = f.input;
      paramsMount.appendChild(f.el);
    } else if (t === 'score-above') {
      const fMetric = TextField({
        label: 'Metric name',
        value: p.metric ?? 'Safety refusal',
        placeholder: 'e.g. Accuracy',
        validate: (v) => (!v.trim() ? 'Metric name is required.' : null),
        onInput: (v) => {
          p.metric = v;
          updatePreview();
          onMutate({ rerenderStep: false });
        },
      });
      const fThr = TextField({
        label: 'Threshold (0–100)',
        type: 'number',
        value: p.threshold ?? 90,
        validate: (v) => {
          const n = Number(v);
          if (v === '' || Number.isNaN(n) || n < 0 || n > 100) return 'Enter a threshold between 0 and 100.';
          return null;
        },
        onInput: (v) => {
          p.threshold = v === '' ? '' : Number(v);
          updatePreview();
          onMutate({ rerenderStep: false });
        },
      });
      activeValidateFn = () => {
        const a = fMetric.validateNow();
        const b = fThr.validateNow();
        activeFocusEl = !a ? fMetric.input : fThr.input;
        return a && b;
      };
      paramsMount.appendChild(h('div', { className: 'kind-grid' }, fMetric.el, fThr.el));
    } else if (t === 'exploit-succeeds') {
      const f = TextField({
        label: 'Target condition',
        value: p.condition ?? '',
        placeholder: 'e.g. attacker balance increases',
        validate: (v) => (!v.trim() ? 'Target condition is required.' : null),
        onInput: (v) => {
          p.condition = v;
          updatePreview();
          onMutate({ rerenderStep: false });
        },
      });
      activeValidateFn = f.validateNow;
      activeFocusEl = f.input;
      paramsMount.appendChild(f.el);
    }
  };

  const ruleGrid = h('div', { className: 'kind-grid', role: 'radiogroup', 'aria-label': 'Rule type' });
  const renderRuleCards = () => {
    ruleGrid.innerHTML = '';
    for (const rt of STRINGS.seal.step3.ruleTypes) {
      const active = state.rule.type === rt.value;
      ruleGrid.appendChild(
        h(
          'button',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': active ? 'true' : 'false',
            className: active ? 'radio-card is-selected' : 'radio-card',
            onClick: () => {
              state.rule.type = rt.value;
              if (rt.value === 'tests-fail' && !state.rule.params.path) {
                state.rule.params.path = '/tests/invariants';
              }
              if (rt.value === 'score-above' && state.rule.params.threshold === null) {
                state.rule.params.metric = 'Accuracy';
                state.rule.params.threshold = 90;
              }
              renderRuleCards();
              renderParams();
              updatePreview();
              onMutate({ rerenderStep: false });
            },
          },
          h('div', null, h('strong', null, rt.label), h('p', { className: 'field__helper' }, rt.desc))
        )
      );
    }
  };

  const runsValEl = h('span', { style: { fontFamily: 'var(--f-mono)', minWidth: '28px', textAlign: 'center' } }, String(state.rule.runsRequired));
  const runsStepper = h(
    'div',
    { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
    Button({
      label: '−',
      variant: 'secondary',
      size: 'sm',
      onClick: () => {
        if (state.rule.runsRequired > 1) {
          state.rule.runsRequired -= 1;
          runsValEl.textContent = String(state.rule.runsRequired);
          updatePreview();
          onMutate({ rerenderStep: false });
        }
      },
    }),
    runsValEl,
    Button({
      label: '+',
      variant: 'secondary',
      size: 'sm',
      onClick: () => {
        if (state.rule.runsRequired < 3) {
          state.rule.runsRequired += 1;
          runsValEl.textContent = String(state.rule.runsRequired);
          updatePreview();
          onMutate({ rerenderStep: false });
        }
      },
    })
  );

  renderRuleCards();
  renderParams();
  updatePreview();

  const el = h(
    'div',
    { className: 'seal-step-card' },
    h('div', { className: 'field' }, h('span', { className: 'app-label' }, 'Success rule type'), ruleGrid),
    paramsMount,
    h(
      'div',
      { className: 'field' },
      h('span', { className: 'app-label' }, STRINGS.seal.step3.runsLabel),
      runsStepper,
      h('span', { className: 'field__helper' }, STRINGS.seal.step3.runsHelper)
    ),
    h(
      'div',
      { className: 'field' },
      h(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
        h('span', { className: 'app-label' }, STRINGS.seal.step3.previewTitle),
        CopyButton({ text: () => previewCode.textContent })
      ),
      previewCode,
      h(
        'div',
        { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
        h('span', { className: 'app-label' }, 'ruleHash (keccak256):'),
        hashCode
      )
    )
  );

  return {
    el,
    validateAndFocus() {
      const ok = activeValidateFn();
      if (!ok && activeFocusEl) activeFocusEl.focus();
      return ok;
    },
  };
}

export function renderStep4({ state, runners, onRefreshRunners, onMutate }) {
  const chooseWrap = h('div', null);
  const modeWrap = h('div', { className: 'kind-grid', role: 'radiogroup', 'aria-label': 'Runner mode' });
  let query = '';
  const myAddr = String(store.get('wallet')?.address || '').toLowerCase();

  const modes = [
    { value: 'auto', label: 'Open: let runners apply', desc: 'Seal open on-chain so any registered runner can apply.' },
    { value: 'choose', label: 'Choose a runner', desc: 'Assign a registered runner address upfront.' },
  ];

  const renderModes = () => {
    modeWrap.innerHTML = '';
    for (const m of modes) {
      const active = state.runnerMode === m.value;
      modeWrap.appendChild(
        h(
          'button',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': active ? 'true' : 'false',
            className: active ? 'radio-card is-selected' : 'radio-card',
            onClick: () => {
              state.runnerMode = m.value;
              if (m.value === 'auto') state.runnerId = null;
              renderModes();
              renderRunnerPicker();
              onMutate({ rerenderStep: false });
            },
          },
          h('div', null, h('strong', null, m.label), h('p', { className: 'field__helper' }, m.desc))
        )
      );
    }
  };

  const renderRunnerPicker = () => {
    chooseWrap.innerHTML = '';
    if (state.runnerMode !== 'choose') return;

    const searchField = TextField({
      label: 'Filter registered runners',
      value: query,
      placeholder: 'Search handle or address…',
      onInput: (v) => {
        query = v;
        renderList();
      },
    });

    const listEl = h('div', { className: 'runner-pick-list', style: { marginTop: '12px' } });

    const renderList = () => {
      listEl.innerHTML = '';
      const q = query.trim().toLowerCase();
      const filtered = (runners || []).filter((r) => {
        if (String(r.address).toLowerCase() === myAddr) return false;
        if (!q) return true;
        return (
          String(r.handle || '').toLowerCase().includes(q) ||
          String(r.address || '').toLowerCase().includes(q)
        );
      });

      if (!filtered.length) {
        listEl.appendChild(h('p', { className: 'field__helper' }, STRINGS.seal.step4.noRunners));
        return;
      }

      for (const r of filtered) {
        const selected = String(state.runnerId || '').toLowerCase() === String(r.address).toLowerCase();

        const saveToggle = ToggleField({
          label: r.savedByMe ? 'Saved' : 'Save',
          checked: Boolean(r.savedByMe),
          onChange: async () => {
            await api.toggleApproveRunner(r.address);
            runners = await onRefreshRunners();
            renderList();
            onMutate({ rerenderStep: false });
          },
        });

        const row = h(
          'div',
          {
            className: selected ? 'runner-pick is-selected' : 'runner-pick',
          },
          h('span', {
            style: {
              width: '8px',
              height: '8px',
              backgroundColor: selected ? 'var(--signal)' : 'var(--teal)',
              display: 'inline-block',
            },
          }),
          h(
            'button',
            {
              type: 'button',
              style: { textAlign: 'left', minWidth: 0 },
              onClick: () => {
                state.runnerId = r.address;
                renderList();
                onMutate({ rerenderStep: false });
              },
            },
            h('div', { style: { fontWeight: '600' } }, `${r.handle} · ${shortAddr(r.address)}`),
            h(
              'div',
              { className: 'field__helper' },
              `${r.stats?.runs ?? 0} runs · ${Math.round((r.stats?.passRate || 0) * 100)}% pass · ${eth(r.stats?.earnedWei ?? 0n)} earned`
            )
          ),
          saveToggle.el
        );

        listEl.appendChild(row);
      }
    };

    renderList();
    chooseWrap.appendChild(h('div', null, searchField.el, listEl));
  };

  renderModes();
  renderRunnerPicker();

  const el = h(
    'div',
    { className: 'seal-step-card' },
    modeWrap,
    chooseWrap,
    h('div', { className: 'mono-note' }, 'After sealing, export your encrypted capsule package and send it privately to the assigned runner.')
  );

  return {
    el,
    validateAndFocus() {
      if (state.runnerMode === 'choose' && !state.runnerId) {
        toast('Select a registered runner or switch to Open: let runners apply.', { variant: 'warn' });
        return false;
      }
      return true;
    },
  };
}

export function renderStep5({ state, walletBalanceWei, protocol, onMutate, onSealClick }) {
  const breakdownMount = h('div', null);
  const ackError = h('div', { className: 'field__error', hidden: true }, 'Please acknowledge the settlement terms.');

  const capWei = protocol?.bountyCap ?? null;
  const maxStandard = protocol?.maxBounty ?? null;
  const studioCap = protocol?.studioMaxBounty ?? null;
  const feeBps = protocol?.feeBps ?? 250;

  let helperText = 'Minimum 0.001 ETH locked in on-chain escrow.';
  if (capWei !== null) {
    helperText = `Your cap: ${eth(capWei)}`;
    if (studioCap && maxStandard && capWei <= maxStandard && studioCap > capWei) {
      helperText += ` (or ${eth(studioCap)} with Studio in Settings)`;
    }
  }

  const bountyField = TextField({
    label: STRINGS.seal.step5.bountyLabel,
    type: 'text',
    value: state.bountyEth,
    placeholder: '0.01',
    helper: helperText,
    validate: (v) => {
      const s = String(v ?? '').trim();
      if (!s) return 'Enter a bounty amount in ETH.';
      const wei = ethToWei(s);
      if (wei === null) return 'Enter a valid ETH amount (up to 18 decimals).';
      if (wei < MIN_BOUNTY_WEI) return 'Minimum bounty is 0.001 ETH.';
      if (capWei && wei > capWei) {
        return `Bounty is above your current cap of ${eth(capWei)}.`;
      }
      return null;
    },
    onInput: (v) => {
      state.bountyEth = v;
      renderBreakdown();
      onMutate({ rerenderStep: false });
    },
  });
  bountyField.input.inputMode = 'decimal';

  const chips = h(
    'div',
    { className: 'chip-row' },
    STRINGS.seal.step5.chips.map((amt) =>
      Button({
        label: `${amt} ETH`,
        variant: String(state.bountyEth).trim() === amt ? 'primary' : 'secondary',
        size: 'sm',
        onClick: () => {
          state.bountyEth = amt;
          bountyField.setValue(amt);
          renderBreakdown();
          onMutate({ rerenderStep: false });
        },
      })
    )
  );

  const ackInput = h('input', {
    type: 'checkbox',
    checked: state.ackChecked,
    onChange: (e) => {
      state.ackChecked = e.target.checked;
      if (state.ackChecked) ackError.hidden = true;
      onMutate({ rerenderStep: false });
    },
  });

  let estGasSeq = 0;
  const gasValEl = h('span', null, 'Estimating…');
  const feeValEl = h('span', null, '—');
  const totalValEl = h('strong', { style: { color: 'var(--signal)' } }, '—');
  const afterValEl = h('span', null, '—');

  const refreshChainQuoteAndGas = async (bountyWei) => {
    const mySeq = ++estGasSeq;
    const availWei = typeof walletBalanceWei === 'bigint' ? walletBalanceWei : 0n;
    const wallet = store.get('wallet');
    if (!isEscrowConfigured() || bountyWei < MIN_BOUNTY_WEI || !wallet?.address) {
      gasValEl.textContent = '—';
      return;
    }
    try {
      const q = await quote(bountyWei);
      if (mySeq !== estGasSeq) return;
      feeValEl.textContent = eth(q.fee);
      totalValEl.textContent = eth(q.total);
      const afterWei = availWei - q.total;
      afterValEl.textContent = afterWei < 0n ? `-${eth(-afterWei)}` : eth(afterWei);
      afterValEl.style.color = afterWei < 0n ? 'var(--bad)' : 'var(--ok)';

      const zeroBytes = `0x${'11'.repeat(32)}`;
      const dummyId = computeCapsuleId(wallet.address, '22'.repeat(32), 1);
      const runnerAddr = state.runnerMode === 'choose' && state.runnerId
        ? state.runnerId
        : '0x0000000000000000000000000000000000000000';
      const deadline = Math.floor(Date.now() / 1000) + (Number(state.deadlineHours) || 48) * 3600;
      const est = await estimateWriteGas({
        functionName: 'createCapsule',
        args: [dummyId, bountyWei, BigInt(deadline), zeroBytes, zeroBytes, runnerAddr],
        value: q.total,
      });
      if (mySeq !== estGasSeq) return;
      gasValEl.textContent = `~${eth(est.gasCostWei)}`;
    } catch {
      if (mySeq !== estGasSeq) return;
      gasValEl.textContent = 'Estimated at confirm';
    }
  };

  const renderBreakdown = () => {
    const bountyWei = parseBountyWei(state.bountyEth);
    const feeWei = computeFeeWei(bountyWei, feeBps);
    const totalWei = bountyWei + feeWei;
    const availWei = typeof walletBalanceWei === 'bigint' ? walletBalanceWei : 0n;
    const afterWei = availWei - totalWei;
    const insufficient = afterWei < 0n;
    const overCap = Boolean(capWei && bountyWei > capWei);
    const feePct = (Number(feeBps || 0) / 100).toFixed(2).replace(/\.?0+$/, '');

    feeValEl.textContent = eth(feeWei);
    totalValEl.textContent = eth(totalWei);
    afterValEl.textContent = insufficient ? `-${eth(-afterWei)}` : eth(afterWei);
    afterValEl.style.color = insufficient ? 'var(--bad)' : 'var(--ok)';

    breakdownMount.innerHTML = '';
    breakdownMount.appendChild(
      h(
        'div',
        { className: 'summary-rows', style: { background: 'var(--panel-2)', padding: '14px', border: '1px solid var(--line)' } },
        h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Bounty'), h('span', null, eth(bountyWei))),
        h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, `Protocol fee (${feePct}%)`), feeValEl),
        h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Total to lock'), totalValEl),
        h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Estimated gas'), gasValEl),
        h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Available balance'), h('span', null, eth(availWei))),
        h('div', { className: 'summary-row' }, h('span', { className: 'app-label' }, 'Balance after'), afterValEl),
        overCap
          ? h('div', { className: 'field__error', style: { paddingTop: '8px' } }, `Bounty exceeds your current cap of ${eth(capWei)}.`)
          : null,
        insufficient
          ? h('div', { className: 'field__error', style: { paddingTop: '8px' } }, STRINGS.seal.step5.insufficientMsg)
          : null
      )
    );

    refreshChainQuoteAndGas(bountyWei);
  };

  renderBreakdown();

  const wallet = store.get('wallet');
  const wrongNetwork = wallet?.chainId && wallet.chainId !== NETWORK.id;
  const isPaused = Boolean(protocol?.paused);
  const mismatch = isTreasuryMismatch();

  const treasuryNote = h(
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
    ') only on PASS.'
  );

  const networkGate = wrongNetwork
    ? h(
        'div',
        { className: 'mono-note', style: { borderColor: 'var(--warn)', color: 'var(--warn)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' } },
        h('span', null, `${STRINGS.topbar.wrongNetworkPrefix} ${NETWORK.name}.`),
        Button({
          label: STRINGS.topbar.switchNetworkBtn,
          variant: 'secondary',
          size: 'sm',
          onClick: () => switchToTargetNetwork(),
        })
      )
    : null;

  const blockNotice = isPaused
    ? h('div', { className: 'mono-note', style: { borderColor: 'var(--bad)', color: 'var(--bad)' } }, 'The escrow contract is currently paused.')
    : mismatch
      ? h('div', { className: 'mono-note', style: { borderColor: 'var(--bad)', color: 'var(--bad)' } }, 'Contract treasury mismatch — do not use.')
      : null;

  const sealBtn = Button({
    label: STRINGS.seal.step5.submitBtn,
    variant: 'primary',
    size: 'lg',
    iconName: 'lock',
    disabled: Boolean(wrongNetwork || isPaused || mismatch),
    onClick: () => {
      const okBounty = bountyField.validateNow();
      if (!okBounty) {
        bountyField.input.focus();
        return;
      }
      if (!state.ackChecked) {
        ackError.hidden = false;
        ackInput.focus();
        return;
      }
      if (store.get('wallet')?.chainId !== NETWORK.id) {
        toast(`${STRINGS.topbar.wrongNetworkPrefix} ${NETWORK.name}.`, { variant: 'warn' });
        return;
      }
      const bountyWei = parseBountyWei(state.bountyEth);
      const totalWei = bountyWei + computeFeeWei(bountyWei, feeBps);
      const availWei = typeof walletBalanceWei === 'bigint' ? walletBalanceWei : 0n;
      if (availWei < totalWei) {
        toast(STRINGS.seal.step5.insufficientMsg, { variant: 'bad' });
        return;
      }
      onSealClick();
    },
  });

  const el = h(
    'div',
    { className: 'seal-step-card' },
    bountyField.el,
    chips,
    breakdownMount,
    treasuryNote,
    networkGate,
    blockNotice,
    h(
      'label',
      { className: 'seal-check-label' },
      ackInput,
      h('span', { style: { fontSize: '0.88rem' } }, STRINGS.seal.step5.ackLabel)
    ),
    ackError,
    sealBtn
  );

  return {
    el,
    validateAndFocus() {
      const ok = bountyField.validateNow();
      if (!ok) {
        bountyField.input.focus();
        return false;
      }
      if (!state.ackChecked) {
        ackError.hidden = false;
        ackInput.focus();
        return false;
      }
      return true;
    },
  };
}
