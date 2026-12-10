GATE --- Pay-to-Unlock Links
Software Requirements and Technical Specification (spec.md)
Project type: Final-year Web3 / Information Technology project
Repository:
https://github.com/charitywilliams-star/pay-to-unlock-links\
Product name: Gate
Target blockchain: Polygon Amoy testnet
Chain ID: 80002
Primary contract source: contracts/src/GatePayments.sol
Deployment addresses: intentionally blank until independently verified.
Specification status: GatePayments is the primary integration. The older
PayToUnlockUSDC deployment is separate and must not be used. TestUSDC is local
Hardhat-only. Polygon Amoy and local Hardhat configuration are isolated, and
transactions remain disabled until matching addresses and token are verified.

1. Instructions to the IDE coding agent
   You are the implementation agent for Gate, a Web3 application that
   allows a creator to publish a paid access link to digital content. A
   buyer visits the public link, pays the displayed amount in the verified
   configured token on Polygon Amoy, and receives access only after the payment is
   independently verified.
   1.1 First task: inspect before changing
1. Inspect the complete repository and identify every file, folder,
   dependency, script, and existing implementation.
1. Treat the current index.html, style.css, and app.js as the
   existing baseline. The public repository currently exposes these
   files.
1. Preserve the current Gate visual identity and dashboard layout. Do
   not replace the design with a generic template.
1. Create a brief implementation plan and a repository inventory before
   making large changes.
1. Do not delete or overwrite working UI elements without a clear
   reason. Refactor incrementally and keep the app runnable after each
   milestone.
1. If the checked-out repository differs from the files described here,
   trust the actual checked-out files, document the difference, and
   adapt this specification without silently discarding user work.
   1.2 Existing interface to preserve
   The current index.html establishes: - Brand: gate / Gate --
   Creator links. - Sidebar navigation: Overview, Links, Purchases,
   Analytics. - Creator dashboard header and wallet control. - Four summary
   cards: Revenue, Unlocks, Conversion, Active links. - Revenue chart and
   recent payment activity. - "Your links" list with search and status
   filtering. - Create-a-paid-link modal with title, destination URL, USDC
   price, and custom slug. - Toast notifications.

The current style.css uses a restrained green-and-neutral palette, DM
Sans and Manrope typography, responsive dashboard styling, and Lucide
icons. Preserve the look and feel, spacing, component hierarchy, and
responsive behavior. Extend the design for new screens and states rather
than redesigning it.

The current app.js provides basic modal open/close, search, status
filtering, mobile navigation, copy-link feedback, and a create-form
toast. These are interface interactions only. The form currently does
not persist a link, create a blockchain record, or process a payment.
Replace demo-only behavior with real application logic while retaining
equivalent user interactions.

The existing dashboard contains hardcoded sample names, amounts, counts,
dates, and links. Mark sample content clearly in development/demo mode.
Never present seeded sample values as real blockchain activity.

2. Product overview
   2.1 Product summary
   Gate is a creator-focused pay-to-unlock platform. A creator uploads or
   selects a digital item, sets a price in the configured payment token,
   and publishes a unique URL. A buyer can view the listing and pay once to
   unlock protected content. The creator receives payment directly through
   the existing smart contract, without Gate taking a platform percentage.

2.2 Problem statement
Independent creators often rely on manual payment confirmation and manually
sharing files or private links. This can be slow, difficult to audit, and
vulnerable to sharing mistakes. Gate is intended to verify the GatePayments
`PurchaseCompleted` event before granting access to protected content.

2.3 Aim
To design and implement a Web3 application that enables creators to publish
paid content links and allows buyers to unlock content after a backend
independently verifies payment on Polygon Amoy.

2.4 Objectives

1. Provide a creator dashboard for managing paid content links.
2. Allow creators to create, edit, pause, and archive paid links.
3. Store protected content securely so it is not publicly accessible before purchase.
4. Connect a compatible browser wallet.
5. Accept the verified configured token through the existing smart contract.
6. Verify payment from Polygon Amoy receipt data and the deployed event before access.
7. Record creator, link, buyer, and transaction information in a database.
8. Display payment history and accurate dashboard analytics.
9. Provide a public checkout page and a post-payment content-access page.
10. Test the core workflows, access controls, and payment verification.

2.5 Intended users

- Creator: registers, connects a wallet, uploads content, sets a price, publishes links, and reviews sales.
- Buyer: opens a paid link, reviews its description and price, connects a wallet, pays, and accesses content.
- Administrator / project operator: manages configuration and operational issues if an admin feature is included.

3. Recommended technology stack
   Use a TypeScript-based stack with a clear separation between frontend,
   backend, database, and blockchain.
   Layer Recommended technology Purpose
   Frontend React + TypeScript + Vite Interactive application UI

Styling Existing CSS migrated Preserve Gate design carefully; CSS Modules
optional

Wallet / EVM ethers.js v6 Wallet connection and
contract interaction

Backend Node.js + Express + API, authorization,
TypeScript content access, payment
verification

Database PostgreSQL Users, links, payment
(Supabase-hosted is records, metadata
acceptable)

Authentication Supabase Auth Email authentication
and session management

File storage Supabase private Protected content files
Storage bucket

Smart contracts Solidity Payment settlement and
on-chain purchase
record

Contract development Hardhat + TypeScript Compile, test, deploy,
verify

Contract libraries OpenZeppelin Contracts Safe, standard contract
components

Validation Zod Validate API and form
input

Testing Vitest, React Testing Unit and integration
Library, Supertest, testing
Hardhat tests

API documentation OpenAPI / Swagger Document backend
endpoints
Version control Git and GitHub Source control and
project history
3.1 Stack selection rules

- Keep the existing HTML/CSS as the visual reference. Convert the
  interface to React components only as needed.
- Do not introduce multiple competing frontend frameworks.
- Keep private server credentials out of frontend code.
- Use environment variables for RPC URLs, database credentials,
  Supabase service credentials, and deployment keys.
- Use a managed PostgreSQL service for the student project to reduce
  infrastructure complexity, but keep the schema portable to ordinary
  PostgreSQL.
- Do not store private content in a public bucket or expose permanent
  public storage URLs.
- Do not use a backend private key to impersonate a creator or sign
  user transactions.
  3.2 Proposed repository structure
  Adapt to the existing repository instead of blindly replacing it.
  gate/
  ├── frontend/
  │ ├── src/
  │ │ ├── app/
  │ │ ├── components/
  │ │ ├── features/
  │ │ │ ├── auth/
  │ │ │ ├── dashboard/
  │ │ │ ├── links/
  │ │ │ ├── checkout/
  │ │ │ ├── purchases/
  │ │ │ └── analytics/
  │ │ ├── lib/
  │ │ ├── styles/
  │ │ └── main.tsx
  │ └── index.html
  ├── backend/
  │ └── src/
  │ ├── config/
  │ ├── middleware/
  │ ├── modules/
  │ ├── routes/
  │ ├── services/
  │ └── server.ts
  ├── contracts/
  │ ├── contracts/
  │ ├── scripts/
  │ ├── test/
  │ └── hardhat.config.ts
  ├── database/
  │ ├── migrations/
  │ └── seed/
  ├── docs/
  │ ├── architecture.md
  │ ├── api.md
  │ └── diagrams/
  ├── .env.example
  ├── .gitignore
  ├── README.md
  └── spec.md
  The agent may use a simpler monorepo arrangement if it is more
  appropriate, but must preserve clear boundaries and document the final
  structure.

4. Scope
   4.1 Minimum viable product (must implement)
1. Email sign-up, sign-in, and sign-out.
1. Creator profile and wallet address association.
1. Wallet connection and Polygon Amoy network validation.
1. Create a paid link with title, description, protected file, price,
   and unique slug.
1. Private content storage.
1. Public checkout page for each live link.
1. USDC approval and payment transaction flow.
1. Smart contract payment settlement to the creator.
1. Backend verification of transaction receipt and emitted contract
   event.
1. Unlock entitlement creation only after verified payment.
1. Secure content delivery to an authorized buyer.
1. Creator links list with Live, Draft, Paused, and Archived statuses.
1. Purchases and transaction history.
1. Dashboard metrics calculated from verified records.
1. Search, status filtering, loading, error, and empty states.
   4.2 Optional enhancements (only after MVP works)

- Multiple file attachments per link.
- Link expiration date.
- Maximum number of purchases.
- Discount codes.
- Creator profile/public storefront.
- Download limits.
- Email notifications.
- CSV export.
- Admin moderation screen.
  Do not build optional enhancements before the full purchase-to-unlock
  workflow works reliably.
  4.3 Out of scope
- Mainnet payments or real-money financial services.
- Fiat payment processing.
- Custodial wallets or storing user seed phrases.
- Cross-chain payments.
- Platform token or speculative token features.
- NFT minting.
- Automated tax, legal, or regulatory services.
- Guaranteed copyright protection after a buyer downloads content.
  This is a testnet academic prototype. Testnet tokens have no real
  monetary value. Clearly label the application as a testnet
  demonstration.

5. Functional requirements
   FR-01: Authentication

- A visitor can register and sign in using email authentication.
- Authenticated users can sign out.
- A user can view and update their display name.
- API requests must be tied to the authenticated user identity.
- The frontend must not trust a user ID supplied in a request body
  when the session token identifies the user.
- Wallet addresses must be validated and stored in checksum-normalized
  form.
  Acceptance: A newly registered user can sign in, see an empty
  creator dashboard, and sign out. A different user cannot read or modify
  their private records.
  FR-02: Wallet connection
- Support injected EVM wallets such as MetaMask.
- Display connected wallet address in shortened form.
- Detect the active chain.
- Require Polygon Amoy (chain ID 80002) for payment actions.
- Prompt the user to switch networks where supported.
- Listen for account and chain changes and update UI state.
- Never request or store a seed phrase or private key.
  Acceptance: The app clearly shows disconnected, connected,
  wrong-network, and wallet-error states.
  FR-03: Create a paid link
  Creator form fields: - Content title (required, 3--100 characters). -
  Short description (optional, maximum 500 characters). - Protected file
  (required; PDF, image, or other explicitly allowed formats). - Price in
  USDC (required; positive and within configured limits). - Custom slug
  (required; lowercase letters, digits, hyphens; 3--50 characters). -
  Optional cover image.

Rules: - Slugs must be unique. - Validate file type and size on both
frontend and backend. - A newly created link starts as Draft until the
creator explicitly publishes it. - Store the file in private storage. -
The creator must own the link to edit, publish, pause, or archive it. -
Do not store the actual protected file URL in public link responses.

Acceptance: A creator can create a draft, see it in their dashboard,
and publish it. Duplicate slugs and invalid prices are rejected with
understandable messages.
FR-04: Public checkout

- Each published link has a stable public route such as /p/:slug.
- Show creator display name, content title, description, price, and
  supported payment network.
- Do not expose the protected file or its private storage key.
- Show a clear "Connect wallet" or "Pay to unlock" action.
- Explain that payment occurs on Polygon Amoy testnet and that test
  assets have no real value. Do not label the configured token as USDC until its code and metadata are verified.
- Reject links that are paused, archived, unpublished, or not found.
  Acceptance: An unauthenticated visitor can view listing information
  but cannot fetch protected content.
  FR-05: Payment
  Payment flow: 1. Buyer opens the public checkout page. 2. Frontend
  fetches current listing data from backend. 3. Buyer connects a wallet
  and confirms Polygon Amoy network. 4. Frontend reads the exact price and
  payment details from the backend and contract configuration. 5. Buyer
  approves the payment contract to spend the required USDC amount, if
  allowance is insufficient. 6. Buyer calls the purchase function on the
  Gate payment contract. 7. Wallet presents transaction details for user
  confirmation. 8. Frontend waits for transaction inclusion and displays
  pending state. 9. Backend independently checks the transaction receipt,
  chain ID, contract address, event, buyer, link ID, amount, recipient,
  and confirmation status. 10. Backend records the verified purchase and
  creates an entitlement. 11. Buyer is redirected to the unlock page.

Rules: - Never trust a frontend success message as proof of payment. -
Never grant access based only on a transaction hash submitted by a
browser. - Reject a receipt from a different chain or contract. - Reject
a payment amount that does not exactly match the expected amount. -
Reject replayed transaction hashes and duplicate purchase events. -
Handle user rejection, insufficient balance, insufficient allowance,
network errors, reverted transactions, and pending transactions. - Use
integer token base units. Do not use JavaScript floating-point
arithmetic for token amounts.

Acceptance: A valid testnet payment creates one purchase and one
entitlement. A failed, pending, incorrect, or unrelated transaction
creates no entitlement.
FR-06: Unlock and content access

- Only a verified purchase associated with the buyer wallet can unlock
  content.
- Entitlement must be checked by the backend on every protected
  content request.
- Backend generates a short-lived signed download URL or streams the
  file after authorization.
- Signed URLs must expire quickly and must not be saved as permanent
  public links.
- A buyer can revisit their purchase page and regain access after
  re-authentication / wallet ownership verification as designed.
- Do not expose a creator's storage bucket or service-role key to the
  browser.
  Acceptance: A buyer with a verified entitlement can access the file.
  A non-buyer, another wallet, or an expired/invalid entitlement cannot.
  FR-07: Link management
- Creator can list their links.
- Creator can search by title or slug.
- Creator can filter by Live, Draft, Paused, and Archived.
- Creator can copy the public URL.
- Creator can pause and resume a link.
- Creator can archive a link.
- Creator can edit title and description.
- Price changes apply to future purchases only; existing purchases
  remain valid.
- Slugs cannot be changed to collide with an existing slug.
- Pausing or archiving a link must not remove existing buyer
  entitlements.
  FR-08: Purchases and activity
- Creator can view purchases associated with their links.
- Buyer can view their own purchases.
- Display transaction hash, amount, date, link title, buyer wallet
  (shortened), and status.
- Statuses include Pending, Confirmed, Failed, and Reversed only if
  reversal support is actually implemented.
- Provide a Polygon Amoy explorer link for confirmed transaction hashes.
- Do not invent buyer names; use wallet address unless the buyer
  voluntarily provides a display name.
  FR-09: Dashboard and analytics
  Dashboard metrics must be calculated from database records that have
  passed blockchain verification: - Total confirmed revenue (USDC). -
  Number of successful unlocks. - Active published links. - Conversion
  rate, with its denominator clearly defined (e.g. completed checkout
  attempts or tracked checkout views). - Revenue over selectable
  periods. - Recent confirmed payments.

Do not count drafts, failed transactions, pending transactions,
duplicate events, or unverified client-side values as revenue.

All charts must show real values from the API. If no data exists, show a
useful empty state rather than fabricated metrics.
FR-10: Navigation and responsive behavior

- Existing Overview, Links, Purchases, and Analytics navigation must
  lead to real views.
- Preserve responsive mobile sidebar behavior.
- Every button must have a meaningful action.
- Add accessible labels, keyboard focus, modal focus management, and
  Escape-to-close behavior.
- Use loading indicators and actionable error messages.

6. Smart contract specification
   6.1 Network configuration

- Primary source: `contracts/src/GatePayments.sol`.
- Polygon Amoy uses chain ID 80002 and gas token POL. Its GatePayments contract
  and token addresses must be independently verified and explicitly configured.
- Local Hardhat uses chain ID 31337 and a separate RPC/address configuration.
  `contracts/src/TestUSDC.sol` is for local testing only and must never be used
  on Polygon Amoy.
- The older `PayToUnlockUSDC` contract and its ABI/address are separate and
  must not be used by the GatePayments integration.
- Generate independent source-matched ABIs with `npm run export:contract-abis`.
- Do not deploy contracts automatically. Keep local and Amoy transactions
  disabled until their matching address/token checks pass and an operator opts in.

  6.2 GatePayments responsibilities

- Use `registerListing`, `purchase`, `updateListingPrice`, `setListingActive`,
  `purchases`, and `listings` from the generated GatePayments ABI.
- Register a stable `bytes32` listing key whose creator and token price are
  checked by the contract; never trust a buyer-supplied amount or creator.
- Before `purchase`, inspect listing and prior-purchase state and approve only
  the exact token allowance required.
- Verify `PurchaseCompleted` event fields against the configured contract,
  chain, token, buyer, creator, listing, and expected amount before granting
  an entitlement. The database must reject duplicate transaction log entries.

  6.3 Integration requirements

- Use ethers.js v6. Polygon Amoy and local Hardhat must use separate
  configuration and must not share deployment addresses.
- Verify contract bytecode, `usdc()` result, token code, name, symbol, and six
  decimals before enabling transaction flows. On Amoy, confirm official token
  identity. On local Hardhat, accept only the local TestUSDC.
- Require the explicit network-specific opt-in flag and fail closed by default.

  6.4 Payment event and backend verification
  The backend must independently verify a successful receipt on the configured
  chain, the GatePayments contract, sufficient confirmations, and the actual
  `PurchaseCompleted` event. Compare event fields to trusted database and chain
  state. Reject duplicate events and create purchase/entitlement records
  atomically. Browser transaction callbacks are never evidence of payment.
  6.5 Listing integrity
  Do not allow a buyer to pay an arbitrary amount or creator address supplied
  only by the browser. GatePayments registers listing IDs, creators, and prices
  on chain and enforces them on purchase. 7. Data model
  Use PostgreSQL with UUID primary keys unless an on-chain identifier is
  required.
  7.1 profiles
  Field Type Notes
  id UUID Same identity as auth user
  display_name text User-visible name
  username text, unique Optional public handle
  wallet_address varchar(42) Verified EVM address
  created_at timestamptz Creation time
  updated_at timestamptz Update time
  7.2 content_links
  Field Type Notes
  id UUID Primary key
  creator_id UUID FK to profiles
  title varchar(100) Required
  description varchar(500) Optional
  slug varchar(50) Unique public slug
  price_minor bigint Configured token base units (6 decimals only after verification)
  currency varchar(20) USDC only after official address and metadata verification
  status enum draft/live/paused/archived
  storage_path text Private storage object key
  cover_path text Optional private/public-safe cover path
  contract_listing_id varchar On-chain listing ID
  created_at timestamptz Creation time
  updated_at timestamptz Update time
  7.3 purchases
  Field Type Notes
  id UUID Primary key
  link_id UUID FK to content_links
  creator_id UUID FK to profiles
  buyer_wallet varchar(42) Verified wallet
  amount_minor bigint Exact verified token base units
  token_address varchar(42) Configured token address; must match verified USDC
  chain_id bigint Must be 80002 (Polygon Amoy)
  tx_hash varchar(66), unique Transaction hash
  log_index integer Event log index
  block_number bigint Receipt block
  status enum pending/confirmed/failed
  confirmed_at timestamptz Nullable
  created_at timestamptz Creation time

Add a unique constraint on (tx_hash, log_index) to prevent duplicate
event processing.
7.4 entitlements
Field Type Notes
id UUID Primary key

purchase_id UUID Unique FK to purchases

link_id UUID FK to content_links

buyer_wallet varchar(42) Authorized buyer

granted_at timestamptz Time granted
revoked_at timestamptz Nullable; only if
policy supports
revocation
7.5 checkout_events (optional analytics)
Store privacy-minimized checkout views and attempts for conversion
calculation. Avoid collecting unnecessary personal data. Define
retention and analytics rules.
7.6 Database rules

- Add foreign keys, indexes, not-null constraints, and uniqueness
  constraints.
- Index content_links.creator_id, content_links.slug,
  purchases.link_id, purchases.buyer_wallet, purchases.tx_hash,
  and entitlements.buyer_wallet.
- Enforce row-level security if using Supabase directly from the
  browser.
- Prefer backend-mediated access for protected storage and payment
  verification.
- Never rely only on frontend route guards for authorization.

8. Backend API requirements
   Use versioned routes under /api/v1.
   Method Endpoint Purpose
   GET /health Health check

GET /api/v1/me Current authenticated
profile

PATCH /api/v1/me Update profile

POST /api/v1/me/wallet Associate / verify
wallet

GET /api/v1/links Creator's links

POST /api/v1/links Create draft link

GET /api/v1/links/:id Creator-owned link
details

PATCH /api/v1/links/:id Edit link

POST /api/v1/links/:id/publish Publish link

POST /api/v1/links/:id/pause Pause link

POST /api/v1/links/:id/archive Archive link

GET /api/v1/public/links/:slug Public listing details

POST /api/v1/purchases/verify Verify transaction hash
and create purchase

GET /api/v1/purchases Current user's
purchases

GET /api/v1/creator/purchases Creator sales

GET /api/v1/creator/analytics Verified dashboard
metrics
GET /api/v1/content/:linkId/access Check entitlement and
issue short-lived
access
8.1 API standards

- Validate request bodies, path parameters, and query parameters with
  Zod.
- Return consistent JSON error objects with safe messages and request
  IDs.
- Use appropriate HTTP status codes.
- Authenticate protected endpoints.
- Enforce creator ownership on every creator endpoint.
- Apply rate limits to authentication-sensitive and public endpoints.
- Never return private storage paths or service credentials.
- Use idempotent transaction verification: retrying the same valid
  transaction must not create a second purchase.
- Log security-relevant events without logging secrets or full
  sensitive file contents.
  Example error shape:
  {
  "error": {
  "code": "PAYMENT_NOT_CONFIRMED",
  "message": "The payment has not been confirmed yet.",
  "requestId": "server-generated-id"
  }
  }

9. User journeys
   9.1 Creator journey
1. Creator opens Gate.
1. Creator registers or signs in.
1. Creator connects an EVM wallet.
1. App checks that the wallet is on Polygon Amoy.
1. Creator selects "Create link".
1. Creator enters title, description, file, USDC price, and slug.
1. Backend validates data and stores file privately.
1. Creator reviews and publishes the link.
1. App registers or confirms the listing on-chain according to the
   contract design.
1. Creator copies and shares the public link.
1. Creator monitors verified sales in the dashboard.
   9.2 Buyer journey
1. Buyer opens a shared Gate URL.
1. App displays public content information and price.
1. Buyer connects wallet.
1. App checks Polygon Amoy and validates token bytecode and metadata.
1. Buyer approves the verified token allowance only after verification.
1. Buyer confirms purchase in wallet only after ABI integration is enabled.
1. App displays pending status while the transaction is processed.
1. Backend verifies the configured-chain receipt and GatePayments PurchaseCompleted event.
1. Backend creates purchase and entitlement records.
1. Buyer sees the unlocked content and can revisit it later after
   authorization.
   9.3 Failure journey
   If payment fails or is not confirmed: - Keep the content locked. -
   Explain the current state. - Allow the buyer to retry after checking
   wallet/network/balance. - Do not create an entitlement. - Do not show a
   success message before backend verification. - Preserve the transaction
   hash for support/debugging where appropriate.
1. UI and design requirements
   10.1 Preserve current design
   Keep: - Gate wordmark and brand style. - Green primary action color and
   neutral background. - DM Sans and Manrope font pairing. - Existing card
   and sidebar visual language. - Existing dashboard layout and responsive
   behavior. - Lucide icon family.
   10.2 Screens to implement
1. Sign up / Sign in.
1. Creator dashboard.
1. Links management.
1. Create / Edit paid link modal or page.
1. Public checkout page.
1. Wallet connection and network state.
1. Payment pending / success / failure states.
1. Unlocked content page.
1. Purchases page.
1. Analytics page.
1. Profile / wallet settings.
1. Not found / unavailable link page.
   10.3 UI state requirements
   Every data-driven screen must support: - Initial loading state. - Empty
   state. - Success state. - Error state. - Disabled action state. - Mobile
   layout.

Do not leave decorative buttons that appear functional but do nothing.
If a feature is not yet implemented, hide it or mark it clearly as
unavailable in the development build. 11. Security, privacy, and reliability

1. Never request, store, or transmit wallet seed phrases or private
   keys.
2. Never put database service-role keys, RPC secrets, or backend
   secrets in frontend bundles.
3. Use HTTPS in deployed environments.
4. Validate all uploaded files on the server; enforce file size limits
   and allowed MIME types.
5. Store protected content in private storage.
6. Authorize every content download on the server.
7. Use short-lived signed URLs or authenticated streaming.
8. Verify all payment details server-side against the configured chain
   and contract.
9. Prevent replay and duplicate processing with database uniqueness and
   idempotency.
10. Normalize and validate wallet addresses.
11. Use rate limiting and secure CORS configuration.
12. Avoid exposing internal stack traces to end users.
13. Keep dependencies updated and run vulnerability checks.
14. Do not store more buyer personal data than necessary.
15. Document the limitations of downloadable content: after legitimate
    access, a buyer may copy or redistribute a file. Gate controls
    access before download; it cannot guarantee prevention of all
    redistribution.
16. Use only testnet assets for this academic prototype.
17. Add a visible testnet notice near payment actions.
18. Treat third-party URLs and uploaded file metadata as untrusted
    input.
19. Environment configuration
    Create .env.example with placeholders only:
    NODE_ENV=development
    PORT=4000
    FRONTEND_URL=http://localhost:5173
    API_BASE_URL=http://localhost:4000

DATABASE_URL=
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

POLYGON_AMOY_RPC_URL=
POLYGON_AMOY_CHAIN_ID=80002
GATEPAYMENTS_MODE=polygon-amoy
GATEPAYMENTS_CONTRACT_ADDRESS=
GATEPAYMENTS_TOKEN_ADDRESS=
GATEPAYMENTS_ENABLE_LIVE_TRANSACTIONS=false
LOCAL_RPC_URL=http://127.0.0.1:8545
LOCAL_GATEPAYMENTS_CONTRACT_ADDRESS=
LOCAL_TESTUSDC_ADDRESS=
GATEPAYMENTS_ENABLE_LOCAL_TESTS=false
Rules: - .env must be in .gitignore. - .env.example must contain
no real credentials. Do not configure or use a deployment private key for
this project. When contract addresses are absent or invalid, keep transactions
disabled and report the readiness blockers. Never commit a wallet private key
or recovery phrase. TestUSDC is local-only. 13. Testing requirements
13.1 GatePayments contract integration tests
Test source-generated GatePayments and TestUSDC ABIs independently. Exercise
listing registration/update/status, approval, payout/event, duplicate purchase,
and authorization edge cases on local Hardhat. Test Amoy only after the actual
GatePayments and official token addresses have been verified and enabled.
13.2 Backend tests
Test: - Authentication required. - Creator ownership enforcement. -
Duplicate slug rejection. - Invalid input rejection. - Private storage
access restrictions. - Valid PurchaseCompleted receipt verification. - Wrong
chain rejection. - Wrong contract rejection. - Wrong token, buyer, creator,
link, or amount rejection. - Failed receipt rejection. - Pending
receipt handling. - Duplicate transaction/event rejection. - Idempotent
retries. - Entitlement created only after verification. - Unauthorized
content access rejected.
13.3 Frontend tests
Test: - Sign-in and sign-up validation. - Dashboard loading and empty
states. - Create link validation. - Search and filters. - Modal keyboard
behavior. - Wallet disconnected and wrong-network states. - Payment
pending, success, and failure states. - Locked and unlocked content
states. - Mobile navigation.
13.4 End-to-end acceptance scenario
A successful end-to-end demonstration must prove: 1. Creator signs in
and connects a Polygon Amoy wallet. 2. Creator creates and publishes a paid
link with a private test file. 3. A separate buyer wallet opens the
public link. 4. Buyer cannot access the file before paying. 5. Buyer
pays the exact amount in a verified Polygon Amoy token. 6. The transaction is
visible on Polygon Amoy explorer. 7. Backend verifies the transaction and
creates one purchase record and entitlement. 8. Buyer can access the
protected file. 9. Creator dashboard shows the verified sale and correct
amount. 10. A second unauthorized wallet cannot access the buyer's
protected file.

Record screenshots, test results, transaction hashes, contract address,
and deployment date for the academic Chapter Four evidence. Do not
include private keys or secret credentials in screenshots. 14. Implementation milestones
Build in small, reviewable phases. Do not attempt to generate the entire
system in one large code change.
Milestone 0 --- Repository audit

- Inspect current files and Git history.
- Run the existing app.
- Record existing UI behavior and defects.
- Create an implementation plan.
- Confirm whether the existing project can be run locally.
  Exit condition: Baseline documented; existing design preserved.
  Milestone 1 --- Frontend foundation
- Set up React, TypeScript, and Vite.
- Migrate current dashboard incrementally.
- Preserve CSS and responsive layout.
- Implement real route/view navigation and reusable components.
- Add loading, empty, and error states.
  Exit condition: Existing dashboard look and core navigation work
  without hardcoded claims of live activity.
  Milestone 2 --- Authentication and database
- Configure Supabase Auth and PostgreSQL.
- Create migrations and access policies.
- Implement profile and wallet association.
- Connect dashboard to API data.
  Exit condition: Users can register, sign in, and see only their own
  records.
  Milestone 3 --- Link and private content management
- Implement upload validation and private storage.
- Create, edit, publish, pause, and archive links.
- Implement unique slug generation and public listing page.
  Exit condition: A creator can publish a link and a visitor can see
  its public details without seeing protected content.
  Milestone 4 --- GatePayments contract integration
- Generate `GatePayments.json` and `TestUSDC.json` from their matching compiled
  source artifacts and keep local and Polygon Amoy configuration separate.
- Verify the selected GatePayments and token deployment before enabling
  transaction flows. Do not deploy automatically.
  Exit condition: source-matched ABIs and readiness checks are in place.
  Milestone 5 --- Checkout and payment verification
- Connect frontend wallet.
  - Implement exact token allowance and GatePayments purchase flow only after
    deployment readiness passes.
  - Implement backend `PurchaseCompleted` receipt/event verification.
- Add idempotent purchase recording.
  Exit condition: Only verified payment can create an entitlement.
  Milestone 6 --- Content unlocking
- Implement entitlement checks.
- Implement short-lived download authorization.
- Build buyer purchase history.
  Exit condition: Valid buyer can access content; unauthorized user
  cannot.
  Milestone 7 --- Analytics, hardening, and documentation
- Calculate dashboard values from verified data.
- Complete automated tests.
- Test mobile layouts and error cases.
- Document setup, architecture, API, contract, and deployment.
- Capture evidence for the final-year report.
  Exit condition: Acceptance scenario passes and documentation matches
  implemented behavior.

15. Definition of done
    The project is not complete merely because the dashboard renders. The
    MVP is complete only when:

- The app runs from documented setup instructions.
- Authentication works.
- Wallet connection and Polygon Amoy network checks work.
- A creator can create and publish a paid link.
- Protected content is not publicly accessible.
- A buyer can pay only after the configured token is verified and the deployed
  ABI/payment event mapping is implemented.
- Backend independently verifies the on-chain event.
- One verified purchase creates one entitlement.
- The buyer can access the protected content.
- Creator and buyer histories show accurate records.
- Dashboard metrics are calculated from verified records.
- Core contract, API, and UI tests pass.
- No secrets are committed.
- The README and documentation accurately describe the delivered
  system.

16. Academic project documentation alignment (Chapters 1--5)
    The academic report must describe the system actually implemented. Do
    not write that a feature works until it has been implemented and tested.
    Chapter One --- Introduction
    Include: - Background of the study: digital content monetisation, online
    payments, and blockchain. - Statement of the problem: manual payment
    confirmation, delayed delivery, and limited payment transparency. - Aim
    and objectives (Section 2.3--2.4). - Research questions derived from the
    objectives. - Significance to creators, buyers, students, and
    developers. - Scope and limitations. - Definition of key terms:
    blockchain, smart contract, USDC, wallet, transaction hash, entitlement,
    and testnet.
    Chapter Two --- Literature Review
    Include: - Overview of digital content monetisation. - Overview of
    blockchain and Ethereum. - Smart contracts and ERC-20 tokens. -
    Stablecoins and testnet assets. - Decentralised payment systems. -
    Access control and secure digital content delivery. - Review of related
    systems and comparison criteria. - Identified research / system gap. -
    Conceptual framework.

Use genuine academic and official technical sources. Cite every borrowed
idea and do not invent authors, journals, dates, or findings.
Chapter Three --- System Analysis and Design
Include: - Research/development methodology. - Analysis of the
existing/manual process. - Proposed system and requirements. -
Functional and non-functional requirements. - System architecture
diagram. - Use-case diagram. - Activity or flowchart diagram for creator
and buyer journeys. - Sequence diagram for payment and verification. -
ER diagram and database dictionary. - Smart contract design and security
considerations. - Interface design.
Chapter Four --- Implementation and Testing
Include: - Development environment and technology stack. -
Implementation of frontend, backend, database, and smart contract. -
Screenshots of actual implemented screens. - Polygon Amoy deployment
information for the existing contract (address, chain ID, verified deployment transaction if available). - Test
cases, expected results, actual results, and pass/fail status. -
Demonstration of a verified test purchase. - Discussion of results and
limitations.

Never fabricate screenshots, test results, transaction hashes,
deployment addresses, or performance measurements.
Chapter Five --- Summary, Conclusion, and Recommendations
Include: - Summary of the project. - Extent to which each objective was
achieved. - Conclusion based on observed implementation and tests. -
Limitations. - Recommendations and future improvements.
Additional front matter / back matter
Prepare as required by the institution: - Title page. - Declaration. -
Certification / approval page. - Dedication. - Acknowledgements. -
Abstract. - Table of contents. - List of figures and tables. -
References. - Appendices (selected source code, test cases, user guide,
and relevant deployment evidence). 17. Research questions for the project

1. How can blockchain technology be applied to improve transparency in
   paid digital-content access?
2. How can a smart contract automate USDC payments from buyers to
   creators?
3. How can a system verify blockchain payments before granting access
   to protected digital content?
4. How can creators manage paid links and monitor confirmed purchases
   through a dashboard?
5. Required developer documentation
   The agent must maintain: - README.md: project overview, prerequisites,
   installation, environment setup, commands, and test instructions. -
   spec.md: this specification, updated when approved scope changes. -
   docs/architecture.md: architecture and component responsibilities. -
   docs/api.md: API endpoint documentation. - docs/smart-contract.md:
   contract functions, events, deployment, and verification. -
   docs/testing.md: test strategy and actual results. -
   docs/user-guide.md: creator and buyer usage instructions. - Database
   migrations and seed scripts. - .env.example.
6. Agent operating rules
7. Work one milestone at a time.
8. Before each milestone, state the files to be created or changed and
   why.
9. Do not overwrite the existing dashboard design without approval.
10. Do not fabricate test results or blockchain transactions.
11. Do not hardcode sample dashboard metrics into production views.
12. Keep secrets out of source control.
13. Add tests alongside each major feature.
14. Run lint, type checks, tests, and build after each milestone.
15. Report commands run and their actual outcomes.
16. If a requirement is ambiguous or conflicts with the existing code,
    explain the conflict and propose the smallest safe decision before
    proceeding.
17. Keep the code understandable and suitable for a final-year project
    that the student must be able to explain and defend.
18. Update the README and technical documentation as implementation
    changes.
    Start now with Milestone 0 only. Inspect the repository, run the
    existing project, report the actual structure and current behavior, and
    propose the implementation plan. Do not start a broad rewrite until the
    audit is complete.
19. Official technical references
    Use current official documentation during implementation and verify
    network/token details before deployment:

- Polygon networks and Amoy:
  https://docs.polygon.technology/pos/reference/rpc-endpoints/
- OpenZeppelin Contracts: https://docs.openzeppelin.com/contracts/
- Hardhat: https://hardhat.org/docs
- ethers.js: https://docs.ethers.org/
- Supabase documentation: https://supabase.com/docs
- Circle USDC contract addresses:
  https://developers.circle.com/stablecoins/usdc-contract-addresses
- Polygon Amoy Polygonscan: https://amoy.polygonscan.com/
  Network reminder: Polygon Amoy chain ID is 80002. Gate is already deployed
  at 0x52eB1f5519B7684a9DEa34Eb7FD71990a17a5e07. Its configured token address
  is 0xE425D9445AB211486D0c13342335D45dA55565eA, but that address currently
  has no contract code and must not be treated as USDC. Verify the token
  contract and metadata before enabling any transaction. Do not deploy a
  replacement Gate contract.
