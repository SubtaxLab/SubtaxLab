import { EXPLORER, TREASURY } from '../../shared/chain/config.js';
import { Card } from '../ui/card.js';
import { h } from '../ui/dom.js';

export default {
  title: 'Terms',

  render() {
    return h(
      'div',
      null,
      h(
        'div',
        { className: 'page-head' },
        h(
          'div',
          null,
          h('div', { className: 'app-label' }, '■ LEGAL'),
          h('h1', { className: 'app-title', style: { marginTop: '6px' } }, 'Terms of Use'),
          h('p', { className: 'page-head__sub' }, 'Plain-language rules for using SubtexLab.')
        )
      ),
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '820px' } },
        Card({
          title: '1. Escrow & fee terms',
          children: h(
            'p',
            { className: 'field__helper' },
            `When you seal a capsule on SubtexEscrow, your ETH bounty and protocol fee are held by the smart contract. Fees are collected only when the arbiter submits a PASS verdict; FAIL verdicts, cancellations, and expired refunds return 100% of the bounty and fee to the requester. Fees and Studio purchases go directly to the immutable treasury (${TREASURY}).`
          ),
        }),
        Card({
          title: '2. Browser-side keys & files',
          children: h(
            'p',
            { className: 'field__helper' },
            'SubtexLab encrypts capsule files directly in your browser and stores no readable source files, keys, or packages on SubtexLab servers. You are solely responsible for safeguarding exported capsule package (.json) files and AES keys, and for delivering them privately to your assigned runner.'
          ),
        }),
        Card({
          title: '3. Pilot arbiter governance',
          children: h(
            'p',
            { className: 'field__helper' },
            'During the pilot phase, verdicts are reviewed and submitted on-chain by the configured arbiter wallet. Transactions signed in your EVM wallet are final and irreversible once confirmed on Robinhood Chain.'
          ),
        }),
        Card({
          title: '4. Audit & risk acknowledgment',
          children: [
            h(
              'p',
              { className: 'field__helper' },
              'The escrow contract has not yet undergone a third-party external audit. Bounty caps are intentionally kept low during the pilot.'
            ),
            h(
              'p',
              { className: 'field__helper', style: { marginTop: '10px' } },
              h('a', { href: '#/risk', style: { color: 'var(--teal)', textDecoration: 'underline' } }, 'Read full Risk notice →'),
              ' · ',
              h('a', { href: `${EXPLORER}/address/${TREASURY}`, target: '_blank', rel: 'noopener noreferrer', style: { color: 'var(--teal)', textDecoration: 'underline' } }, 'View Treasury on Blockscout ↗')
            ),
          ],
        })
      )
    );
  },
};
