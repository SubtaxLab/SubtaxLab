import { h } from './dom.js';
import { icon } from './icons.js';

let fieldUid = 0;

function createFieldController({ label, helper, validate, inputEl }) {
  const id = `app-field-${++fieldUid}`;
  const errorId = `${id}-error`;
  const helperId = `${id}-helper`;
  inputEl.id = id;

  let touched = false;
  let forceShowError = false;

  const errorEl = h('div', { id: errorId, className: 'field__error', hidden: true });
  const helperEl = helper ? h('div', { id: helperId, className: 'field__helper' }, helper) : null;

  const root = h(
    'div',
    { className: 'field' },
    label ? h('label', { htmlFor: id, className: 'app-label' }, label) : null,
    inputEl,
    helperEl,
    errorEl
  );

  const syncDescribedBy = (showError) => {
    const ids = [];
    if (helperEl) ids.push(helperId);
    if (showError) ids.push(errorId);
    if (ids.length) inputEl.setAttribute('aria-describedby', ids.join(' '));
    else inputEl.removeAttribute('aria-describedby');
  };
  syncDescribedBy(false);

  const runValidation = () => {
    const msg = validate ? validate(inputEl.value) : null;
    const show = Boolean(msg) && (touched || forceShowError);
    root.classList.toggle('has-error', show);
    errorEl.textContent = show ? msg : '';
    errorEl.hidden = !show;
    inputEl.setAttribute('aria-invalid', show ? 'true' : 'false');
    syncDescribedBy(show);
    return !msg;
  };

  inputEl.addEventListener('blur', () => {
    touched = true;
    runValidation();
  });

  inputEl.addEventListener('input', () => {
    if (touched || forceShowError) runValidation();
  });

  inputEl.addEventListener('change', () => {
    touched = true;
    runValidation();
  });

  return {
    el: root,
    input: inputEl,
    validateNow() {
      forceShowError = true;
      return runValidation();
    },
    getValue: () => inputEl.value,
    setValue: (val) => {
      inputEl.value = val;
      if (touched || forceShowError) runValidation();
    },
  };
}

export function TextField({
  label,
  type = 'text',
  value = '',
  placeholder = '',
  helper = '',
  validate = null,
  onInput = null,
}) {
  const inputEl = h('input', {
    type,
    className: 'field__input',
    value,
    placeholder,
    onInput: onInput ? (e) => onInput(e.target.value) : null,
  });
  return createFieldController({ label, helper, validate, inputEl });
}

export function TextArea({
  label,
  value = '',
  placeholder = '',
  helper = '',
  rows = 3,
  validate = null,
  onInput = null,
}) {
  const inputEl = h('textarea', {
    className: 'field__textarea',
    rows,
    placeholder,
    onInput: (e) => {
      inputEl.style.height = 'auto';
      inputEl.style.height = `${inputEl.scrollHeight}px`;
      onInput?.(e.target.value);
    },
  });
  inputEl.value = value;
  return createFieldController({ label, helper, validate, inputEl });
}

export function SelectField({ label, options = [], value = '', helper = '', validate = null, onChange = null }) {
  const inputEl = h(
    'select',
    {
      className: 'field__select',
      onChange: onChange ? (e) => onChange(e.target.value) : null,
    },
    options.map((opt) =>
      h('option', { value: opt.value, selected: opt.value === value }, opt.label)
    )
  );
  return createFieldController({ label, helper, validate, inputEl });
}

export function ToggleField({ label, checked = false, onChange = null }) {
  const inputEl = h('input', {
    type: 'checkbox',
    className: 'sr-only toggle__input',
    checked,
    onChange: (e) => onChange?.(e.target.checked),
  });

  const el = h(
    'label',
    { className: 'toggle' },
    inputEl,
    h('span', { className: 'toggle__track', 'aria-hidden': 'true' }, h('span', { className: 'toggle__knob' })),
    h('span', null, label)
  );

  return {
    el,
    input: inputEl,
    isChecked: () => inputEl.checked,
  };
}

export function RadioCards({ options = [], value = null, onChange = null }) {
  let selected = value ?? options[0]?.value;
  const wrap = h('div', { className: 'radio-cards', role: 'radiogroup' });

  const render = () => {
    wrap.innerHTML = '';
    for (const opt of options) {
      const isSelected = opt.value === selected;
      wrap.appendChild(
        h(
          'button',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': isSelected ? 'true' : 'false',
            className: isSelected ? 'radio-card is-selected' : 'radio-card',
            onClick: () => {
              selected = opt.value;
              render();
              onChange?.(selected);
            },
          },
          h('div', null, h('strong', null, opt.label), opt.desc ? h('p', { className: 'field__helper' }, opt.desc) : null),
          opt.meta ? h('span', { className: 'app-label' }, opt.meta) : null
        )
      );
    }
  };

  render();
  return { el: wrap, getValue: () => selected };
}

export function FileDropZone({ label, helper = '', accept = '', onFiles = null }) {
  const fileInput = h('input', {
    type: 'file',
    className: 'sr-only',
    accept: accept || null,
    onChange: (e) => {
      if (e.target.files?.length) onFiles?.(Array.from(e.target.files));
    },
  });

  const zone = h(
    'div',
    {
      className: 'dropzone',
      tabIndex: 0,
      role: 'button',
      onClick: () => fileInput.click(),
      onKeyDown: (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          fileInput.click();
        }
      },
      onDragOver: (e) => {
        e.preventDefault();
        zone.classList.add('is-dragover');
      },
      onDragLeave: () => {
        zone.classList.remove('is-dragover');
      },
      onDrop: (e) => {
        e.preventDefault();
        zone.classList.remove('is-dragover');
        if (e.dataTransfer?.files?.length) {
          onFiles?.(Array.from(e.dataTransfer.files));
        }
      },
    },
    fileInput,
    icon('upload', 20),
    h('div', { style: { marginTop: '8px' } }, label),
    helper ? h('div', { className: 'field__helper', style: { marginTop: '4px' } }, helper) : null
  );

  return zone;
}
