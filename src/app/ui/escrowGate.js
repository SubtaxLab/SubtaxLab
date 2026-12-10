import { h } from './dom.js';

export function renderEscrowSetupCard() {
  return h(
    'div',
    { className: 'empty-state', style: { maxWidth: '640px' } },
    h('div', { className: 'app-label', style: { color: 'var(--warn)' } }, 'Setup required'),
    h('h2', { className: 'app-title', style: { fontSize: '1.35rem', marginTop: '6px' } }, 'Escrow contract not configured yet'),
    h(
      'p',
      { className: 'field__helper', style: { marginTop: '8px' } },
      'Deploy SubtexEscrow (see contracts/DEPLOY.md), set VITE_ESCROW_ADDRESS and VITE_ESCROW_DEPLOY_BLOCK in .env, and restart Vite.'
    )
  );
}
