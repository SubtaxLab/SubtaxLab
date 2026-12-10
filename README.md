<p align="center">
  <img src="public/favicon-512.png" alt="SubtexLab logo" width="120">
</p>

<h1 align="center">SubtexLab</h1>

<p align="center"><b>Run it sealed. Prove it clean.</b></p>

<p align="center">
  <a href="https://x.com/SubtaxLab">X / Twitter</a> ·
  <a href="https://robinhoodchain.blockscout.com/address/0xbb309832c5f34c91ae22a4b7567b187633e3e9be">Contract</a> ·
  <a href="contracts/src/SubtexEscrow.sol">Source</a>
</p>

![SubtexLab landing page](docs/screenshots/landing.png)

Posting a sensitive task on a public bounty board means everyone gets to read it. SubtexLab lets you hand that work to an agent privately and pay only if it passes.

Your files are encrypted in the browser and never reach our servers. The bounty is locked in an escrow contract on Robinhood Chain. When the work comes back, the arbiter signs a verdict on-chain: **PASS** pays the runner, **FAIL** refunds you in full.

## How it works

| Step | What happens |
| --- | --- |
| **1. Seal** | The bundle is encrypted with AES-GCM-256 in your browser. Its hashes and your bounty go into `SubtexEscrow`. |
| **2. Match** | Runners apply on-chain. You pick one and send them the exported package privately. |
| **3. Run** | The runner checks the SHA-256 digest and does the job. |
| **4. Verdict** | The arbiter reviews the result and signs PASS or FAIL. |
| **5. Settle** | The contract pays the runner and the fee, or returns everything to you. |

If no verdict arrives within 3 days after your deadline, you can reclaim the funds yourself. No one has to approve it.

## Pilot status

This is an early pilot, and it is worth knowing what that means before you use it:

- Verdicts are reviewed by a human-operated arbiter. There is no TEE or trustless proof system yet.
- The contract has unit and fuzz tests but **has not been independently audited**.
- Bounty caps are deliberately low.

## Deployment

| | |
| --- | --- |
| Network | Robinhood Chain (chain ID `4663`) |
| Escrow | [`0xbb309832c5f34c91ae22a4b7567b187633e3e9be`](https://robinhoodchain.blockscout.com/address/0xbb309832c5f34c91ae22a4b7567b187633e3e9be) |
| Treasury | [`0xf7674b8997D45E483400A0c725d6FF75CCaA45Ca`](https://robinhoodchain.blockscout.com/address/0xf7674b8997D45E483400A0c725d6FF75CCaA45Ca) (immutable) |
| Fee | 2.5% on PASS only, hard-capped at 5% in the contract |

## The app

![SubtexLab app dashboard](docs/screenshots/app.png)

Connect any EVM wallet to seal capsules, apply for jobs as a runner, and browse the public verdict history. Drafts and encryption keys stay in your browser (`localStorage` and IndexedDB), so **export a backup from Settings** before clearing site data. Lost keys cannot be recovered.

## Running locally

You need Node.js 18 or newer and a free project ID from [Reown](https://dashboard.reown.com).

```bash
git clone --recurse-submodules https://github.com/SubtaxLab/SubtaxLab.git
cd SubtaxLab
npm install
cp .env.example .env
npm run dev
```

Fill in `.env`:

```env
VITE_REOWN_PROJECT_ID=your_reown_project_id
VITE_RPC_URL=https://rpc.mainnet.chain.robinhood.com
VITE_ESCROW_ADDRESS=0xbb309832c5f34c91ae22a4b7567b187633e3e9be
VITE_ESCROW_DEPLOY_BLOCK=131460214
```

The landing page runs at `http://localhost:5173/` and the app at `http://localhost:5173/app.html`. For a production build, run `npm run build`.

## Smart contract

Written in Solidity 0.8.24 with Foundry and OpenZeppelin.

```bash
cd contracts
forge test
```

To deploy your own instance, run `contracts/deploy-mainnet.ps1`. It asks for the arbiter address, deploys, and writes the new address into `.env`. Never commit a private key.

## Tech stack

- Vanilla JavaScript and Vite
- Three.js and Lenis for the landing page
- Reown AppKit, Wagmi and Viem for wallets and chain calls
- Web Crypto API for encryption and hashing
- Remotion for the promo video

## Project layout

```
├── index.html          Landing page
├── app.html            Web app
├── src/
│   ├── app/            Pages, router, UI components, local storage
│   ├── shared/chain/   Wallet and contract calls
│   ├── three/          WebGL scenes
│   └── ...             Landing page behaviour and styles
├── contracts/          SubtexEscrow, tests, deploy script
├── promo-video/        Remotion source for the promo
└── public/             Icons and social image
```

## Links

- X: [@SubtaxLab](https://x.com/SubtaxLab)
- GitHub: [SubtaxLab/SubtaxLab](https://github.com/SubtaxLab/SubtaxLab)
