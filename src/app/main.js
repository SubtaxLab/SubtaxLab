import './styles/app.css';

import { NETWORK, TREASURY, validateEnv } from '../shared/chain/config.js';
import { checkTreasuryMatch, getProtocolSnapshot, isEscrowConfigured } from '../shared/chain/escrow.js';
import {
  getState as getWalletState,
  onAccountChange,
  readEnsName,
  readEthBalance,
} from '../shared/chain/wallet.js';
import { logoSVG } from '../shared/logo.js';
import { STRINGS } from './content/strings.js';
import * as db from './data/db.js';
import { on } from './data/events.js';
import { initRouter, registerRoute, setNotFound } from './router.js';
import { initCommandPaletteShortcut } from './shell/commandPalette.js';
import { initSidebar } from './shell/sidebar.js';
import { initTopbar } from './shell/topbar.js';
import { store } from './state.js';
import { h } from './ui/dom.js';
import { toast } from './ui/toast.js';
import { resumePendingTxs } from './ui/txFlow.js';

function showBootLoader() {
  const loader = h(
    'div',
    { className: 'app-boot-loader', role: 'status' },
    h('div', { className: 'app-boot-loader__logo', html: logoSVG('app-boot', 'brand') }),
    h('div', { className: 'app-label' }, STRINGS.topbar.booting)
  );
  document.body.appendChild(loader);
  return () => {
    if (loader.parentNode) loader.parentNode.removeChild(loader);
  };
}

function renderEnvSetupError() {
  const shell = document.querySelector('.shell');
  if (shell) shell.style.display = 'none';
  document.body.appendChild(
    h(
      'div',
      { className: 'setup-card', role: 'alert' },
      h('div', { className: 'app-label', style: { color: 'var(--bad)' } }, 'Configuration required'),
      h('h1', { className: 'app-title' }, STRINGS.setup.title),
      h('p', { style: { color: 'var(--silver)' } }, STRINGS.setup.body)
    )
  );
}

function updateTreasuryBanner(matches, onChainTreasury = null) {
  const bar = document.getElementById('treasury-mismatch-bar');
  if (!bar) return;
  if (matches) {
    bar.hidden = true;
    bar.textContent = '';
  } else {
    bar.hidden = false;
    bar.textContent = `Contract treasury mismatch — do not use (contract: ${onChainTreasury || 'unknown'}, expected: ${TREASURY})`;
  }
}

async function syncLocalMetadata() {
  try {
    const localState = await db.getDb();
    store.set('counts', {
      capsules: localState.drafts.length > 0 ? localState.drafts.length : null,
      jobs: null,
    });
    store.set(
      'notifications',
      localState.activity.slice(0, 6).map((a) => ({ title: a.text, time: a.at }))
    );
    store.set('paletteProviders', [
      () =>
        localState.drafts.map((d) => ({
          label: `${d.title} (draft)`,
          meta: STRINGS.common.savedInBrowser,
          route: `#/seal?draft=${encodeURIComponent(d.id)}`,
        })),
    ]);
  } catch {
    // Ignore sync errors
  }
}

async function applyWalletSnapshot(snapshot) {
  const chainId = snapshot?.chainId || NETWORK.id;
  const address = snapshot?.isConnected && snapshot.address ? snapshot.address : null;

  await db.loadForScope(chainId, address);

  let balanceWei = null;
  let ensName = null;
  if (address) {
    [balanceWei, ensName] = await Promise.all([
      readEthBalance(address),
      readEnsName(address),
    ]);
  }

  let iconUrl = null;
  if (snapshot?.connector) {
    iconUrl = snapshot.connector.icon || null;
  }

  store.set('wallet', {
    connected: Boolean(address),
    address,
    chainId: snapshot?.chainId || null,
    ensName,
    icon: iconUrl,
    connectorName: snapshot?.connector?.name || null,
    balanceWei,
  });

  if (address && isEscrowConfigured()) {
    try {
      const proto = await getProtocolSnapshot(address);
      const low = address.toLowerCase();
      store.set('role', {
        isArbiter: Boolean(proto?.arbiter && proto.arbiter.toLowerCase() === low),
        isOwner: Boolean(proto?.owner && proto.owner.toLowerCase() === low),
      });
    } catch {
      store.set('role', { isArbiter: false, isOwner: false });
    }
  } else {
    store.set('role', { isArbiter: false, isOwner: false });
  }

  await syncLocalMetadata();
}

async function bootApp() {
  const envCheck = validateEnv();
  if (envCheck.missingProjectId) {
    renderEnvSetupError();
    return;
  }

  const hideLoader = showBootLoader();

  const initialWallet = getWalletState();
  await applyWalletSnapshot(initialWallet);

  const sidebarCtrl = initSidebar();
  initTopbar(sidebarCtrl);
  initCommandPaletteShortcut();

  registerRoute('/dashboard', () => import('./pages/dashboard.js'));
  registerRoute('/seal', () => import('./pages/seal.js'));
  registerRoute('/capsules', () => import('./pages/capsules.js'));
  registerRoute('/capsules/:id', () => import('./pages/capsuleDetail.js'));
  registerRoute('/runners', () => import('./pages/runners.js'));
  registerRoute('/runners/:id', () => import('./pages/runnerDetail.js'));
  registerRoute('/verdicts', () => import('./pages/verdicts.js'));
  registerRoute('/verify', () => import('./pages/verify.js'));
  registerRoute('/wallet', () => import('./pages/wallet.js'));
  registerRoute('/jobs', () => import('./pages/jobs.js'));
  registerRoute('/arbiter', () => import('./pages/arbiter.js'));
  registerRoute('/settings', () => import('./pages/settings.js'));
  registerRoute('/docs', () => import('./pages/docs.js'));
  registerRoute('/terms', () => import('./pages/terms.js'));
  registerRoute('/risk', () => import('./pages/risk.js'));
  setNotFound(() => import('./pages/notFound.js'));

  hideLoader();

  on('capsule:updated', syncLocalMetadata);
  on('activity:new', syncLocalMetadata);
  on('db:changed', syncLocalMetadata);
  on('chain:treasury-checked', ({ matches, onChainTreasury }) => {
    updateTreasuryBanner(matches, onChainTreasury);
  });
  on('chain:rpc-slow', () => {
    toast('Network is slow — retrying', { variant: 'warn' });
  });
  onAccountChange((acc) => {
    applyWalletSnapshot(acc);
    if (isEscrowConfigured()) {
      checkTreasuryMatch();
    }
  });

  if (isEscrowConfigured()) {
    const res = await checkTreasuryMatch();
    updateTreasuryBanner(res.matches, res.onChainTreasury);
  }

  initRouter();
  resumePendingTxs();
}

bootApp();
