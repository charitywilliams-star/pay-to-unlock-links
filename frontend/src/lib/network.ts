export const POLYGON_AMOY_CHAIN_ID = 80002;
export const POLYGON_AMOY_CHAIN_HEX = '0x13882';
export const POLYGON_AMOY = {
  chainId: POLYGON_AMOY_CHAIN_HEX,
  chainName: 'Polygon Amoy',
  nativeCurrency: { name: 'POL', symbol: 'POL', decimals: 18 },
  rpcUrls: ['https://polygon-amoy-bor-rpc.publicnode.com'],
  blockExplorerUrls: ['https://amoy.polygonscan.com'],
} as const;

export const LOCAL_HARDHAT_CHAIN_ID = 31337;
export const LOCAL_HARDHAT_CHAIN = {
  chainId: '0x7a69',
  chainName: 'Local Hardhat',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: ['http://127.0.0.1:8545'],
} as const;