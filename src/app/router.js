import { STRINGS } from './content/strings.js';
import { closeCommandPalette } from './shell/commandPalette.js';
import { store } from './state.js';
import { Button } from './ui/button.js';
import { Card } from './ui/card.js';
import { h } from './ui/dom.js';
import { closeAllDrawers } from './ui/drawer.js';
import { closeAllModals } from './ui/modal.js';
import { Skeleton } from './ui/skeleton.js';

const routes = [];
let notFoundLoader = null;
let currentPage = null;
let renderSeq = 0;

export function registerRoute(pattern, loaderOrModule) {
  routes.push({ pattern, loader: loaderOrModule });
}

export function setNotFound(loaderOrModule) {
  notFoundLoader = loaderOrModule;
}

export function navigate(hash) {
  if (window.location.hash === hash) {
    handleRouteChange();
  } else {
    window.location.hash = hash;
  }
}

function parseHash() {
  const raw = window.location.hash || '#/';
  const withoutHash = raw.startsWith('#') ? raw.slice(1) : raw;
  const [pathPart, queryPart] = withoutHash.split('?');
  const path = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;

  const query = {};
  if (queryPart) {
    const sp = new URLSearchParams(queryPart);
    for (const [k, v] of sp.entries()) {
      query[k] = v;
    }
  }
  return { path, query };
}

function matchRoute(path) {
  const clean = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  const segs = clean.split('/').filter(Boolean);

  for (const r of routes) {
    const pSegs = r.pattern.split('/').filter(Boolean);
    if (pSegs.length !== segs.length) continue;

    const params = {};
    let matched = true;
    for (let i = 0; i < pSegs.length; i++) {
      if (pSegs[i].startsWith(':')) {
        params[pSegs[i].slice(1)] = decodeURIComponent(segs[i]);
      } else if (pSegs[i] !== segs[i]) {
        matched = false;
        break;
      }
    }
    if (matched) return { loader: r.loader, params };
  }

  return null;
}

async function resolvePage(loaderOrModule) {
  if (typeof loaderOrModule === 'function') {
    const mod = await loaderOrModule();
    return mod.default || mod;
  }
  return loaderOrModule;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function applyEnterStagger(view) {
  const children = Array.from(view.children);
  children.forEach((child, idx) => {
    child.classList.add('page-enter-block');
    child.style.setProperty('--enter-delay', `${Math.min(idx, 8) * 40}ms`);
  });
}

export async function handleRouteChange() {
  const { path, query } = parseHash();
  if (path === '/' || path === '') {
    window.location.replace('#/dashboard');
    return;
  }

  // Close any open overlays on navigation (e.g., browser back/forward)
  closeCommandPalette();
  closeAllModals();
  closeAllDrawers();

  const seq = ++renderSeq;
  const view = document.getElementById('view');
  if (!view) return;

  if (currentPage && typeof currentPage.destroy === 'function') {
    try {
      currentPage.destroy();
    } catch {
      // Ignore cleanup errors
    }
    currentPage = null;
  }

  const match = matchRoute(path);
  const loader = match ? match.loader : notFoundLoader;
  const params = match ? match.params : {};
  const routeKey = path.split('/').filter(Boolean)[0] || 'notFound';

  store.set('route', {
    path: `#${path}`,
    name: match ? routeKey : 'notFound',
    params,
    query,
  });

  // Show skeleton for at least 120ms to avoid flash
  view.innerHTML = '';
  view.appendChild(Skeleton({ lines: 3, cardHeight: 140 }));

  try {
    const [pageModule] = await Promise.all([
      resolvePage(loader),
      delay(120),
    ]);
    if (seq !== renderSeq) return;

    const node = await Promise.resolve(pageModule.render(params, query));
    if (seq !== renderSeq) return;

    currentPage = pageModule;
    view.innerHTML = '';
    view.appendChild(node);
    applyEnterStagger(node);

    const pageTitle =
      typeof pageModule.title === 'function'
        ? pageModule.title(params)
        : pageModule.title || STRINGS.pages.notFound.title;
    document.title = `${pageTitle}${STRINGS.docTitleSuffix}`;

    window.scrollTo(0, 0);
    view.scrollTop = 0;
    view.focus({ preventScroll: true });
  } catch {
    if (seq !== renderSeq) return;
    document.title = `${STRINGS.pages.notFound.title}${STRINGS.docTitleSuffix}`;
    view.innerHTML = '';
    view.appendChild(
      Card({
        title: 'Error',
        children: [
          h('p', { style: { marginBottom: '16px' } }, STRINGS.common.errorCardTitle),
          Button({
            label: STRINGS.common.reload,
            variant: 'primary',
            onClick: () => window.location.reload(),
          }),
        ],
      })
    );
  }
}

export function initRouter() {
  window.addEventListener('hashchange', handleRouteChange);
  handleRouteChange();
}
