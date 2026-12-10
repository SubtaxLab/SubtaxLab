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
    const defaultLabel = btn.dataset.copyDefault || btn.textContent;
    const copiedLabel = btn.dataset.copyCopied || 'Copied';
    let timer = 0;

    btn.addEventListener('click', async () => {
      const targetId = btn.dataset.copyTarget;
      const targetEl = targetId ? document.getElementById(targetId) : null;
      const text = btn.dataset.copyValue ?? (targetEl ? targetEl.value ?? targetEl.textContent : '');
      if (!text) return;

      await writeClipboard(text);

      clearTimeout(timer);
      btn.textContent = copiedLabel;
      timer = setTimeout(() => {
        btn.textContent = defaultLabel;
        btn.dataset.scrambleOriginal = defaultLabel;
      }, 1600);
    });
  }
}
