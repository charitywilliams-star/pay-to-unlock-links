# Testing and Results

## Commands

```sh
npm run lint
npm run build
npm test
npm run test:contracts
```

## Checks Run in This Workspace

The following local tests have been run during implementation; rerun the commands above after changes:

- Frontend: wallet network switching for Polygon Amoy and local Hardhat, listing-ID generation, allowance planning, and the empty dashboard preview.
- Backend: exact six-decimal amount parsing, MIME/slug validation, API authentication baseline, GatePayments purchase-event validation, Amoy/local/live transaction opt-in separation, successful/failed receipt verification, cross-listing access denial, and 60-second signed URL issuance after wallet proof.
- Contracts: Hardhat tests for purchase payout/event details, duplicate prevention, listing controls, allowance/balance failures, pause/unpause, and local TestUSDC metadata. ABI tests compare both generated ABI files with the compiled artifacts.
- Frontend production build, backend TypeScript build, Hardhat compilation, and lint passed.

`npm audit --omit=dev --audit-level=moderate` reports zero production vulnerabilities after updating ethers' `ws` dependency to 8.23.1. The full audit still reports advisories in development-only Vitest/Hardhat transitive dependencies. `npm audit fix` was attempted but npm stopped on a Hardhat peer-dependency resolution conflict; no forced major-version upgrade was applied.

These are component/unit tests, not the full acceptance scenario. No GatePayments contract/token addresses are configured by default, so live and local transactions stay disabled. No Supabase project, authenticated integration test, uploaded production file, browser wallet transaction, transaction hash, screenshot, or end-to-end unlock was available or claimed here.

## Remaining Integration Tests

- Supabase sign-up/sign-in, ownership isolation, slug uniqueness, RLS, private storage, and signed URL expiry.
- API receipt verification against a live GatePayments deployment, including wrong network/contract/token/buyer/creator/listing/amount, pending receipts, duplicate event, idempotent retry, and insufficient confirmations.
- Browser workflows with local Hardhat and Polygon Amoy wallets, approval/payment, access denial before purchase, access after verification, and denial to a different wallet.
- Mobile layout and keyboard focus/escape checks in an actual browser.
