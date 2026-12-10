import dotenv from 'dotenv';
dotenv.config({ path: process.env.ENV_FILE || '../.env' });
import '@nomicfoundation/hardhat-ethers';
import '@nomicfoundation/hardhat-chai-matchers';
import type { HardhatUserConfig } from 'hardhat/config';

const config: HardhatUserConfig = {
  solidity: {
    version: '0.8.24',
    settings: { optimizer: { enabled: true, runs: 200 } },
  },
  networks: {
    polygonAmoy: {
      url: process.env.POLYGON_AMOY_RPC_URL || 'https://polygon-amoy-bor-rpc.publicnode.com',
      chainId: 80002,
    },
  },
  paths: { sources: './src', tests: './test' },
  mocha: { timeout: 60_000 },
};

export default config;