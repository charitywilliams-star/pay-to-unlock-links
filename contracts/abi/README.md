# Generated contract ABIs

- `GatePayments.json` is generated from `contracts/src/GatePayments.sol`.
- `TestUSDC.json` is generated separately from `contracts/src/TestUSDC.sol`.

Run `npm run export:contract-abis` after changing either Solidity source. The export script copies ABI arrays from Hardhat's compiled artifacts; it does not deploy contracts. `TestUSDC` is for local Hardhat testing only and must not be used as an Amoy token.

The older `PayToUnlockUSDC` ABI is not used by the GatePayments integration.
