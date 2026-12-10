import { isReducedMotion } from '../core/env.js';

export function initFaq() {
  const items = document.querySelectorAll('.faq__item');
  for (const details of items) {
    const summary = details.querySelector('.faq__summary');
    const body = details.querySelector('.faq__body');
    if (!summary || !body) continue;

    if (!details.open) {
      body.style.height = '0px';
    }

    let animTimer = 0;

    summary.addEventListener('click', (e) => {
      e.preventDefault();
      clearTimeout(animTimer);

      if (isReducedMotion()) {
        details.open = !details.open;
        body.style.height = details.open ? 'auto' : '0px';
        return;
      }

      if (details.open) {
        const startH = body.scrollHeight;
        body.style.height = `${startH}px`;
        // Force reflow
        body.offsetHeight;
        body.style.height = '0px';
        animTimer = setTimeout(() => {
          details.open = false;
        }, 450);
      } else {
        details.open = true;
        const targetH = body.scrollHeight;
        body.style.height = '0px';
        body.offsetHeight;
        body.style.height = `${targetH}px`;
        animTimer = setTimeout(() => {
          body.style.height = 'auto';
        }, 450);
      }
    });
  }
}
