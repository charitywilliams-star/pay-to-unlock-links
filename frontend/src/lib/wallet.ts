import {
  LOCAL_HARDHAT_CHAIN,
  LOCAL_HARDHAT_CHAIN_ID,
  POLYGON_AMOY,
  POLYGON_AMOY_CHAIN_ID,
} from './network';

export const REQUIRED_CHAIN_ID = POLYGON_AMOY_CHAIN_ID;

type InjectedEthereum = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: any[]) => void) => void;
  removeListener?: (event: string, listener: (...args: any[]) => void) => void;
};

declare global {
  interface Window { ethereum?: InjectedEthereum }
}

export function getInjectedProvider() {
  return window.ethereum;
}

export async function connectWallet(requiredChainId = POLYGON_AMOY_CHAIN_ID) {
  const ethereum = getInjectedProvider();
  if (!ethereum) throw new Error('Install an injected EVM wallet such as MetaMask to continue.');
  const accounts = await ethereum.request({ method: 'eth_requestAccounts' }) as string[];
  if (!accounts?.[0]) throw new Error('Wallet did not return an account.');
  const chainId = Number(await ethereum.request({ method: 'eth_chainId' }));
  const requiredNetwork = requiredChainId === LOCAL_HARDHAT_CHAIN_ID
    ? LOCAL_HARDHAT_CHAIN
    : POLYGON_AMOY;
  if (chainId !== requiredChainId) {
    try {
      await ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: requiredNetwork.chainId }] });
    } catch (error) {
      const code = (error as { code?: number }).code;
      if (code === 4902) {
        await ethereum.request({ method: 'wallet_addEthereumChain', params: [requiredNetwork] });
      } else {
        throw error;
      }
    }
    const switchedId = Number(await ethereum.request({ method: 'eth_chainId' }));
    if (switchedId !== requiredChainId) throw new Error(`Switch your wallet to ${requiredChainId === LOCAL_HARDHAT_CHAIN_ID ? 'Local Hardhat' : 'Polygon Amoy'} to continue.`);
  }
  return accounts[0];
}