import { createAppKit } from '@reown/appkit';
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi';
import {
  disconnect as wagmiDisconnect,
  getAccount,
  getBalance,
  getEnsName,
  http,
  switchChain,
  watchAccount,
} from '@wagmi/core';
import { CHAIN_KEY, NETWORK, RPC_URL, validateEnv } from './config.js';

const envStatus = validateEnv();
const projectId = envStatus.projectId;

export const wagmiAdapter = !envStatus.missingProjectId
  ? new WagmiAdapter({
      projectId,
      networks: [NETWORK],
      transports: {
        [NETWORK.id]: RPC_URL ? http(RPC_URL) : http(),
      },
    })
  : null;

export const wagmiConfig = wagmiAdapter ? wagmiAdapter.wagmiConfig : null;

export const appKit = !envStatus.missingProjectId
  ? createAppKit({
      adapters: [wagmiAdapter],
      networks: [NETWORK],
      defaultNetwork: NETWORK,
      projectId,
      metadata: {
        name: 'SubtexLab',
        description: 'Sealed lab for autonomous agents',
        url: window.location.origin,
        icons: [`${window.location.origin}/favicon-512.png`],
      },
      featuredWalletIds: [
        'c57ca95b47569778a828d19178114f4db188b89b763c899ba0be274e97267d96', // MetaMask
        'fd20dc426fb37566d803205b19bbc1d4096b248ac04548e3cfb6b3a38bd033aa', // Coinbase Wallet
        '4622a2b2d6af1c9844944291e5e7351a6aa24cd7b23099efac1b2fd875da31a0', // Trust Wallet
        '1ae92b26df02f0abca6304df07debccd18262fdf5fe82daa81593582dac9a369', // Rainbow
      ],
      features: {
        analytics: false,
        email: false,
        socials: false,
        swaps: false,
        onramp: false,
      },
      allowUnsupportedChain: false,
      themeMode: 'dark',
      themeVariables: {
        '--w3m-accent': '#2BFFC6',
        '--w3m-color-mix': '#07080C',
        '--w3m-color-mix-strength': 20,
        '--w3m-border-radius-master': '0px',
        '--w3m-font-family': '"Inter Tight", system-ui, sans-serif',
      },
    })
  : null;

export function isWalletConfigured() {
  return Boolean(appKit && wagmiConfig);
}

export function openConnect() {
  return appKit?.open();
}

export function openAccount() {
  return appKit?.open({ view: 'Account' });
}

export async function disconnect() {
  if (!wagmiConfig) return;
  await wagmiDisconnect(wagmiConfig);
}

export function getState() {
  if (!wagmiConfig) {
    return {
      address: null,
      isConnected: false,
      chainId: null,
      connector: null,
    };
  }
  const acc = getAccount(wagmiConfig);
  return {
    address: acc.address || null,
    isConnected: Boolean(acc.isConnected && acc.address),
    chainId: acc.chainId || null,
    connector: acc.connector || null,
  };
}

export function onAccountChange(cb) {
  if (!wagmiConfig) return () => {};
  return watchAccount(wagmiConfig, {
    onChange(account) {
      cb({
        address: account.address || null,
        isConnected: Boolean(account.isConnected && account.address),
        chainId: account.chainId || null,
        connector: account.connector || null,
      });
    },
  });
}

export async function readEthBalance(address) {
  if (!wagmiConfig || !address) return null;
  try {
    const res = await getBalance(wagmiConfig, {
      address,
      chainId: NETWORK.id,
    });
    return res?.value ?? 0n;
  } catch {
    return null;
  }
}

export async function readEnsName(address) {
  // ENS only exists on Ethereum mainnet; Robinhood Chain has no ENS registry.
  if (!wagmiConfig || !address || CHAIN_KEY !== 'mainnet') return null;
  try {
    return (await getEnsName(wagmiConfig, { address })) || null;
  } catch {
    return null;
  }
}

export async function switchToTargetNetwork() {
  if (!wagmiConfig) return;
  await switchChain(wagmiConfig, { chainId: NETWORK.id });
}
