# User Guide

## Creator

1. Sign up or sign in with email after Supabase is configured.
2. Connect an injected EVM wallet, switch to the configured chain, and sign the profile association challenge. Gate never asks for a seed phrase or private key.
3. Create a draft with a title, optional description, private file, positive six-decimal token amount, and unique lowercase slug.
4. Publishing, pausing, and archiving require a verified GatePayments deployment, an associated wallet, and explicit transaction enablement.
5. Draft creation and private storage require configured Supabase. Contract actions remain disabled until chain readiness passes.
6. Review only API-verified sales, purchases, and dashboard analytics. The conversion denominator is recorded public checkout views.

## Buyer

1. Open a live `/p/<slug>` URL and review the title, description, creator, and token price.
2. Payment stays disabled until GatePayments and its configured token pass chain readiness.
3. When enabled, checkout first checks `purchases` and listing state, asks for exact ERC-20 allowance using `approve`, and then submits `purchase`.
4. Content access requires backend verification of the confirmed `PurchaseCompleted` event and a wallet signature.

Polygon Amoy is a test network. `TestUSDC` is only for local Hardhat testing and must never be configured for Amoy. A buyer may copy or redistribute downloaded content; Gate controls pre-download access, not all downstream redistribution.

## Local Configuration

See the root [README](../README.md) for environment variables, Supabase setup, database migrations, test commands, and deployment configuration. No contract is deployed automatically.
