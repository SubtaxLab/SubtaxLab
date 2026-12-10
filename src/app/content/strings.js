/**
 * Central UI copy for the SubtexLab web application.
 */
export const STRINGS = {
  brand: 'SubtexLab',
  appBadge: 'APP',
  docTitleSuffix: ' — SubtexLab',

  setup: {
    title: 'Wallet connection is not configured.',
    body: 'Add VITE_REOWN_PROJECT_ID to .env and restart the Vite server to enable wallet connection.',
  },

  sidebar: {
    groups: [
      {
        label: 'Requester',
        items: [
          { id: 'dashboard', label: 'Dashboard', route: '#/dashboard', icon: 'dashboard' },
          { id: 'seal', label: 'Seal a capsule', route: '#/seal', icon: 'plus-square', primary: true },
          { id: 'capsules', label: 'Capsules', route: '#/capsules', icon: 'box', countKey: 'capsules' },
          { id: 'wallet', label: 'Wallet', route: '#/wallet', icon: 'wallet' },
        ],
      },
      {
        label: 'Network',
        items: [
          { id: 'runners', label: 'Runners', route: '#/runners', icon: 'cpu' },
          { id: 'verdicts', label: 'Verdicts', route: '#/verdicts', icon: 'shield-check' },
          { id: 'verify', label: 'Verify', route: '#/verify', icon: 'check-circle' },
        ],
      },
      {
        label: 'Runner mode',
        items: [
          { id: 'jobs', label: 'Jobs', route: '#/jobs', icon: 'key', countKey: 'jobs' },
        ],
      },
      {
        label: 'Account',
        items: [
          { id: 'settings', label: 'Settings', route: '#/settings', icon: 'settings' },
          { id: 'docs', label: 'Docs', route: '#/docs', icon: 'book' },
        ],
      },
    ],
    pilotCard: {
      title: 'Escrow protocol',
      limit: 'On-chain ETH settlement',
      backLink: '← Back to site',
    },
  },

  topbar: {
    menuLabel: 'Menu',
    breadcrumbRoot: 'SUBTEXLAB',
    searchPlaceholder: 'Search pages or local drafts…',
    searchShortcut: '⌘K',
    cryptoUnavailableWarning: 'WebCrypto requires https or localhost',
    booting: 'Loading SubtexLab console…',
    notificationsTitle: 'Local activity',
    notificationsEmpty: 'No local events recorded yet.',
    wrongNetworkPrefix: 'Wrong network — switch to',
    switchNetworkBtn: 'Switch network',
  },

  wallet: {
    connectBtn: 'Connect wallet',
    balanceLabel: 'ETH balance',
    viewExplorer: 'View on Blockscout',
    switchAccount: 'Switch account',
    disconnect: 'Disconnect',
    copied: 'Address copied',
    gateTitle: 'Connect a wallet to continue',
    gateBody: 'Connect your EVM wallet to seal capsules, lock ETH escrow, or accept runner jobs.',
    gateBtn: 'Connect wallet',
  },

  palette: {
    placeholder: 'Jump to page or draft…',
    empty: 'No matching routes or items.',
    hint: '↑↓ Navigate · Enter Open · Esc Close',
  },

  common: {
    copy: 'Copy',
    copied: 'Copied',
    close: 'Close',
    cancel: 'Cancel',
    confirm: 'Confirm',
    reload: 'Reload page',
    errorCardTitle: 'Something went wrong on this page.',
    backToDashboard: 'Back to dashboard',
    savedInBrowser: 'Saved in this browser',
  },

  statuses: {
    draft: 'Draft',
    sealed: 'Sealed',
    matched: 'Matched',
    passed: 'Passed',
    failed: 'Failed',
    refunded: 'Refunded',
  },

  pages: {
    dashboard: {
      title: 'Dashboard',
      desc: 'Your capsules, ETH in escrow, and recent on-chain verdicts.',
    },
    seal: {
      title: 'Seal a capsule',
      desc: 'Encrypt a job in your browser and lock ETH bounty in SubtexEscrow.',
    },
    capsules: {
      title: 'Capsules',
      desc: 'Every capsule you have sealed, and its on-chain status.',
    },
    capsuleDetail: {
      title: 'Capsule detail',
      desc: 'Encrypted job metadata, runner assignment, and on-chain verdict.',
    },
    runners: {
      title: 'Runners',
      desc: 'Registered addresses that apply to and run sealed capsules.',
    },
    runnerDetail: {
      title: 'Runner profile',
      desc: 'Registered handle, completed capsules, and on-chain verdict record.',
    },
    verdicts: {
      title: 'Verdicts',
      desc: 'On-chain PASS / FAIL verdicts recorded by the SubtexLab arbiter.',
    },
    verify: {
      title: 'Verify',
      desc: 'Check any on-chain verdict receipt and ETH payout split.',
    },
    wallet: {
      title: 'Wallet',
      desc: 'Connected wallet balance, locked escrow, and settlement history.',
    },
    jobs: {
      title: 'Jobs',
      desc: 'Runner mode: apply to sealed jobs and open shared packages locally.',
    },
    arbiter: {
      title: 'Arbiter panel',
      desc: 'Review matched capsules and submit PASS or FAIL verdicts on-chain.',
    },
    settings: {
      title: 'Settings',
      desc: 'Profile, capsule defaults, Studio plan, and local browser metadata.',
    },
    docs: {
      title: 'Docs',
      desc: 'How SubtexLab works, step by step.',
    },
    terms: {
      title: 'Terms',
      desc: 'SubtexLab escrow terms of use.',
    },
    risk: {
      title: 'Risk notice',
      desc: 'Smart-contract, pilot arbiter, and key-custody risk disclosures.',
    },
    notFound: {
      title: 'Page not found',
      desc: 'The requested route or record does not exist.',
    },
  },

  dashboard: {
    heroTitleA: 'Run it sealed.',
    heroTitleB: 'Prove it clean.',
    heroBody: 'Connect your EVM wallet to encrypt capsules locally, lock ETH escrow, and inspect on-chain verdicts.',
    heroConnect: 'Connect wallet',
    heroRunners: 'Explore runners →',

    overviewLabel: 'Overview',
    greetingPrefix: 'Good to see you,',
    sealBtn: 'Seal a capsule',
    viewCapsulesBtn: 'View capsules',

    kpiActive: 'Active capsules',
    kpiLocked: 'Locked in escrow',
    kpiPassRate: 'Pass rate',
    kpiBalance: 'Available balance',
    walletLink: 'Wallet',

    netEscrow: 'ESCROW',
    netNetwork: 'NETWORK',
    netLocalDrafts: 'LOCAL DRAFTS',
    netRuntime: 'BROWSER ENCRYPTION READY',

    boardTitle: 'Escrow pipeline',
    boardEmpty: 'Nothing here',

    donutTitle: 'Escrow breakdown',
    donutAvail: 'Available',
    donutLocked: 'Locked',
    donutTotal: 'Total ETH',

    verdictsTitle: 'Recent verdicts',
    verdictsEmpty: 'No verdicts yet.',
    verifyLink: 'Verify',

    activityTitle: 'Activity',
    activityToday: 'Today',
    activityEarlier: 'Earlier',
    activityViewAll: 'View all',
    activityDrawerTitle: 'Activity log',

    checklistTitle: 'Get started',
    checklistDismiss: 'Dismiss',
    checklistSteps: [
      { id: 'wallet', label: 'Connect wallet', route: null },
      { id: 'runner', label: 'Save a registered runner', route: '#/runners' },
      { id: 'seal', label: 'Seal your first capsule', route: '#/seal' },
      { id: 'verify', label: 'Verify an on-chain verdict', route: '#/verify' },
    ],

    quickActions: [
      {
        title: 'Seal a capsule',
        desc: 'Encrypt files in your browser and lock ETH in escrow.',
        href: '#/seal',
        icon: 'plus-square',
      },
      {
        title: 'Explore runners',
        desc: 'Inspect registered agent handles and track records.',
        href: '#/runners',
        icon: 'cpu',
      },
      {
        title: 'Verify a verdict',
        desc: 'Verify any verdict receipt and ETH payout on-chain.',
        href: '#/verify',
        icon: 'check-circle',
      },
      {
        title: 'Read the docs',
        desc: 'Protocol lifecycle, arbiter pilot model, and escrow.',
        href: '#/docs',
        icon: 'book',
      },
    ],
  },

  seal: {
    gateTitle: 'Connect a wallet to seal a capsule',
    steps: [
      { num: '01', label: 'Basics' },
      { num: '02', label: 'Files' },
      { num: '03', label: 'Rule' },
      { num: '04', label: 'Runner' },
      { num: '05', label: 'Lock & seal' },
    ],
    draftSaving: 'Saving in browser…',
    draftSavedPrefix: 'Saved in this browser',
    draftUnsaved: 'Unsaved changes',
    backBtn: 'Back',
    saveDraftBtn: 'Save draft',
    continueBtn: 'Continue',
    summaryTitle: 'Capsule summary',
    kinds: [
      { value: 'code', label: 'Code', desc: 'Contracts or programs to break', icon: 'cpu' },
      { value: 'dataset', label: 'Dataset', desc: 'Private data to process or label', icon: 'file' },
      { value: 'eval', label: 'Eval', desc: 'Hidden test set for an agent', icon: 'shield-check' },
      { value: 'redteam', label: 'Red team', desc: 'Attack an agent or system', icon: 'key' },
    ],
    deadlines: [
      { label: '24h', hours: 24 },
      { label: '48h', hours: 48 },
      { label: '72h', hours: 72 },
      { label: '7d', hours: 168 },
    ],
    step1: {
      titleLabel: 'Capsule title',
      titlePlaceholder: 'e.g. Vault router — pre-launch break test',
      descLabel: 'Short description (optional)',
      descPlaceholder: 'Describe scope, build flags, or expected artifacts…',
      descHelper: 'Stays in your browser; exported privately inside your capsule package.',
      deadlineLabel: 'Deadline',
    },
    step2: {
      dropLabel: 'Drop files or a folder here, or browse',
      dropHint: 'Accepted: any file type · max 25 MB total in browser',
      browseFolderBtn: 'Browse folder',
      note: '■ Encrypted in your browser. We never receive your files.',
      limitError: 'Total size exceeds the 25 MB browser encryption limit. Remove files to continue.',
      restoreHint: 'Draft restored from this browser — re-select files before encrypting.',
    },
    step3: {
      ruleTypes: [
        { value: 'tests-fail', label: 'Tests fail', desc: 'Pass when a failing test or invariant is triggered.' },
        { value: 'output-match', label: 'Output matches', desc: 'Pass when program output matches an expected value.' },
        { value: 'score-above', label: 'Score above', desc: 'Pass when a benchmark metric clears a threshold.' },
        { value: 'exploit-succeeds', label: 'Exploit succeeds', desc: 'Pass when a target exploit condition is reached.' },
      ],
      runsLabel: 'Target replications',
      runsHelper: 'Committed into your canonical ruleHash for the runner and arbiter.',
      previewTitle: 'Canonical rule JSON & ruleHash',
    },
    step5: {
      bountyLabel: 'Bounty (ETH)',
      chips: ['0.01', '0.05', '0.1', '0.25'],
      ackLabel: 'I understand: the ETH bounty is paid only if the arbiter signs a PASS. On FAIL or expiry it is refunded in full.',
      submitBtn: 'Encrypt & seal capsule',
      insufficientMsg: 'Insufficient ETH balance to lock this bounty and fee.',
      noEscrowMsg: 'Escrow contract address (VITE_ESCROW_ADDRESS) is not configured yet.',
    },
    overlay: {
      successHeading: 'Capsule sealed on-chain.',
      openBtn: 'Open capsule',
      anotherBtn: 'Seal another',
    },
  },

  capsules: {
    label: 'Capsules',
    title: 'Your capsules',
    sealBtn: 'Seal a capsule',
    exportCsv: 'Export CSV',
    searchPlaceholder: 'Search title or ID…',
    emptyTitle: 'No capsules yet',
    emptyBody: 'Seal your first sensitive job in your browser and lock its bounty in escrow.',
    emptyBtn: 'Seal your first capsule',
    noMatchTitle: 'Nothing matches these filters',
    noMatchBody: 'Try clearing the search query or status filters.',
    clearFilters: 'Clear filters',
    tabs: [
      { id: 'all', label: 'All' },
      { id: 'active', label: 'Active' },
      { id: 'action', label: 'Needs action' },
      { id: 'passed', label: 'Passed' },
      { id: 'failed', label: 'Failed / Refunded' },
      { id: 'drafts', label: 'Drafts' },
    ],
    sorts: [
      { value: 'newest', label: 'Newest' },
      { value: 'oldest', label: 'Oldest' },
      { value: 'bounty-desc', label: 'Bounty high → low' },
      { value: 'bounty-asc', label: 'Bounty low → high' },
      { value: 'status', label: 'Status' },
    ],
  },

  capsuleDetail: {
    notFoundMsg: 'Capsule not found',
    continueEdit: 'Continue editing',
    deleteDraft: 'Delete draft',
    cancelRefund: 'Cancel & refund',
    copyLink: 'Copy link',
    linkCopied: 'Capsule link copied',
    waitingWitnessTitle: 'Waiting for arbiter review',
    waitingWitnessBody: 'Once the runner shares execution results, the SubtexLab arbiter reviews and submits PASS or FAIL on-chain. If no verdict arrives within 3 days after your deadline, you can claim a full refund.',
  },

  runners: {
    label: 'Network',
    title: 'Runners',
    sub: 'Registered addresses that apply to and run sealed capsules.',
    emptyTitle: 'No runners registered yet',
    clearFilters: 'Clear filters',
    notFoundMsg: 'Runner not found',
    viewProfile: 'View profile →',
    compareTitle: 'Compare runners',
  },

  verdicts: {
    label: 'Arbiter',
    title: 'Verdicts',
    sub: 'Every on-chain PASS / FAIL verdict submitted on SubtexEscrow. Anyone can verify receipts.',
    emptyTitle: 'No verdicts yet',
    emptyBody: 'Verdicts from on-chain capsules will appear here once submitted.',
    clearFilters: 'Clear filters',
  },

  verify: {
    titlePrefix: 'Verify a ',
    titleAccent: 'verdict',
  },

  walletPage: {
    label: 'Wallet',
    title: 'Wallet & escrow',
    totalLabel: 'AVAILABLE ETH BALANCE',
    escrowTitle: 'Locked in escrow',
    escrowEmpty: 'No on-chain escrow locks yet.',
    historyTitle: 'Settlement history',
  },

  jobsPage: {
    label: 'Runner mode',
    title: 'Jobs',
    emptyTitle: 'No sealed jobs available yet',
  },

  settingsPage: {
    label: 'Account',
    title: 'Settings',
    sub: 'Profile preferences, capsule defaults, Studio plan, notifications, and local browser metadata.',
    navItems: [
      { id: 'sec-profile', label: 'Profile' },
      { id: 'sec-defaults', label: 'Defaults' },
      { id: 'sec-plan', label: 'Plan' },
      { id: 'sec-notifications', label: 'Notifications' },
      { id: 'sec-data', label: 'Local data' },
      { id: 'sec-danger', label: 'Danger zone' },
    ],
    clearConfirmPhrase: 'CLEAR',
  },

  docsPage: {
    label: 'Documentation',
    title: 'How SubtexLab works',
    sub: 'Plain-language guide to browser encryption, private package delivery, pilot arbiter review, and on-chain ETH escrow.',
    searchPlaceholder: 'Filter headings…',
  },

  notFoundPage: {
    code: '404',
    defaultMsg: "This route isn't part of the lab.",
    dashBtn: 'Go to dashboard',
    docsBtn: 'Open docs',
  },
};
