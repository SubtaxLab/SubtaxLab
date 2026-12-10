import { ESCROW_ADDRESS, EXPLORER } from '../../shared/chain/config.js';
import { Card } from '../ui/card.js';
import { h } from '../ui/dom.js';

export default {
  title: 'Risk notice',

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
          h('div', { className: 'app-label' }, '■ DISCLOSURE'),
          h('h1', { className: 'app-title', style: { marginTop: '6px' } }, 'Risk notice'),
          h('p', { className: 'page-head__sub' }, 'Understand technical, operational, and smart-contract risks before locking ETH.')
        )
      ),
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '820px' } },
        Card({
          title: 'Smart-contract risk',
          children: [
            h(
              'p',
              { className: 'field__helper' },
              'SubtexEscrow holds real ETH during execution. While covered by automated unit and fuzz tests, it has not received a third-party external security audit yet. Never deposit funds you cannot afford to lose.'
            ),
            ESCROW_ADDRESS
              ? h(
                  'p',
                  { className: 'field__helper', style: { marginTop: '8px' } },
                  h(
                    'a',
                    {
                      href: `${EXPLORER}/address/${ESCROW_ADDRESS}`,
                      target: '_blank',
                      rel: 'noopener noreferrer',
                      style: { color: 'var(--teal)', textDecoration: 'underline' },
                    },
                    `Inspect contract ${ESCROW_ADDRESS} on Blockscout ↗`
                  )
                )
              : null,
          ],
        }),
        Card({
          title: 'Pilot arbiter judgment',
          children: h(
            'p',
            { className: 'field__helper' },
            'In this version, there is no automated hardware enclave or trustless proof verifier. Matched deliverables and failure disputes are reviewed by the SubtexLab arbiter wallet, which submits PASS or FAIL verdicts on-chain. If no verdict is submitted within 3 days after your deadline, you can reclaim locked ETH via refundExpired().'
          ),
        }),
        Card({
          title: 'Irreversible blockchain transactions',
          children: h(
            'p',
            { className: 'field__helper' },
            'Once confirmed on Robinhood Chain, escrow locks, runner assignments, verdicts, Studio purchases, and gas fees cannot be reversed by SubtexLab.'
          ),
        }),
        Card({
          title: 'Responsibility for capsule keys & backups',
          children: h(
            'p',
            { className: 'field__helper' },
            'Your AES decryption key and unencrypted capsule metadata are stored locally in your browser only. Clearing browser data without exporting your capsule package (.json) will permanently lose the metadata and decryption key for unshared bundles.'
          ),
        })
      )
    );
  },
};
