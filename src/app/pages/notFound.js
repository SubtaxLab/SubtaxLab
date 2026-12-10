import { STRINGS } from '../content/strings.js';
import { navigate } from '../router.js';
import { Button } from '../ui/button.js';
import { h } from '../ui/dom.js';

export function renderNotFoundView(customMessage = null) {
  const hexSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  hexSvg.setAttribute('viewBox', '0 0 100 100');
  hexSvg.setAttribute('class', 'notfound-hex');
  hexSvg.setAttribute('aria-hidden', 'true');
  hexSvg.innerHTML = `<polygon points="50,5 92,28 92,72 50,95 8,72 8,28" fill="none" stroke="currentColor" stroke-width="1.5"/>`;

  return h(
    'div',
    { className: 'notfound-wrap' },
    hexSvg,
    h('h1', { className: 'notfound-code' }, STRINGS.notFoundPage.code),
    h('p', { style: { fontSize: '1.1rem', color: 'var(--silver)' } }, customMessage || STRINGS.notFoundPage.defaultMsg),
    h(
      'div',
      { className: 'page-actions', style: { justifyContent: 'center' } },
      Button({
        label: STRINGS.notFoundPage.dashBtn,
        variant: 'primary',
        onClick: () => navigate('#/dashboard'),
      }),
      Button({
        label: STRINGS.notFoundPage.docsBtn,
        variant: 'secondary',
        onClick: () => navigate('#/docs'),
      })
    )
  );
}

export default {
  title: STRINGS.pages.notFound.title,
  render() {
    return renderNotFoundView();
  },
};
