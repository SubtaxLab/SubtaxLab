# Deploying SubtexEscrow

> **Security Warning:** This contract holds real money. Start with a low bounty cap. Get an independent security review before raising limits. Never share your seed phrase or private key.

---

## Option A: Remix + MetaMask (Easiest, no terminal setup required)

1. Open <https://remix.ethereum.org>, create a new file named `SubtexEscrow.sol` inside the `contracts/` folder, and paste the contents of `contracts/src/SubtexEscrow.sol`.
   - Remix will automatically download the `@openzeppelin/contracts` imports when compiling (or use v5 if prompted).
2. Open the **Solidity Compiler** tab (left sidebar):
   - Set **Compiler** to `0.8.24`.
   - Expand **Advanced Configurations**, check **Enable optimization**, and set **Runs** to `200`.
   - Click **Compile SubtexEscrow.sol** and wait for the green checkmark.
3. Open the **Deploy & Run Transactions** tab:
   - Set **Environment** to **Injected Provider - MetaMask**.
   - Make sure MetaMask is switched to **Ethereum Mainnet** and the deployer wallet has enough real ETH for gas.
4. Expand the **Deploy** section and enter these constructor values:
   - `_treasury`: `0xf7674b8997D45E483400A0c725d6FF75CCaA45Ca` (permanent & immutable — cannot be changed later)
   - `_arbiter`: Your own wallet address (the wallet that will submit PASS / FAIL verdicts)
   - `_feeBps`: `250` (= 2.5% fee collected on PASS verdicts only)
   - `_maxBounty`: `50000000000000000` (0.05 ETH, a safe starting cap)
   - `_studioMaxBounty`: `500000000000000000` (0.5 ETH cap for Studio users)
   - `_studioPrice`: `10000000000000000` (0.01 ETH per 30 days of Studio)

   *(These numbers are suggestions — adjust them to suit your needs. Use <https://eth-converter.com> to convert ETH to wei cleanly.)*
5. Click **transact** (Deploy) and confirm the transaction in MetaMask. Once mined:
   - Copy the **deployed contract address**.
   - Open the deployment transaction on Etherscan and note the **Block** number where it was included.
6. **Verify the contract on Etherscan** so anyone can read and audit the source code:
   - Either use the Remix **Etherscan - Contract Verification** plugin, or open the contract on Etherscan → **Contract** tab → **Verify and Publish** (Solidity `0.8.24`, Optimizer `Yes`, `200` runs).
7. Open your root `.env` file in SubtexLab and fill in:
   ```env
   VITE_ESCROW_ADDRESS=0xYourDeployedContractAddress
   VITE_ESCROW_DEPLOY_BLOCK=12345678
   ```
   Also make sure `VITE_RPC_MAINNET` is set (e.g. `https://ethereum-rpc.publicnode.com` or your Alchemy/Infura URL).
   Restart Vite (`npm run dev` / `npm run build`). The topbar badge should now show the escrow as live on Ethereum.
8. Run one small end-to-end capsule (tiny bounty) on mainnet to confirm create → verdict → withdraw works before announcing.

---

## Option B: Foundry CLI (`forge script`, hardware wallet or interactive prompt)

Never put a private key in `.env`. Set only the public constructor parameters in your shell:

### PowerShell (Windows)
```powershell
cd contracts
$env:RPC = "https://ethereum-rpc.publicnode.com"
$env:ARBITER = "0xYourArbiterAddress"
$env:FEE_BPS = "250"
$env:MAX_BOUNTY_WEI = "50000000000000000"
$env:STUDIO_MAX_BOUNTY_WEI = "500000000000000000"
$env:STUDIO_PRICE_WEI = "10000000000000000"

forge script script/Deploy.s.sol --rpc-url $env:RPC --broadcast --verify --interactive
```

### Bash (macOS / Linux)
```bash
cd contracts
export RPC="https://ethereum-rpc.publicnode.com"
export ARBITER="0xYourArbiterAddress"
export FEE_BPS=250
export MAX_BOUNTY_WEI=50000000000000000
export STUDIO_MAX_BOUNTY_WEI=500000000000000000
export STUDIO_PRICE_WEI=10000000000000000

forge script script/Deploy.s.sol --rpc-url "$RPC" --broadcast --verify --interactive
```

If using a Ledger hardware wallet, replace `--interactive` with `--ledger` (and add `--etherscan-api-key $ETHERSCAN_KEY` for automatic verification).
