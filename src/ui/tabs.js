import { CONTENT } from '../content.js';

export function initTabs(onTabChange) {
  const tablist = document.getElementById('lab-tabs');
  const slab = document.getElementById('lab-tabs-slab');
  const textarea = document.getElementById('lab-manifest');
  const copyBtn = document.getElementById('lab-copy-btn');
  if (!tablist || !slab || !textarea) return;

  const buttons = Array.from(tablist.querySelectorAll('[role="tab"]'));
  let activeIndex = 0;

  const positionSlab = (btn) => {
    slab.style.width = `${btn.offsetWidth}px`;
    slab.style.transform = `translateX(${btn.offsetLeft - 4.8}px)`;
    // Compute exact offset relative to padding-left of tablist
    const listStyle = getComputedStyle(tablist);
    const padLeft = parseFloat(listStyle.paddingLeft) || 0;
    slab.style.transform = `translateX(${btn.offsetLeft - padLeft}px)`;
  };

  const selectTab = (idx, focusBtn = false) => {
    activeIndex = (idx + buttons.length) % buttons.length;
    const activeBtn = buttons[activeIndex];
    const tabData = CONTENT.lab.tabs[activeIndex];

    buttons.forEach((btn, i) => {
      const selected = i === activeIndex;
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      btn.setAttribute('tabindex', selected ? '0' : '-1');
    });

    positionSlab(activeBtn);
    textarea.value = tabData.text;
    if (copyBtn) {
      copyBtn.dataset.copyValue = tabData.text;
    }

    if (focusBtn) {
      activeBtn.focus();
    }

    onTabChange?.(tabData);
  };

  buttons.forEach((btn, i) => {
    btn.addEventListener('click', () => selectTab(i, false));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        selectTab(i + 1, true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        selectTab(i - 1, true);
      } else if (e.key === 'Home') {
        e.preventDefault();
        selectTab(0, true);
      } else if (e.key === 'End') {
        e.preventDefault();
        selectTab(buttons.length - 1, true);
      }
    });
  });

  // Initial placement
  requestAnimationFrame(() => positionSlab(buttons[activeIndex]));
  window.addEventListener('resize', () => positionSlab(buttons[activeIndex]), { passive: true });
}
