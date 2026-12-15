import { CONTENT, TOKEN_CA } from '../content.js';
import { onScrollChange, stopScroll, startScroll, scrollToTarget } from '../core/scroll.js';
import { logoSVG } from '../shared/logo.js';
import { socialLinksHTML } from '../shared/socials.js';
import { prepareSplitText, triggerSplit } from './reveal.js';

export function initNav() {
  const header = document.getElementById('site-header');
  if (!header) return;

  const linksMarkup = CONTENT.nav.links
    .map(
      (link) =>
        `<a class="mono nav__link" href="${link.href}" data-scramble="hover">${link.label}</a>`
    )
    .join('');

  const mobileLinksMarkup = CONTENT.nav.links
    .map(
      (link) =>
        `<li><a class="mobile-nav__link" href="${link.href}" data-split="manual">${link.label}</a></li>`
    )
    .join('');

  const shortCA = `${TOKEN_CA.slice(0, 6)}…${TOKEN_CA.slice(-4)}`;
  const caButtonHTML = (extraClass = '') => `
    <button type="button"
            class="mono nav__ca ${extraClass}"
            data-copy-btn
            data-copy-value="${TOKEN_CA}"
            data-copy-default="CA: ${shortCA}"
            data-copy-copied="COPIED ✓"
            title="Copy Contract Address: ${TOKEN_CA}"
            aria-label="Copy Contract Address ${TOKEN_CA}">
      <svg class="nav__ca-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">
        <rect x="9" y="9" width="11" height="11"/>
        <path d="M5 15H4V4h11v1"/>
      </svg>
      <span data-copy-label>CA: ${shortCA}</span>
    </button>`;

  header.innerHTML = `
    <nav class="nav" aria-label="Primary navigation">
      <a class="nav__brand" href="#hero">
        <span class="nav__brand-mark">${logoSVG('nav', 'brand')}</span>
        <span>${CONTENT.nav.brand}</span>
      </a>
      <div class="nav__links">${linksMarkup}</div>
      <div class="nav__actions">
        ${caButtonHTML()}
        ${socialLinksHTML('nav__socials')}
        <a class="mono nav__cta" href="${CONTENT.nav.ctaHref}" data-scramble="hover">${CONTENT.nav.cta}</a>
        <button type="button" class="mono nav__menu-btn" aria-expanded="false" aria-controls="mobile-nav-overlay">${CONTENT.nav.menuOpen}</button>
      </div>
    </nav>
    <div id="mobile-nav-overlay" class="mobile-nav" aria-hidden="true">
      <div class="mobile-nav__top">
        <span class="mono">${CONTENT.nav.brand}</span>
        <button type="button" class="mono mobile-nav__close">${CONTENT.nav.menuClose}</button>
      </div>
      <ul class="mobile-nav__list">${mobileLinksMarkup}</ul>
      <div class="mobile-nav__bottom">
        <div class="mobile-nav__cta-group">
          <a class="mono mobile-nav__cta" href="${CONTENT.nav.ctaHref}">${CONTENT.nav.cta}</a>
          ${caButtonHTML('mobile-nav__ca')}
        </div>
        ${socialLinksHTML()}
      </div>
    </div>
  `;

  const navEl = header.querySelector('.nav');
  const openBtn = header.querySelector('.nav__menu-btn');
  const closeBtn = header.querySelector('.mobile-nav__close');
  const overlay = header.querySelector('#mobile-nav-overlay');
  const mobileLinks = overlay.querySelectorAll('.mobile-nav__link');
  const mobileCta = overlay.querySelector('.mobile-nav__cta');

  mobileLinks.forEach((link) => prepareSplitText(link));

  let lastScroll = 0;
  onScrollChange(({ scroll }) => {
    if (overlay.classList.contains('is-open')) return;
    if (scroll > 120 && scroll > lastScroll + 4) {
      navEl.classList.add('is-hidden');
    } else if (scroll < lastScroll - 4 || scroll <= 120) {
      navEl.classList.remove('is-hidden');
    }
    lastScroll = scroll;
  });

  const openMenu = () => {
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    openBtn.setAttribute('aria-expanded', 'true');
    stopScroll();
    mobileLinks.forEach((link, idx) => {
      link.classList.remove('is-split-visible');
      setTimeout(() => triggerSplit(link), idx * 55 + 40);
    });
    closeBtn.focus();
  };

  const closeMenu = () => {
    if (!overlay.classList.contains('is-open')) return;
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    openBtn.setAttribute('aria-expanded', 'false');
    startScroll();
    openBtn.focus();
  };

  openBtn.addEventListener('click', openMenu);
  closeBtn.addEventListener('click', closeMenu);

  overlay.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const targetHref = link.getAttribute('href');
      closeMenu();
      scrollToTarget(targetHref);
    });
  });

  if (mobileCta) {
    mobileCta.addEventListener('click', () => closeMenu());
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && overlay.classList.contains('is-open')) {
      closeMenu();
    }
  });
}
