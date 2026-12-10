# GatePayments deployment configuration

GatePayments is the primary contract for this application. `PayToUnlockUSDC` is an older, separate contract; its address and ABI are not used by the GatePayments frontend or backend. This repository does not deploy anything automatically.

## ABI generation

The ABI files are generated from the source contracts:

```sh
npm run export:contract-abis
```

This writes `contracts/abi/GatePayments.json` and `contracts/abi/TestUSDC.json` from Hardhat compiler artifacts. The ABI test checks the exports against the compiled contract artifacts.

## Polygon Amoy

Set `GATEPAYMENTS_MODE=polygon-amoy`, `POLYGON_AMOY_CHAIN_ID=80002`, `GATEPAYMENTS_CONTRACT_ADDRESS`, and `GATEPAYMENTS_TOKEN_ADDRESS` only after independently verifying the GatePayments deployment and its immutable `usdc()` token. Confirm contract bytecode, token bytecode, six decimals, token name/symbol, and official token identity.

For controlled Amoy testing, keep `GATEPAYMENTS_ENABLE_LIVE_TRANSACTIONS=false` and explicitly set `GATEPAYMENTS_ENABLE_AMOY_TEST_TRANSACTIONS=true`. This test-only switch permits transactions only when `GATEPAYMENTS_MODE=polygon-amoy` and the configured chain ID is exactly 80002; chain readiness also checks the RPC's actual chain ID. It cannot enable Polygon mainnet or another network and does not change the live-transaction setting. Both transaction switches default to `false`.

`GATEPAYMENTS_ENABLE_LIVE_TRANSACTIONS` remains a separate opt-in for live transaction workflows and is never enabled by the Amoy test switch. Local Hardhat continues to use only `GATEPAYMENTS_ENABLE_LOCAL_TESTS`.

The previous PayToUnlockUSDC address must never be copied into `GATEPAYMENTS_CONTRACT_ADDRESS`.

## Local Hardhat

For local manual testing, start a local Hardhat node yourself, deploy the local test contracts manually, and set `GATEPAYMENTS_MODE=local`, `LOCAL_GATEPAYMENTS_CONTRACT_ADDRESS`, and `LOCAL_TESTUSDC_ADDRESS`. Set `GATEPAYMENTS_ENABLE_LOCAL_TESTS=true` only for this environment. This mode uses chain ID 31337 and `TestUSDC` (`Gate Test USDC`, `gUSDC`); it is separate from Amoy settings and does not change Polygon Amoy configuration.
