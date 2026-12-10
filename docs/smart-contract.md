# GatePayments contract integration

## Sources and ABIs

`contracts/src/GatePayments.sol` is the primary contract. Its ABI is generated to `contracts/abi/GatePayments.json`. `contracts/src/TestUSDC.sol` is a six-decimal local test token with its own generated ABI at `contracts/abi/TestUSDC.json`. Regenerate with `npm run export:contract-abis`; the script only compiles and exports artifacts and never deploys.

The GatePayments interface used by the app includes `registerListing(bytes32,uint256)`, `purchase(bytes32)`, `updateListingPrice(bytes32,uint256)`, `setListingActive(bytes32,bool)`, `purchases(bytes32,address)`, and `listings(bytes32)`. Each off-chain link UUID is hashed to a stable `bytes32` listing key. Confirmed contract events are checked by the backend before its database state changes.

The browser checks listing state and prior purchases, reads the ERC-20 allowance, asks the wallet to approve only the exact price if needed, waits for approval confirmation, and then calls `purchase`. The API verifies chain, transaction target/sender, confirmation count, `PurchaseCompleted` event fields, listing state, and the on-chain `purchases` mapping before recording a purchase and entitlement.

## Deployment safety

There is no GatePayments address configured by default. The older `PayToUnlockUSDC` address is not used for GatePayments. Polygon Amoy requires an independently verified deployment and the official Amoy USDC address; local Hardhat uses a separate chain configuration and `TestUSDC` only. All flows are disabled by default. Amoy test transactions use `GATEPAYMENTS_ENABLE_AMOY_TEST_TRANSACTIONS`, restricted to chain ID 80002; live transactions remain separately governed by `GATEPAYMENTS_ENABLE_LIVE_TRANSACTIONS`, and local tests use `GATEPAYMENTS_ENABLE_LOCAL_TESTS`. The app does not deploy contracts.

Do not enable Amoy transactions until the deployed GatePayments address, its `usdc()` result, and token bytecode/metadata/identity have been verified. A token address supplied in `.env` cannot alter the immutable token address in an already deployed GatePayments instance.
