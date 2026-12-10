# Gate Architecture

## Components

- **Frontend:** React, TypeScript, Vite, preserved Gate CSS, Supabase Auth client, and ethers.js v6. The browser asks the wallet to sign or submit transactions; it never receives Supabase service-role credentials.
- **API:** Express, TypeScript, Zod, rate limits, Helmet, and Supabase's server-side client. It validates user sessions, checks ownership, uploads private files, exposes chain readiness, and verifies GatePayments lifecycle and purchase events before updating records.
- **Database and storage:** Supabase PostgreSQL with RLS, private `protected-content` storage, unique transaction-event constraints, and an atomic database function intended for verified purchase/entitlement records.
- **Contract:** GatePayments ABI is generated from `contracts/src/GatePayments.sol`. Address and token configuration are separate for Polygon Amoy and local Hardhat. No address is assumed, and TestUSDC is local-only.

## Readiness and Access Boundary

```mermaid
sequenceDiagram
  participant B as Buyer browser
  participant W as Buyer wallet
  participant C as Configured GatePayments contract
  participant A as Gate API
  participant D as Supabase database/storage
  B->>A: Request readiness
  A->>C: Read bytecode, usdc(), ABI and listing state
  A->>C: Read token code and metadata
  A-->>B: Return readiness blockers
  Note over B,C: New transactions enabled only after configured verification and opt-in
  Note over A,D: Read-only receipt verification checks chain and event; disabled payment opt-in does not block recording a previously confirmed purchase
  B->>A: Request wallet challenge for protected content
  B->>W: Sign one-time access challenge
  B->>A: Submit challenge signature
  A->>D: Recheck entitlement, create 60-second signed URL
  A-->>B: Short-lived URL
```

## Trust Boundaries

- The connected wallet is the transaction signer; Gate does not custody keys or request seed phrases.
- Browser callbacks and submitted hashes are untrusted. Only the API's configured chain provider, confirmed `PurchaseCompleted` event, matching listing/buyer, and current GatePayments listing state can create a purchase or entitlement.
- The service-role key is server-only. Browser database access is limited by RLS; link writes and transaction recording are mediated by the API.
- Protected object paths are not returned by public listing routes. Storage bucket is private; downloads require a confirmed purchase for the exact link and wallet, plus a fresh wallet signature. Signed download URLs expire after 60 seconds.
- Live transactions remain disabled until a GatePayments deployment and its official token are independently verified and configured. Local Hardhat and TestUSDC settings do not reuse Amoy addresses.

## Current Limits

Wallet challenges are held in process memory and are suitable only for a single-instance academic prototype. A multi-instance deployment should use a short-lived shared nonce store. Checkout views are simple request counts and can be inflated; they are not a fraud-resistant analytics signal. No admin moderation, file malware scanning, password reset UI, or production hosting configuration is included.
