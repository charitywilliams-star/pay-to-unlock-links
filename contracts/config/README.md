# Contract configuration

Deployment addresses are configured independently for Polygon Amoy and local Hardhat in `.env`. No GatePayments contract address or token address is assumed or deployed by this project.

Use the generated ABI at `contracts/abi/GatePayments.json` for the application. The local `TestUSDC` address is configured only with `GATEPAYMENTS_MODE=local`; never use it for Polygon Amoy.
