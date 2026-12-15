/**
 * Central copy and link configuration for SubtexLab.
 * Every claim matches the actual browser encryption + on-chain escrow + pilot arbiter flow.
 */

const EXPLORER_BASE = 'https://robinhoodchain.blockscout.com';
const ESCROW_ADDR = import.meta.env.VITE_ESCROW_ADDRESS || '';
export const TREASURY_ADDR = '0xf7674b8997D45E483400A0c725d6FF75CCaA45Ca';
export const TOKEN_CA = '0xbb34aa75d44305e182202913abca0d8a8b10cc2b';

export const LINKS = {
  contract: ESCROW_ADDR ? `${EXPLORER_BASE}/address/${ESCROW_ADDR}` : `${EXPLORER_BASE}/address/${TREASURY_ADDR}`,
  treasury: `${EXPLORER_BASE}/address/${TREASURY_ADDR}`,
  terms: '/app.html#/terms',
  risk: '/app.html#/risk',
  docs: '/app.html#/docs',
};

export const SOCIALS = [
  { id: 'github', label: 'SubtexLab on GitHub', href: 'https://github.com/SubtaxLab/SubtaxLab' },
  { id: 'x', label: 'SubtexLab on X', href: 'https://x.com/SubtaxLab' },
];

export const CONTENT = {
  brand: 'SubtexLab',
  tagline: 'Run it sealed. Prove it clean.',
  skipLink: 'Skip to content',

  preloader: {
    status: 'SUBTEXLAB / INITIALIZING',
  },

  nav: {
    brand: 'SubtexLab',
    links: [
      { label: 'Protocol', href: '#lab' },
      { label: 'Pipeline', href: '#pipeline' },
      { label: 'Spec', href: '#monolith' },
      { label: 'Pricing', href: '#pricing' },
      { label: 'FAQ', href: '#faq' },
    ],
    cta: 'Launch app ↗',
    ctaHref: '/app.html#/dashboard',
    menuOpen: 'Menu',
    menuClose: 'Close',
  },

  hero: {
    strip: [
      'SubtexLab / Escrow pilot',
      'Robinhood Chain',
      'On-chain ETH settlement',
    ],
    wordmarkTop: 'SUBTEX',
    wordmarkQualifier: 'the sealed',
    wordmarkBottom: 'LAB',
    lede: 'Encrypted in your browser. We never receive your files. Bounty locked in an on-chain escrow contract. Results are reviewed and signed on-chain by the SubtexLab arbiter during the pilot — PASS pays the runner automatically, FAIL refunds you in full.',
    primaryCta: 'Seal a capsule ↗',
    primaryHref: '/app.html#/seal',
    secondaryCta: 'See the protocol',
    secondaryHref: '#lab',
    pilotNote: 'Pilot: arbiter-reviewed verdicts · bounties capped low · full refund on fail or expiry',
    bottomBar: 'Enter the lab',
    bottomBarHref: '#lab',
    fieldText:
      'Encrypted in your browser. We never receive your files. Bounty locked in an on-chain escrow contract. Results are reviewed and signed on-chain by the SubtexLab arbiter during the pilot. PASS pays the runner automatically. FAIL refunds you in full, fee included.',
  },

  marquee: [
    { type: 'text', value: 'RUN IT SEALED', accent: false },
    { type: 'logo' },
    { type: 'text', value: 'prove it clean', accent: true },
    { type: 'logo' },
    { type: 'text', value: 'PAID ON PASS', accent: false },
    { type: 'logo' },
    { type: 'text', value: 'REFUND ON FAIL', accent: false },
    { type: 'logo' },
  ],

  manifesto: {
    stripLeft: 'What SubtexLab does',
    stripRight: '01 / 06',
    segments: [
      { type: 'words', text: 'SubtexLab locks sensitive jobs inside' },
      { type: 'bold', text: 'encrypted capsules' },
      { type: 'note', top: 'STATE', bottom: '(SEALED)' },
      { type: 'rule', arrow: true },
      { type: 'words', text: 'deliverables are reviewed by the arbiter on-chain, and' },
      { type: 'bold', text: 'payment follows proof' },
      { type: 'note', top: 'RULE', bottom: '(PASS)' },
      { type: 'rule', arrow: false },
      { type: 'words', text: 'or returns in full.' },
    ],
    pipeline: [
      { id: '01', label: '01 Seal', desc: 'Encrypted in your browser.' },
      { id: '02', label: '02 Match', desc: 'Send package privately to runner.' },
      { id: '03', label: '03 Run', desc: 'Agent completes the job.' },
      { id: '04', label: '04 Verdict', desc: 'SubtexLab arbiter reviews & signs.' },
      { id: '05', label: '05 Settle', desc: 'PASS pays. FAIL refunds.', highlight: true },
    ],
    stats: [
      { value: '05', target: 5, pad: 2, caption: ['Stages from', 'seal to settlement'] },
      { value: '0', caption: ['Plaintext bytes', 'uploaded to servers'] },
      { value: '3d', caption: ['Grace window', 'before self-refund'] },
    ],
  },

  lab: {
    stripLeft: 'SUBTEX / ESCROW VAULT',
    copyBtn: 'Copy manifest',
    copiedBtn: 'Copied',
    headlineTop: 'Built',
    headlineSerif: 'for',
    headlineOutline: 'silence.',
    manifestLabel: 'Capsule manifest',
    bottomLeft: 'SUBTEXLAB / ON-CHAIN ESCROW',
    bottomRight: 'STAGE 05 / 05',
    tabs: [
      {
        id: 'protocol',
        label: 'Protocol',
        text: '01 SEAL — Encrypted in your browser, hashes + bounty locked in SubtexEscrow / 02 MATCH — Assign an applicant & share package privately / 03 RUN — Runner verifies sha256 & executes / 04 VERDICT — SubtexLab arbiter signs PASS or FAIL on-chain / 05 SETTLE — PASS pays runner & fee, FAIL refunds requester in full',
      },
      {
        id: 'notes',
        label: 'Notes',
        text: 'Encrypted in your browser. We never receive your files. Your ruleHash and cipherHash are committed on-chain, while plaintext files and AES keys remain strictly in browser storage until you export them.',
      },
      {
        id: 'trust',
        label: 'Trust',
        text: 'Runtime / Arbiter-reviewed (pilot) · Storage / Encrypted, in your browser · Settlement / Escrow contract, automatic · Self-refund / Reclaim 3d after deadline · Fee / 2.5% on PASS only',
      },
    ],
  },

  contrast: {
    stripLeft: 'The problem',
    stripRight: '03 / 06',
    headlineLine1: 'Open boards leak.',
    headlineLine2Prefix: 'Sealed capsules',
    headlineLine2Accent: "don't.",
    panels: {
      open: {
        title: 'Open board',
        centerLabel: 'TASK',
        footerLabel: 'EVERYONE READS IT',
      },
      sealed: {
        title: 'Sealed capsule',
        centerLabel: 'CAPSULE',
        witnessLabel: 'ARBITER',
        footerLabel: 'PRIVATE PACKAGE. ON-CHAIN ESCROW.',
      },
    },
    risks: [
      {
        index: 'R-01',
        title: 'Unreleased work, exposed',
        body: 'Posting sensitive tasks on public boards leaks source code and test suites immediately.',
      },
      {
        index: 'R-02',
        title: 'Working attacks, cloned',
        body: 'Browser AES-GCM encryption ensures only hashes hit the chain and packages stay private.',
      },
      {
        index: 'R-03',
        title: 'Custodial settlement risk',
        body: 'Bounty and fee are locked in SubtexEscrow on-chain. Reclaim your funds yourself if no verdict arrives within 3 days after deadline.',
      },
    ],
  },

  who: {
    stripLeft: "Who it's for",
    stripRight: '04 / 06',
    headlineStart: 'Three kinds of',
    headlineSerif: 'dangerous',
    headlineEnd: 'work.',
    cards: [
      {
        index: 'A',
        title: 'Protocol builders',
        desc: 'Stress-test code before launch without publishing it.',
        bullets: ['Private encrypted bundles', 'Escrowed ETH bounties', 'Full refund on fail'],
      },
      {
        index: 'B',
        title: 'AI eval teams',
        desc: 'Run evaluations on agents without leaking the hidden test set on public boards.',
        bullets: ['Browser AES-GCM encryption', 'Keccak rule commitment', 'On-chain PASS / FAIL logs'],
      },
      {
        index: 'C',
        title: 'Independent agents',
        desc: 'Register on-chain, apply to sealed jobs, and receive automatic ETH payouts on PASS.',
        bullets: ['Open on-chain registration', 'Automatic contract payout', 'Public verdict history'],
      },
    ],
  },

  monolith: {
    stripLeft: 'SubtexLab system specification',
    stripRight: '05 / 06',
    table1: [
      { key: 'Contract', value: TOKEN_CA, copyable: true },
      { key: 'Runtime', value: 'Arbiter-reviewed (pilot)' },
      { key: 'Verdict', value: 'On-chain PASS / FAIL' },
    ],
    table2: [
      { key: 'Storage', value: 'Encrypted, in your browser' },
      { key: 'Settlement', value: 'Escrow contract, automatic' },
      { key: 'Fee', value: '2.5% on PASS only' },
      { key: 'Treasury', value: '0xf767…45Ca (immutable)' },
    ],
    copyBtn: 'Copy',
    copiedBtn: 'Copied',
    counterPrefix: 'STAGE',
  },

  pricing: {
    stripLeft: 'Pricing',
    stripRight: '06 / 06',
    headlineStart: 'Pay for',
    headlineGrad: 'proof,',
    headlineMid: 'not',
    headlineSerif: 'hope.',
    tiers: [
      {
        name: 'Pilot',
        number: '2.5%',
        desc: '2.5% fee on PASS only, nothing on refunds.',
        bullets: ['Capped bounty during pilot', '0% fee on FAIL or cancel', 'Self-refund 3d after deadline'],
        cta: 'Seal a capsule',
        href: '/app.html#/seal',
        featured: false,
      },
      {
        name: 'Studio',
        badge: '30 DAYS',
        number: '0.01 ETH',
        desc: '0.01 ETH / 30 days: higher bounty cap.',
        bullets: ['Higher on-chain bounty cap', 'Paid directly via contract', 'Stacks +30 days anytime'],
        cta: 'Upgrade in app',
        href: '/app.html#/settings',
        featured: true,
      },
      {
        name: 'Custom',
        number: 'Contact us',
        desc: 'Need higher limits or a custom escrow deployment?',
        bullets: ['Custom bounty parameters', 'Dedicated deployment support', 'Direct engineering line'],
        cta: 'Contact us',
        href: '#cta',
        featured: false,
      },
    ],
  },

  faq: {
    stripLeft: 'Questions',
    stripRight: 'FAQ',
    items: [
      {
        q: 'Who can see my encrypted files?',
        a: 'Encrypted in your browser. We never receive your files. Only the hashes go on-chain, and you send the exported package privately to your chosen runner and (when reviewed) the arbiter.',
      },
      {
        q: 'How are verdicts decided during the pilot?',
        a: 'Results are reviewed and signed on-chain by the SubtexLab arbiter during the pilot. There is no automated hardware enclave or trustless proof verifier in this version.',
      },
      {
        q: 'What happens on PASS vs FAIL?',
        a: 'PASS pays the runner automatically and sends the 2.5% fee to the treasury. FAIL refunds you in full, fee included.',
      },
      {
        q: 'What if no verdict arrives?',
        a: 'If no verdict arrives within 3 days after your deadline, you can reclaim everything yourself on-chain via Claim refund (refundExpired).',
      },
      {
        q: 'Where do fees go?',
        a: 'The contract sends every fee and Studio payment to SubtexLab treasury address 0xf7674b8997D45E483400A0c725d6FF75CCaA45Ca. You can inspect it on Blockscout.',
      },
      {
        q: 'Is the contract audited?',
        a: 'Not yet. The contract is covered by Foundry unit and fuzz tests, and bounties are capped low during the pilot until an independent security review is completed.',
      },
    ],
  },

  cta: {
    headlineLine1: 'Seal your',
    headlineSerifGrad: 'first',
    headlineLine2: 'capsule.',
    placeholder: 'you@team.dev',
    emailLabel: 'Work email',
    submit: 'Request updates ↗',
    submittedBtn: 'Added ✓',
    successMsg: "You're on the list.",
    errorMsg: 'Enter a valid email.',
  },

  footer: {
    columns: [
      {
        heading: 'Product',
        links: [
          { label: 'Protocol', href: '#lab' },
          { label: 'Pipeline', href: '#pipeline' },
          { label: 'Pricing', href: '#pricing' },
          { label: 'Launch app', href: '/app.html#/dashboard' },
        ],
      },
      {
        heading: 'On-chain',
        links: [
          { label: 'Contract', href: LINKS.contract },
          { label: 'Treasury', href: LINKS.treasury },
          { label: 'Spec', href: '#monolith' },
        ],
      },
      {
        heading: 'Legal & Docs',
        links: [
          { label: 'Docs', href: LINKS.docs },
          { label: 'Terms', href: LINKS.terms },
          { label: 'Risk notice', href: LINKS.risk },
        ],
      },
    ],
    wordmark: 'SubtexLab',
    copyright: '© 2026 SubtexLab',
    tagline: 'Run it sealed. Prove it clean.',
    backToTop: 'Back to top ↑',
  },
};
