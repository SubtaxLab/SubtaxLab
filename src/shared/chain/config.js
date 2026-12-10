import { robinhood } from '@reown/appkit/networks';
import { getAddress } from 'viem';

function envTrim(val) {
  return String(val ?? '').trim();
}

function parseOptionalAddress(raw) {
  const s = envTrim(raw);
  if (!s) return null;
  try {
    return getAddress(s);
  } catch {
    return null;
  }
}

function parseOptionalBlock(raw) {
  const s = envTrim(raw);
  if (!s) return 0n;
  try {
    const n = BigInt(s);
    return n >= 0n ? n : 0n;
  } catch {
    return 0n;
  }
}

export const TREASURY = getAddress('0xf7674b8997D45E483400A0c725d6FF75CCaA45Ca');
export const CHAIN_KEY = 'robinhood';
export const NETWORK = robinhood;
export const RPC_URL = envTrim(import.meta.env.VITE_RPC_URL) || robinhood.rpcUrls.default.http[0];
export const EXPLORER = 'https://robinhoodchain.blockscout.com';
export const EXPLORER_NAME = 'Blockscout';
export const ESCROW_ADDRESS = parseOptionalAddress(import.meta.env.VITE_ESCROW_ADDRESS);
export const ESCROW_DEPLOY_BLOCK = parseOptionalBlock(import.meta.env.VITE_ESCROW_DEPLOY_BLOCK);

export function validateEnv() {
  const projectId = envTrim(import.meta.env.VITE_REOWN_PROJECT_ID);
  const missingProjectId = !projectId || projectId === 'your_reown_project_id';
  const missingRpc = !RPC_URL || RPC_URL.includes('YOUR_KEY');
  return {
    valid: !missingProjectId,
    missingProjectId,
    missingRpc,
    projectId,
  };
}
