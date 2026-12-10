import './styles/tokens.css';
import './styles/base.css';
import './styles/type-fx.css';
import './styles/sections.css';

import { CONTENT } from './content.js';
import { isFinePointer, isReducedMotion, onEnvChange } from './core/env.js';
import { lerp } from './core/math.js';
import { measure, remeasureAll } from './core/measure.js';
import { registerPins, updatePins } from './core/pins.js';
import { getScrollState, initScroll, onScrollChange, onTick, scrollToTop } from './core/scroll.js';
import { createTextField } from './field/textField.js';
import { createChoreography } from './three/choreo.js';
import { createStage } from './three/stage.js';
import { createTextures } from './three/textures.js';
import { initCopyButtons } from './ui/copy.js';
import { initCounters } from './ui/counters.js';
import { initFaq } from './ui/faq.js';
import { logoSVG } from './shared/logo.js';
import { socialLinksHTML } from './shared/socials.js';
import { initMarquee } from './ui/marquee.js';
import { initNav } from './ui/nav.js';
import { runPreloader } from './ui/preloader.js';
import { initReveals, triggerHeroSplits } from './ui/reveal.js';
import { initScramble, scrambleText } from './ui/scramble.js';
import { initTabs } from './ui/tabs.js';
import { initWordReveal } from './ui/wordReveal.js';

function renderManifestoSegments(segments) {
  return segments
    .map((seg) => {
      if (seg.type === 'words') {
        return seg.text
          .split(' ')
          .map((w) => `<span class="word-reveal__word">${w}</span>`)
          .join(' ');
      }
      if (seg.type === 'bold') {
        const inner = seg.text
          .split(' ')
          .map((w) => `<span class="word-reveal__word">${w}</span>`)
          .join(' ');
        return `<strong class="manifesto__bold">${inner}</strong>`;
      }
      if (seg.type === 'note') {
        return `<span class="manifesto__note"><span>${seg.top}</span><span>${seg.bottom}</span></span>`;
      }
      if (seg.type === 'rule') {
        const cls = seg.arrow ? 'manifesto__rule manifesto__rule--arrow' : 'manifesto__rule';
        return `<span class="${cls}" aria-hidden="true"></span>`;
      }
      return '';
    })
    .join(' ');
}

function renderMarqueeGroup(isClone = false) {
  const items = CONTENT.marquee
    .map((item, idx) => {
      if (item.type === 'logo') {
        return `<span class="marquee__logo">${logoSVG(`mq-${isClone ? 'b' : 'a'}-${idx}`, 'brand')}</span>`;
      }
      const cls = item.accent ? 'marquee__item fx-serif fx-grad' : 'marquee__item';
      return `<span class="${cls}">${item.value}</span>`;
    })
    .join('');
  return `<div class="marquee__group"${isClone ? ' aria-hidden="true"' : ''}>${items}</div>`;
}

function renderContrastSvgs() {
  const angles = [0, 45, 90, 135, 180, 225, 270, 315];
  const openAgents = angles
    .map((deg) => {
      const rad = (deg * Math.PI) / 180;
      const cx = 200 + Math.cos(rad) * 112;
      const cy = 135 + Math.sin(rad) * 90;
      return `
        <line class="svg-leak-line" x1="200" y1="135" x2="${cx.toFixed(1)}" y2="${cy.toFixed(1)}"
              stroke="#EEF1F4" stroke-opacity="0.38" stroke-width="1.2"/>
        <circle r="2.5" fill="#EEF1F4" fill-opacity="0.8">
          <animateMotion dur="${(1.8 + (deg % 90) * 0.01).toFixed(2)}s" repeatCount="indefinite"
                         path="M200,135 L${cx.toFixed(1)},${cy.toFixed(1)}"/>
        </circle>
        <rect x="${(cx - 8).toFixed(1)}" y="${(cy - 8).toFixed(1)}" width="16" height="16"
              fill="#0E1118" stroke="#EEF1F4" stroke-opacity="0.65" stroke-width="1.2"/>
      `;
    })
    .join('');

  const openSvg = `
    <svg class="contrast-panel__svg" viewBox="0 0 400 270" aria-hidden="true">
      ${openAgents}
      <rect x="164" y="114" width="72" height="42" fill="#07080C" stroke="#EEF1F4" stroke-width="1.5"/>
      <text x="200" y="139" text-anchor="middle" fill="#EEF1F4"
            font-family="JetBrains Mono, monospace" font-size="12" letter-spacing="1.5">${CONTENT.contrast.panels.open.centerLabel}</text>
    </svg>
  `;

  const sealedSvg = `
    <svg class="contrast-panel__svg" viewBox="0 0 400 270" aria-hidden="true">
      <line x1="115" y1="135" x2="215" y2="135" stroke="#2BFFC6" stroke-width="1.8"/>
      <line x1="235" y1="135" x2="318" y2="135" stroke="#17C3A2" stroke-width="1.5"/>
      <circle class="svg-sealed-pulse" cx="115" cy="135" r="3.5" fill="#2BFFC6"/>
      <!-- Hexagon CAPSULE -->
      <polygon points="75,95 115,95 135,135 115,175 75,175 55,135"
               fill="#07080C" stroke="#EEF1F4" stroke-width="1.5"/>
      <!-- Lock glyph -->
      <rect x="88" y="122" width="14" height="11" fill="none" stroke="#2BFFC6" stroke-width="1.3"/>
      <path d="M91,122 V118 A4,4 0 0 1 99,118 V122" fill="none" stroke="#2BFFC6" stroke-width="1.3"/>
      <text x="95" y="152" text-anchor="middle" fill="#EEF1F4"
            font-family="JetBrains Mono, monospace" font-size="9" letter-spacing="1">${CONTENT.contrast.panels.sealed.centerLabel}</text>
      <!-- Single Runner square -->
      <rect x="215" y="123" width="24" height="24" fill="#07080C" stroke="#2BFFC6" stroke-width="1.5"/>
      <!-- Witness diamond -->
      <polygon points="335,113 357,135 335,157 313,135" fill="#07080C" stroke="#17C3A2" stroke-width="1.5"/>
      <text x="335" y="176" text-anchor="middle" fill="#EEF1F4" fill-opacity="0.7"
            font-family="JetBrains Mono, monospace" font-size="9" letter-spacing="1">${CONTENT.contrast.panels.sealed.witnessLabel}</text>
    </svg>
  `;

  return { openSvg, sealedSvg };
}

function buildPage() {
  const main = document.getElementById('main');
  const footer = document.getElementById('site-footer');
  if (!main || !footer) return;

  const { openSvg, sealedSvg } = renderContrastSvgs();

  main.innerHTML = `
    <!-- 6.2 HERO -->
    <section id="hero" class="hero">
      <div id="hero-field" class="text-field" aria-hidden="true"></div>
      <div class="hero__sticky">
        <div class="hero__strip">
          <span class="mono bullet">${CONTENT.hero.strip[0]}</span>
          <span class="mono">${CONTENT.hero.strip[1]}</span>
          <span class="mono"><span class="live-dot" aria-hidden="true"></span>${CONTENT.hero.strip[2]}</span>
        </div>

        <div class="hero__main">
          <h1 class="hero__wordmark" aria-label="${CONTENT.brand}">
            <span class="hero__line1 fx-weight" id="hero-weight" data-split="hero">${CONTENT.hero.wordmarkTop}</span>
            <span class="hero__line2 fx-outline-parent">
              <span class="hero__qualifier fx-serif">${CONTENT.hero.wordmarkQualifier}</span>
              <span class="fx-outline fx-glitch" data-text="${CONTENT.hero.wordmarkBottom}" data-split="hero">${CONTENT.hero.wordmarkBottom}</span>
            </span>
          </h1>

          <div class="hero__copy-col">
            <p class="hero__lede">${CONTENT.hero.lede}</p>
            <div class="hero__actions">
              <a class="mono btn btn--primary" href="${CONTENT.hero.primaryHref}" data-scramble="hover">
                <span>${CONTENT.hero.primaryCta.replace(' ↗', '')}</span>
                <span class="btn__arrow" aria-hidden="true">↗</span>
              </a>
              <a class="mono btn btn--outline" href="${CONTENT.hero.secondaryHref}" data-scramble="hover">${CONTENT.hero.secondaryCta}</a>
            </div>
            <p class="hero__note bullet">${CONTENT.hero.pilotNote}</p>
          </div>
        </div>
      </div>

      <a id="hero-bar" class="hero__bar" href="${CONTENT.hero.bottomBarHref}">
        <span class="hero__bar-arrow" aria-hidden="true">↗</span>
        <span>${CONTENT.hero.bottomBar}</span>
        <span class="hero__bar-arrow" aria-hidden="true">↗</span>
      </a>
    </section>

    <!-- 6.3 MARQUEE -->
    <div class="marquee" aria-label="${CONTENT.tagline}">
      <div class="marquee__track">
        ${renderMarqueeGroup(false)}
        ${renderMarqueeGroup(true)}
      </div>
    </div>

    <!-- 6.4 MANIFESTO -->
    <section id="manifesto" class="section section--light">
      <div class="strip" data-reveal>
        <h2 class="mono bullet">${CONTENT.manifesto.stripLeft}</h2>
        <span class="mono bullet">${CONTENT.manifesto.stripRight}</span>
      </div>

      <p id="manifesto-lede" class="manifesto__lede">
        ${renderManifestoSegments(CONTENT.manifesto.segments)}
      </p>

      <div id="pipeline" class="pipeline" data-reveal>
        ${CONTENT.manifesto.pipeline
          .map(
            (step) => `
          <div class="pipeline__cell${step.highlight ? ' pipeline__cell--highlight' : ''}">
            <div class="pipeline__cell-content">
              <div class="mono">${step.label}</div>
              <p class="pipeline__desc">${step.desc}</p>
            </div>
            <div class="pipeline__hex-fallback" aria-hidden="true"></div>
          </div>
        `
          )
          .join('')}
      </div>

      <div class="stats" data-reveal-group>
        ${CONTENT.manifesto.stats
          .map(
            (stat) => `
          <article class="stat-card" data-reveal>
            <div class="stat-card__num fx-grad"${
              stat.target !== undefined
                ? ` data-counter="${stat.target}" data-counter-pad="${stat.pad}"`
                : ''
            }>${stat.value}</div>
            <p class="mono stat-card__cap">${stat.caption[0]}<br>${stat.caption[1]}</p>
          </article>
        `
          )
          .join('')}
      </div>
    </section>

    <!-- 6.5 THE LAB -->
    <section id="lab" class="lab pin" data-pin="240">
      <div class="pin__inner lab__inner">
        <div id="lab-field" class="text-field" aria-hidden="true"></div>

        <div class="lab__top">
          <h2 class="mono bullet">${CONTENT.lab.stripLeft}</h2>

          <div id="lab-tabs" class="tabs" role="tablist" aria-label="Lab manifest tabs">
            <div id="lab-tabs-slab" class="tabs__slab" aria-hidden="true"></div>
            ${CONTENT.lab.tabs
              .map(
                (tab, i) => `
              <button type="button"
                      class="mono tabs__btn"
                      role="tab"
                      id="tab-${tab.id}"
                      aria-selected="${i === 0 ? 'true' : 'false'}"
                      tabindex="${i === 0 ? '0' : '-1'}">${tab.label}</button>
            `
              )
              .join('')}
          </div>

          <button type="button"
                  id="lab-copy-btn"
                  class="mono lab__copy-btn"
                  data-copy-btn
                  data-copy-target="lab-manifest"
                  data-copy-default="${CONTENT.lab.copyBtn}"
                  data-copy-copied="${CONTENT.lab.copiedBtn}"
                  data-scramble="hover">${CONTENT.lab.copyBtn}</button>
        </div>

        <div class="lab__headline fx-outline-parent">
          <span class="lab__line1">${CONTENT.lab.headlineTop}</span>
          <span id="lab-line2" class="lab__line2">
            <span class="fx-serif">${CONTENT.lab.headlineSerif}</span>
            <span class="fx-outline">${CONTENT.lab.headlineOutline}</span>
          </span>
        </div>

        <div class="lab__bottom-area">
          <div class="lab__manifest-box">
            <label for="lab-manifest" class="mono bullet lab__manifest-label">${CONTENT.lab.manifestLabel}</label>
            <textarea id="lab-manifest" class="lab__textarea" readonly rows="2">${CONTENT.lab.tabs[0].text}</textarea>
          </div>
          <div class="strip strip--plain">
            <span class="mono bullet">${CONTENT.lab.bottomLeft}</span>
            <span class="mono bullet">${CONTENT.lab.bottomRight}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 6.6 OPEN vs SEALED -->
    <section id="contrast" class="section section--ink2">
      <div class="strip" data-reveal>
        <h2 class="mono bullet">${CONTENT.contrast.stripLeft}</h2>
        <span class="mono bullet">${CONTENT.contrast.stripRight}</span>
      </div>

      <p class="contrast__headline" data-split="auto">
        ${CONTENT.contrast.headlineLine1}<br>
        ${CONTENT.contrast.headlineLine2Prefix} <span class="fx-serif fx-grad">${CONTENT.contrast.headlineLine2Accent}</span>
      </p>

      <div class="contrast__panels" data-reveal-group>
        <div class="contrast-panel" data-reveal>
          <span class="mono">${CONTENT.contrast.panels.open.title}</span>
          ${openSvg}
          <span class="mono contrast-panel__foot">${CONTENT.contrast.panels.open.footerLabel}</span>
        </div>
        <div class="contrast-panel" data-reveal>
          <span class="mono">${CONTENT.contrast.panels.sealed.title}</span>
          ${sealedSvg}
          <span class="mono contrast-panel__foot">${CONTENT.contrast.panels.sealed.footerLabel}</span>
        </div>
      </div>

      <div class="risks" data-reveal-group>
        ${CONTENT.contrast.risks
          .map(
            (risk) => `
          <article class="risk-card" data-reveal>
            <span class="mono risk-card__index">${risk.index}</span>
            <h3 class="risk-card__title">${risk.title}</h3>
            <p class="risk-card__body">${risk.body}</p>
          </article>
        `
          )
          .join('')}
      </div>
    </section>

    <!-- 6.7 USE CASES -->
    <section id="who" class="section section--light">
      <div class="strip" data-reveal>
        <h2 class="mono bullet">${CONTENT.who.stripLeft}</h2>
        <span class="mono bullet">${CONTENT.who.stripRight}</span>
      </div>

      <p class="who__headline" data-split="auto">
        ${CONTENT.who.headlineStart} <span class="fx-serif">${CONTENT.who.headlineSerif}</span> ${CONTENT.who.headlineEnd}
      </p>

      <div class="who__grid" data-reveal-group>
        ${CONTENT.who.cards
          .map(
            (card) => `
          <article class="who-card" data-reveal>
            <div>
              <span class="mono who-card__index">${card.index}</span>
              <h3 class="who-card__title" data-scramble="hover">${card.title}</h3>
              <p class="who-card__desc">${card.desc}</p>
            </div>
            <ul class="who-card__bullets">
              ${card.bullets.map((b) => `<li class="mono">${b}</li>`).join('')}
            </ul>
          </article>
        `
          )
          .join('')}
      </div>
    </section>

    <!-- 6.8 THE MONOLITH / SPEC -->
    <section id="monolith" class="section--teal pin" data-pin="450">
      <div class="pin__inner monolith__inner">
        <div class="strip">
          <h2 class="mono bullet">${CONTENT.monolith.stripLeft}</h2>
          <span class="mono bullet">${CONTENT.monolith.stripRight}</span>
        </div>

        <div class="monolith__grid">
          <div class="monolith__tables">
            <dl class="spec-table">
              ${CONTENT.monolith.table1
                .map(
                  (row) => `
                <div class="spec-table__row">
                  <dt class="mono">${row.key}</dt>
                  <dd class="mono spec-table__val">
                    <span${row.copyable ? ' id="spec-capsule-id"' : ''}>${row.value}</span>
                    ${
                      row.copyable
                        ? `<button type="button"
                                   class="mono spec-copy-btn"
                                   data-copy-btn
                                   data-copy-target="spec-capsule-id"
                                   data-copy-default="${CONTENT.monolith.copyBtn}"
                                   data-copy-copied="${CONTENT.monolith.copiedBtn}">${CONTENT.monolith.copyBtn}</button>`
                        : ''
                    }
                  </dd>
                </div>
              `
                )
                .join('')}
            </dl>

            <dl class="spec-table">
              ${CONTENT.monolith.table2
                .map(
                  (row) => `
                <div class="spec-table__row">
                  <dt class="mono">${row.key}</dt>
                  <dd class="mono">${row.value}</dd>
                </div>
              `
                )
                .join('')}
            </dl>
          </div>

          <div class="monolith__stage-col">
            <div class="monolith__box">
              <span class="crop-mark crop-mark--tl" aria-hidden="true"></span>
              <span class="crop-mark crop-mark--tr" aria-hidden="true"></span>
              <span class="crop-mark crop-mark--bl" aria-hidden="true"></span>
              <span class="crop-mark crop-mark--br" aria-hidden="true"></span>
              <div id="monolith-mark-wrap" class="monolith__mark-wrap">
                ${logoSVG('monolith', 'monolith')}
              </div>
            </div>
            <div id="monolith-counter" class="mono monolith__counter">${CONTENT.monolith.counterPrefix} 0/5</div>
          </div>
        </div>
      </div>
    </section>

    <!-- 6.9 PRICING -->
    <section id="pricing" class="section section--ink">
      <div class="strip" data-reveal>
        <h2 class="mono bullet">${CONTENT.pricing.stripLeft}</h2>
        <span class="mono bullet">${CONTENT.pricing.stripRight}</span>
      </div>

      <p class="pricing__headline" data-split="auto">
        ${CONTENT.pricing.headlineStart} <span class="fx-grad">${CONTENT.pricing.headlineGrad}</span><br>
        ${CONTENT.pricing.headlineMid} <span class="fx-serif">${CONTENT.pricing.headlineSerif}</span>
      </p>

      <div class="pricing__grid" data-reveal-group>
        ${CONTENT.pricing.tiers
          .map(
            (tier) => `
          <article class="tier${tier.featured ? ' tier--featured' : ''}" data-reveal>
            <div>
              <div class="tier__top">
                <h3 class="mono">${tier.name}</h3>
                ${tier.badge ? `<span class="mono tier__badge">${tier.badge}</span>` : ''}
              </div>
              <div class="tier__num">${tier.number}</div>
              <p class="tier__desc">${tier.desc}</p>
            </div>
            <ul class="tier__bullets">
              ${tier.bullets.map((b) => `<li class="mono">${b}</li>`).join('')}
            </ul>
            <a class="mono btn ${tier.featured ? 'btn--primary' : 'btn--outline'}" href="${tier.href}" data-scramble="hover">${tier.cta}</a>
          </article>
        `
          )
          .join('')}
      </div>
    </section>

    <!-- 6.10 FAQ -->
    <section id="faq" class="section section--light">
      <div class="strip" data-reveal>
        <h2 class="mono bullet">${CONTENT.faq.stripLeft}</h2>
        <span class="mono bullet">${CONTENT.faq.stripRight}</span>
      </div>

      <div class="faq__list">
        ${CONTENT.faq.items
          .map(
            (item) => `
          <details class="faq__item">
            <summary class="faq__summary">
              <span class="faq__question">${item.q}</span>
              <span class="faq__icon" aria-hidden="true"></span>
            </summary>
            <div class="faq__body">
              <p class="faq__answer">${item.a}</p>
            </div>
          </details>
        `
          )
          .join('')}
      </div>
    </section>

    <!-- 6.11 FINAL CTA -->
    <section id="cta" class="section section--ink cta">
      <div class="cta__bg-mark" aria-hidden="true">
        ${logoSVG('cta-bg', 'outline')}
      </div>
      <div class="cta__inner">
        <h2 class="cta__headline" data-split="auto">
          ${CONTENT.cta.headlineLine1}<br>
          <span class="fx-serif fx-grad">${CONTENT.cta.headlineSerifGrad}</span> ${CONTENT.cta.headlineLine2}
        </h2>
        <form id="cta-form" class="cta__form" novalidate>
          <label for="cta-email" class="sr-only">${CONTENT.cta.emailLabel}</label>
          <input id="cta-email"
                 class="cta__input"
                 type="email"
                 required
                 placeholder="${CONTENT.cta.placeholder}"
                 autocomplete="email">
          <button type="submit" id="cta-submit" class="mono btn btn--primary" data-scramble="hover">${CONTENT.cta.submit}</button>
        </form>
        <p id="cta-msg" class="mono cta__msg" aria-live="polite" hidden></p>
      </div>
    </section>
  `;

  footer.innerHTML = `
    <div class="footer__cols">
      ${CONTENT.footer.columns
        .map(
          (col) => `
        <div>
          <div class="mono footer__heading">${col.heading}</div>
          <ul class="footer__links">
            ${col.links
              .map(
                (l) => `<li><a class="mono footer__link" href="${l.href}" data-scramble="hover">${l.label}</a></li>`
              )
              .join('')}
          </ul>
        </div>
      `
        )
        .join('')}
    </div>

    <div class="footer__wordmark-wrap">
      <div id="footer-wordmark" class="footer__wordmark fx-grad">${CONTENT.footer.wordmark}</div>
    </div>

    <div class="footer__bottom">
      <span class="mono bullet">${CONTENT.footer.copyright}</span>
      <span class="mono">${CONTENT.footer.tagline}</span>
      ${socialLinksHTML()}
      <button type="button" id="back-to-top" class="mono footer__top-btn">${CONTENT.footer.backToTop}</button>
    </div>
  `;
}

function initWeightHover() {
  const el = document.getElementById('hero-weight');
  if (!el) return;
  const chars = Array.from(el.querySelectorAll('.ch'));
  if (!chars.length) return;

  const weights = chars.map(() => 800);
  const targets = chars.map(() => 800);
  let centers = [];
  let active = false;
  let rafId = 0;

  const measureCenters = () => {
    centers = chars.map((ch) => {
      const r = ch.getBoundingClientRect();
      return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
    });
  };

  const loop = () => {
    rafId = 0;
    if (!isFinePointer() || isReducedMotion()) return;

    let moving = false;
    for (let i = 0; i < chars.length; i++) {
      weights[i] = lerp(weights[i], targets[i], 0.15);
      if (Math.abs(weights[i] - targets[i]) > 0.5) moving = true;
      chars[i].style.setProperty('--ch-wght', weights[i].toFixed(1));
    }

    if (moving || active) {
      rafId = requestAnimationFrame(loop);
    }
  };

  el.addEventListener(
    'pointerenter',
    () => {
      if (!isFinePointer() || isReducedMotion()) return;
      measureCenters();
      active = true;
      if (!rafId) rafId = requestAnimationFrame(loop);
    },
    { passive: true }
  );

  el.addEventListener(
    'pointermove',
    (e) => {
      if (!isFinePointer() || isReducedMotion()) return;
      if (!centers.length) measureCenters();
      for (let i = 0; i < chars.length; i++) {
        const d = Math.hypot(e.clientX - centers[i].x, e.clientY - centers[i].y);
        const t = Math.max(0, 1 - d / 220);
        targets[i] = 800 - t * 500;
      }
      if (!rafId) rafId = requestAnimationFrame(loop);
    },
    { passive: true }
  );

  el.addEventListener(
    'pointerleave',
    () => {
      active = false;
      for (let i = 0; i < chars.length; i++) {
        targets[i] = 800;
      }
      if (!rafId) rafId = requestAnimationFrame(loop);
    },
    { passive: true }
  );

  window.addEventListener('resize', () => {
    centers = [];
  }, { passive: true });
}

function initGlitchLoop() {
  const glitchEl = document.querySelector('.fx-glitch');
  if (!glitchEl) return;

  setInterval(() => {
    if (isReducedMotion() || document.hidden) return;
    glitchEl.classList.add('is-glitching');
    setTimeout(() => {
      glitchEl.classList.remove('is-glitching');
    }, 180);
  }, 6000);
}

function initWhoCardScramble() {
  const cards = document.querySelectorAll('.who-card');
  for (const card of cards) {
    const title = card.querySelector('.who-card__title');
    if (!title) continue;
    title.dataset.scrambleOriginal = title.textContent;
    card.addEventListener('mouseenter', () => scrambleText(title));
  }
}

function initCtaForm() {
  const form = document.getElementById('cta-form');
  const emailInput = document.getElementById('cta-email');
  const submitBtn = document.getElementById('cta-submit');
  const msgEl = document.getElementById('cta-msg');
  if (!form || !emailInput || !msgEl) return;

  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  let btnTimer = 0;

  emailInput.addEventListener('input', () => {
    if (emailInput.getAttribute('aria-invalid') === 'true') {
      emailInput.removeAttribute('aria-invalid');
      msgEl.classList.remove('is-error');
      msgEl.textContent = '';
      msgEl.hidden = true;
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = emailInput.value.trim();
    const isValid = val && emailInput.checkValidity() && emailRe.test(val);

    if (isValid) {
      try {
        const raw = localStorage.getItem('subtexlab.waitlist');
        const list = raw ? JSON.parse(raw) : [];
        const normalized = val.toLowerCase();
        if (Array.isArray(list) && !list.includes(normalized)) {
          list.push(normalized);
          localStorage.setItem('subtexlab.waitlist', JSON.stringify(list));
        }
      } catch {
        // Ignore storage restrictions
      }

      emailInput.removeAttribute('aria-invalid');
      emailInput.value = '';
      msgEl.classList.remove('is-error');
      msgEl.textContent = `■ ${CONTENT.cta.successMsg}`;
      msgEl.hidden = false;

      if (submitBtn) {
        clearTimeout(btnTimer);
        submitBtn.textContent = CONTENT.cta.submittedBtn;
        btnTimer = setTimeout(() => {
          submitBtn.textContent = CONTENT.cta.submit;
          submitBtn.dataset.scrambleOriginal = CONTENT.cta.submit;
        }, 2000);
      }
    } else {
      emailInput.setAttribute('aria-invalid', 'true');
      msgEl.classList.add('is-error');
      msgEl.textContent = `■ ${CONTENT.cta.errorMsg}`;
      msgEl.hidden = false;
      emailInput.focus();
    }
  });
}

function fitFooterWordmark() {
  const el = document.getElementById('footer-wordmark');
  if (!el || !el.parentElement) return;
  const avail = el.parentElement.clientWidth;
  if (avail <= 0) return;

  el.style.fontSize = '100px';
  const measured = el.scrollWidth;
  if (measured > 0) {
    const scaled = (avail / measured) * 100;
    el.style.fontSize = `${scaled.toFixed(2)}px`;
  }
}

async function boot() {
  buildPage();
  initNav();
  initReveals();
  initScramble();
  initCounters();
  initCopyButtons();
  initFaq();
  initWhoCardScramble();
  initCtaForm();
  initWeightHover();
  initGlitchLoop();

  const backTopBtn = document.getElementById('back-to-top');
  if (backTopBtn) {
    backTopBtn.addEventListener('click', () => scrollToTop());
  }

  const scrollCtrl = initScroll();
  const marquee = initMarquee();

  // Scattered text fields
  let heroField = null;
  let labField = null;

  initTabs((tabData) => {
    if (labField) {
      labField.setText(tabData.text, true);
    }
  });

  // 3D Stage & textures
  const canvas = document.getElementById('gl');
  const stage = createStage(canvas);
  let textures = null;
  let choreo = null;

  if (stage) {
    textures = createTextures(stage.renderer);
    choreo = createChoreography(stage, textures);
  }

  const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();

  const readyPromise = fontsReady.then(() => {
    fitFooterWordmark();
    registerPins();
    remeasureAll();
    updatePins(window.scrollY || 0);

    heroField = createTextField(document.getElementById('hero-field'), CONTENT.hero.fieldText, 3);
    labField = createTextField(document.getElementById('lab-field'), CONTENT.lab.tabs[0].text, 7);

    initWordReveal();

    if (stage && choreo) {
      choreo.measureLabLine();
      choreo.update(getScrollState().scroll);
      stage.requestRender();
      stage.renderIfNeeded();
    }
  });

  runPreloader(readyPromise, () => {
    fitFooterWordmark();
    registerPins();
    remeasureAll();
    if (choreo) {
      choreo.measureLabLine();
      choreo.update(getScrollState().scroll);
      stage.requestRender();
    }
    triggerHeroSplits();
  });

  if (stage && choreo) {
    onScrollChange(() => {
      stage.requestRender();
    });

    onTick((_, state) => {
      choreo.update(state.scroll);
      stage.renderIfNeeded();
    });
  }

  // Debounced resize handler (150ms)
  let resizeTimer = 0;
  const handleResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      fitFooterWordmark();
      registerPins();
      remeasureAll();
      if (heroField) heroField.rebuild();
      if (labField) labField.rebuild();
      if (marquee) marquee.refresh();
      if (stage && choreo) {
        stage.resize();
        choreo.measureLabLine();
        choreo.update(getScrollState().scroll);
        stage.requestRender();
      }
    }, 150);
  };

  window.addEventListener('resize', handleResize, { passive: true });
  onEnvChange(() => {
    scrollCtrl.refreshMode();
    handleResize();
  });
}

boot();
