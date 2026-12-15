async function writeClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function initCopyButtons() {
  const buttons = document.querySelectorAll('[data-copy-btn]');
  for (const btn of buttons) {
    const labelEl = btn.querySelector('[data-copy-label]') || btn;
    const defaultLabel = btn.dataset.copyDefault || labelEl.textContent;
    const copiedLabel = btn.dataset.copyCopied || 'Copied';
    let timer = 0;

    btn.addEventListener('click', async () => {
      const targetId = btn.dataset.copyTarget;
      const targetEl = targetId ? document.getElementById(targetId) : null;
      const text = btn.dataset.copyValue ?? (targetEl ? targetEl.value ?? targetEl.textContent : '');
      if (!text) return;

      await writeClipboard(text);

      clearTimeout(timer);
      labelEl.textContent = copiedLabel;
      btn.classList.add('is-copied');
      timer = setTimeout(() => {
        labelEl.textContent = defaultLabel;
        btn.classList.remove('is-copied');
        if (btn.dataset.scrambleOriginal !== undefined) {
          btn.dataset.scrambleOriginal = defaultLabel;
        }
      }, 1600);
    });
  }
}
