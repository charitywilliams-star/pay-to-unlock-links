# Gate - Pay-to-Unlock Links

Gate is a protected-content prototype with a React/TypeScript frontend, Express API, and Supabase integration. The primary contract is the local `GatePayments.sol` source. The older `PayToUnlockUSDC` deployment is separate and is not used.

GatePayments is the primary integration; `PayToUnlockUSDC` is an older, separate contract and is not used. Contract ABIs are generated from the Solidity artifacts with `npm run export:contract-abis`. The generated GatePayments ABI and the TestUSDC ABI are kept separately in `contracts/abi/`. No GatePayments contract or token address is assumed. The application fails closed until an operator configures and verifies the correct pair. Amoy test transactions have a separate, false-by-default `GATEPAYMENTS_ENABLE_AMOY_TEST_TRANSACTIONS` opt-in that is restricted to chain ID 80002; live transaction flows remain governed by `GATEPAYMENTS_ENABLE_LIVE_TRANSACTIONS`.

## Requirements

- Node.js 20.19+ (tested with Node 24) and npm 10+
- A Supabase project with Auth and PostgreSQL
- A Polygon Amoy RPC URL
- An injected EVM wallet for creator and buyer flows
- Polygon Amoy POL for gas

## Local Setup

1. Install dependencies from the repository root:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env` and configure Supabase. Set the correct GatePayments deployment and token addresses only after verifying them. Keep the Supabase service-role key out of every `VITE_` variable.

3. In Supabase, run `database/migrations/001_initial_schema.sql`, then `database/migrations/002_local_chain_support.sql` in the SQL editor. These create the tables, RLS policies, purchase-recording function, support Polygon Amoy and local Hardhat chain IDs, and create the private `protected-content` bucket. Enable email/password authentication and set the local site and callback URL to `http://localhost:5173`.

4. Start the API and frontend in separate terminals:

   ```sh
   npm run dev:api
   npm run dev
   ```

   The frontend is at `http://localhost:5173`; the API health endpoint is `http://localhost:4000/api/v1/health`. Without Supabase configuration the dashboard opens in a read-only, empty preview; no sample sales or links are seeded.

## Existing Contract and Payment Readiness

The application exposes `/api/v1/chain/readiness` to validate the configured GatePayments bytecode, ABI functions, token relationship, token metadata, chain, and explicit enable flag. Polygon Amoy and local Hardhat use separate configuration. TestUSDC is local-only; local transactions require `GATEPAYMENTS_MODE=local`, local addresses, and `GATEPAYMENTS_ENABLE_LOCAL_TESTS=true`.

No contract is deployed automatically. Before enabling Amoy transactions, verify the GatePayments address, its `usdc()` value, and the token bytecode, name, symbol, decimals, and official identity. The browser checks the listing and purchased mapping, requests exact token allowance with `approve`, and then invokes `purchase`; the backend verifies confirmed `PurchaseCompleted` receipts before recording entitlements.

No GatePayments deployment or payment transaction is claimed. See [docs/remix-deployment.md](docs/remix-deployment.md) for configuration and deployment safety.

## Verification

```sh
npm run lint
npm run build
npm test
npm run test:contracts
```

Backend and browser workflows that require Supabase credentials, an injected wallet, Amoy funds, and a verified deployment must also be tested in the configured environment. See [docs/testing.md](docs/testing.md).

## Project Structure

- `frontend/`: React/Vite dashboard, checkout, wallet, and auth UI
- `backend/`: Express API, validation, transaction verification, and content access
- `contracts/`: GatePayments and local TestUSDC source, tests, and generated ABIs
- `database/migrations/`: Supabase/PostgreSQL schema and security policies
- `docs/`: architecture, API, contract, test, and user documentation
- `documentation/`: academic report draft and evidence placeholders
- `index.html`, `app.js`, and `style.css`: preserved static dashboard baseline and visual reference
- `spec.md`: project requirements supplied with the repository

The repository root `.env` is loaded by the Vite, API, and Hardhat workspaces. Never commit it.
