# Deploys SubtexEscrow to Robinhood Chain (chain id 4663) and writes the address + block into ..\.env
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$envFile = Join-Path $PSScriptRoot '..\.env'
$rpc = 'https://rpc.mainnet.chain.robinhood.com'
$explorer = 'https://robinhoodchain.blockscout.com'

$arbiter = (Read-Host 'Arbiter wallet address (0x...)').Trim()
if ($arbiter -notmatch '^0x[0-9a-fA-F]{40}$') { throw "Invalid address: $arbiter" }

$env:ARBITER = $arbiter
$env:FEE_BPS = '250'
$env:MAX_BOUNTY_WEI = '50000000000000000'
$env:STUDIO_MAX_BOUNTY_WEI = '500000000000000000'
$env:STUDIO_PRICE_WEI = '10000000000000000'

Write-Host "`nDeploying to Robinhood Chain with arbiter $arbiter ..." -ForegroundColor Cyan
forge script script/Deploy.s.sol --rpc-url $rpc --broadcast --interactive
if ($LASTEXITCODE -ne 0) { throw 'forge script failed' }

$run = Get-Content 'broadcast\Deploy.s.sol\4663\run-latest.json' -Raw | ConvertFrom-Json
$address = $run.receipts[0].contractAddress
$block = [Convert]::ToInt64($run.receipts[0].blockNumber, 16)

$content = Get-Content $envFile
$content = $content -replace '^VITE_ESCROW_ADDRESS=.*', "VITE_ESCROW_ADDRESS=$address"
$content = $content -replace '^VITE_ESCROW_DEPLOY_BLOCK=.*', "VITE_ESCROW_DEPLOY_BLOCK=$block"
[IO.File]::WriteAllLines((Resolve-Path $envFile), [string[]]$content, (New-Object Text.UTF8Encoding $false))

Write-Host "`nDeployed!" -ForegroundColor Green
Write-Host "VITE_ESCROW_ADDRESS=$address"
Write-Host "VITE_ESCROW_DEPLOY_BLOCK=$block"

# Source verification on Blockscout (optional; failure here does not undo the deploy)
Write-Host "`nVerifying source on Blockscout ..." -ForegroundColor Cyan
$ctorArgs = cast abi-encode 'constructor(address,address,uint16,uint256,uint256,uint256)' 0xf7674b8997D45E483400A0c725d6FF75CCaA45Ca $arbiter $env:FEE_BPS $env:MAX_BOUNTY_WEI $env:STUDIO_MAX_BOUNTY_WEI $env:STUDIO_PRICE_WEI
forge verify-contract $address src/SubtexEscrow.sol:SubtexEscrow --chain-id 4663 --verifier blockscout --verifier-url "$explorer/api/" --constructor-args $ctorArgs --watch
if ($LASTEXITCODE -ne 0) { Write-Host 'Verification failed (contract is still deployed and works). You can retry later.' -ForegroundColor Yellow }

Write-Host "`n$explorer/address/$address"
Write-Host "`nNow restart Vite (npm run dev)."
