import { STRINGS } from '../content/strings.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { toast } from './toast.js';

export async function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(String(text));
      return true;
    } catch {
      // Fallback
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = String(text);
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function CopyButton({ text, label = STRINGS.common.copy, toastMsg = null }) {
  let timer = 0;
  const labelNode = document.createTextNode(label);
  const btn = h(
    'button',
    {
      type: 'button',
      className: 'btn btn--secondary btn--sm',
      onClick: async (e) => {
        e.stopPropagation();
        const ok = await copyText(text);
        if (!ok) return;
        clearTimeout(timer);
        labelNode.textContent = STRINGS.common.copied;
        if (toastMsg) toast(toastMsg, { variant: 'ok' });
        timer = setTimeout(() => {
          labelNode.textContent = label;
        }, 1600);
      },
    },
    icon('copy', 14),
    labelNode
  );
  return btn;
}
