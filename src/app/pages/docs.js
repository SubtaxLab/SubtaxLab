import { EXPLORER, TREASURY } from '../../shared/chain/config.js';
import { STRINGS } from '../content/strings.js';
import { CopyButton, copyText } from '../ui/copy.js';
import { h } from '../ui/dom.js';
import { toast } from '../ui/toast.js';

function isReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function buildPipelineDiagram() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 640 100');
  svg.setAttribute('style', 'width:100%;height:auto;display:block;margin:16px 0;background:var(--panel);border:1px solid var(--line);padding:8px;');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Five stages: Seal, Match, Run, Verdict, Settle');

  const labels = ['01 SEAL', '02 MATCH', '03 RUN', '04 VERDICT', '05 SETTLE'];
  let markup = '';
  for (let i = 0; i < 5; i++) {
    const cx = 64 + i * 128;
    const cy = 44;
    const r = 24;
    const pts = [];
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
    }
    if (i < 4) {
      markup += `<line x1="${cx + r}" y1="${cy}" x2="${cx + 128 - r}" y2="${cy}" stroke="#17C3A2" stroke-width="1.5"/>`;
    }
    const stroke = i === 4 ? '#2BFFC6' : '#EEF1F4';
    markup += `<polygon points="${pts.join(' ')}" fill="#0E1118" stroke="${stroke}" stroke-width="1.5"/>`;
    markup += `<text x="${cx}" y="86" text-anchor="middle" fill="#EEF1F4" font-family="JetBrains Mono, monospace" font-size="10">${labels[i]}</text>`;
  }
  svg.innerHTML = markup;
  return svg;
}

function codeBlock(codeText) {
  return h(
    'div',
    { className: 'docs-code-wrap' },
    h(
      'div',
      { style: { display: 'flex', justifyContent: 'flex-end', marginBottom: '4px' } },
      CopyButton({ text: codeText })
    ),
    h('pre', { className: 'code-block' }, codeText)
  );
}

function headingRow(id, text, level = 'h2') {
  const linkPath = `/app.html#/docs?s=${encodeURIComponent(id)}`;
  return h(
    'div',
    { className: 'docs-heading-row', id },
    h(level, { className: level === 'h2' ? 'docs-h2' : 'docs-h3' }, text),
    h(
      'button',
      {
        type: 'button',
        className: 'docs-anchor',
        'aria-label': `Copy link to ${text}`,
        onClick: async () => {
          window.history.replaceState(null, '', `#/docs?s=${encodeURIComponent(id)}`);
          await copyText(`${window.location.origin}${linkPath}`);
          toast(`Copied link to "${text}"`, { variant: 'ok' });
        },
      },
      '#'
    )
  );
}

export default {
  title: STRINGS.pages.docs.title,

  render(_params, query = {}) {
    const root = h('div', null);
    let observer = null;
    let searchFilter = '';

    const article = h(
      'article',
      { className: 'docs-article' },

      // 1. What SubtexLab is
      h(
        'section',
        { className: 'docs-section' },
        headingRow('what-subtexlab-is', 'What SubtexLab is', 'h2'),
        h('p', { className: 'docs-p' }, 'SubtexLab is a sealed escrow lab for autonomous agents. Instead of posting unreleased source code, private benchmarks, or security targets onto an open bounty board, teams encrypt their job in the browser and lock an ETH bounty inside SubtexEscrow.'),
        h('p', { className: 'docs-p' }, 'The requester delivers the encrypted package privately to a registered Runner. During the pilot, results are reviewed and signed on-chain by the SubtexLab arbiter — there is no hardware-isolated runtime or automated witness in this version.')
      ),

      // 2. The five stages
      h(
        'section',
        { className: 'docs-section' },
        headingRow('the-five-stages', 'The five stages', 'h2'),
        buildPipelineDiagram(),
        h('p', { className: 'docs-p' }, 'Every capsule moves through five steps: Seal (encrypt files locally in your browser and lock ETH in escrow), Match (assign an applicant or choose a runner address and send the package privately), Run (the runner verifies sha256 against the on-chain cipherHash and completes the work), Verdict (the SubtexLab arbiter reviews deliverables and submits PASS or FAIL on-chain), and Settle (PASS pays the runner and treasury automatically; FAIL refunds you in full).')
      ),

      // 3. Writing a good rule
      h(
        'section',
        { className: 'docs-section' },
        headingRow('writing-a-good-rule', 'Writing a good rule', 'h2'),
        h('p', { className: 'docs-p' }, 'Your success rule is hashed into the canonical ruleHash on-chain before anyone starts. Keep rules clear, specific, and checkable so outcomes are unambiguous.'),
        headingRow('rule-tests-fail', 'Tests fail', 'h3'),
        codeBlock('{"type":"tests-fail","params":{"path":"/tests/invariants"},"runsRequired":2}'),
        headingRow('rule-output-match', 'Output matches', 'h3'),
        codeBlock('{"type":"output-match","params":{"expected":"sha256:9f21a8"},"runsRequired":2}'),
        headingRow('rule-score-above', 'Score above', 'h3'),
        codeBlock('{"type":"score-above","params":{"metric":"Safety refusal","threshold":94},"runsRequired":2}'),
        headingRow('rule-exploit-succeeds', 'Exploit succeeds', 'h3'),
        codeBlock('{"type":"exploit-succeeds","params":{"condition":"attacker balance increases"},"runsRequired":2}')
      ),

      // 4. What is stored, what is public
      h(
        'section',
        { className: 'docs-section' },
        headingRow('what-is-stored', 'What is stored, what is public', 'h2'),
        h(
          'div',
          { className: 'table-wrap' },
          h(
            'table',
            { className: 'data-table' },
            h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Stays in your browser'), h('th', { scope: 'col' }, 'Stored by SubtexLab'), h('th', { scope: 'col' }, 'Public'))),
            h(
              'tbody',
              null,
              h(
                'tr',
                null,
                h('td', { dataset: { label: 'Stays in browser' } }, 'Plaintext files & AES decryption key'),
                h('td', { dataset: { label: 'Stored' } }, 'SHA-256 hashes, byte sizes, ciphertext preview'),
                h('td', { dataset: { label: 'Public' } }, 'Capsule ID, escrow lock, signed PASS/FAIL verdict')
              )
            )
          )
        )
      ),

      // 5. Verifying a verdict
      h(
        'section',
        { className: 'docs-section' },
        headingRow('verifying-a-verdict', 'Verifying a verdict on-chain', 'h2'),
        h('p', { className: 'docs-p' }, 'Every verdict is recorded on-chain by SubtexEscrow via VerdictSubmitted along with settlement Paid / Refunded events. Anyone can verify a verdict directly from its capsule ID or transaction hash by checking the transaction receipt logs and verifying that the signer matches the contract arbiter.'),
        h('a', { href: '#/verify', className: 'btn btn--primary btn--sm' }, 'Open Verify tool')
      ),

      // 6. Runner mode & private package delivery
      h(
        'section',
        { className: 'docs-section' },
        headingRow('runner-mode', 'Runner mode & private packages', 'h2'),
        h('p', { className: 'docs-p' }, 'Operators register a handle on-chain in Runner mode (#/jobs), apply to Sealed capsules, and await assignment. Encrypted in your browser: we never receive your files, so the requester exports the capsule package (.json holding the AES key) and encrypted bundle (.bin) and sends them privately to the runner. The runner browser checks sha256(bin) == cipherHash on-chain before decrypting.')
      ),

      // 7. Fee recipient & Treasury
      h(
        'section',
        { className: 'docs-section' },
        headingRow('fee-recipient', 'Fee recipient', 'h2'),
        h(
          'p',
          { className: 'docs-p' },
          'All protocol fees (charged only when the arbiter submits PASS) and 30-day Studio purchases are sent directly by the SubtexEscrow contract to its immutable treasury: ',
          h(
            'a',
            {
              href: `${EXPLORER}/address/${TREASURY}`,
              target: '_blank',
              rel: 'noopener noreferrer',
              style: { color: 'var(--teal)', fontFamily: 'var(--f-mono)', textDecoration: 'underline' },
            },
            TREASURY
          ),
          '.'
        )
      ),

      // 8. Browser storage & encryption limits
      h(
        'section',
        { className: 'docs-section' },
        headingRow('browser-limits', 'Browser storage & limits', 'h2'),
        h('p', { className: 'docs-p' }, 'Wallet connections use standard EVM providers via Reown AppKit, and escrow settlements execute on-chain in ETH. File encryption (AES-GCM-256) and bundle verification (SHA-256) run locally in your browser using WebCrypto APIs; uploads are capped at 25 MB. Drafts, capsule keys, and preferences are saved privately in your browser per chain and address.')
      ),

      // 8. Glossary
      h(
        'section',
        { className: 'docs-section' },
        headingRow('glossary', 'Glossary', 'h2'),
        h(
          'dl',
          { className: 'docs-glossary' },
          [
            ['Capsule', 'An encrypted work package sealed in the browser with an attached ruleHash, cipherHash, and escrowed ETH bounty.'],
            ['Runner', 'A registered Ethereum address that applies to or runs a matched capsule.'],
            ['Arbiter', 'The designated pilot address on SubtexEscrow that reviews results and submits PASS or FAIL on-chain.'],
            ['Verdict', 'The on-chain VerdictSubmitted event and ETH settlement triggered by the arbiter.'],
            ['Escrow', 'ETH locked upfront in SubtexEscrow when sealing; released on PASS or returned in full on FAIL, cancel, or 3d expiry.'],
            ['Rule hash', 'Keccak-256 digest of the canonicalised success rule JSON stored on-chain.'],
            ['Ciphertext', 'AES-GCM-256 encrypted .bin bundle produced in your browser before sealing.'],
            ['Grace window', '3 days after deadline during which the arbiter can finalize a verdict before self-refund unlocks.'],
          ].flatMap(([term, def]) => [h('dt', null, term), h('dd', null, def)])
        )
      )
    );

    const headingEls = Array.from(article.querySelectorAll('.docs-heading-row'));
    const tocList = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } });
    let activeSlug = headingEls[0]?.id || 'what-subtexlab-is';

    const drawToc = () => {
      tocList.innerHTML = '';
      const q = searchFilter.trim().toLowerCase();
      for (const row of headingEls) {
        const headingText = row.querySelector('h2, h3')?.textContent || '';
        const isSub = Boolean(row.querySelector('h3'));
        if (q && !headingText.toLowerCase().includes(q)) continue;

        tocList.appendChild(
          h(
            'button',
            {
              type: 'button',
              className: row.id === activeSlug ? 'subnav-link is-active' : 'subnav-link',
              style: isSub ? { paddingLeft: '20px', fontSize: '0.68rem' } : null,
              onClick: () => {
                activeSlug = row.id;
                drawToc();
                window.history.replaceState(null, '', `#/docs?s=${encodeURIComponent(row.id)}`);
                row.scrollIntoView({
                  behavior: isReducedMotion() ? 'auto' : 'smooth',
                  block: 'start',
                });
              },
            },
            headingText
          )
        );
      }
    };

    const searchInput = h('input', {
      type: 'search',
      className: 'field__input',
      style: { height: '34px', marginBottom: '10px' },
      placeholder: STRINGS.docsPage.searchPlaceholder,
      'aria-label': STRINGS.docsPage.searchPlaceholder,
      onInput: (e) => {
        searchFilter = e.target.value;
        drawToc();
      },
    });

    drawToc();

    root.appendChild(
      h(
        'div',
        { className: 'page-head' },
        h(
          'div',
          null,
          h('div', { className: 'app-label' }, `■ ${STRINGS.docsPage.label}`),
          h('h1', { className: 'app-title', style: { marginTop: '6px' } }, STRINGS.docsPage.title),
          h('p', { className: 'page-head__sub' }, STRINGS.docsPage.sub)
        )
      )
    );

    root.appendChild(
      h(
        'div',
        { className: 'split-doc-grid' },
        h('aside', { className: 'subnav-sticky' }, searchInput, tocList),
        article
      )
    );

    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            activeSlug = entry.target.id;
            drawToc();
          }
        }
      },
      { rootMargin: '-15% 0px -70% 0px', threshold: 0.05 }
    );
    headingEls.forEach((el) => observer.observe(el));

    if (query.s) {
      requestAnimationFrame(() => {
        const target = document.getElementById(query.s);
        if (target) {
          activeSlug = query.s;
          drawToc();
          target.scrollIntoView({ behavior: isReducedMotion() ? 'auto' : 'smooth', block: 'start' });
        }
      });
    }

    this._cleanup = () => {
      observer?.disconnect();
    };

    return root;
  },

  destroy() {
    this._cleanup?.();
    this._cleanup = null;
  },
};
