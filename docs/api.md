# API

Base path: `/api/v1`. JSON errors use `{ "error": { "code", "message", "requestId" } }`. Creator routes require `Authorization: Bearer <Supabase access token>`. Request bodies are validated server-side.

| Method | Endpoint                     | Access                  | Purpose                                                                      |
| ------ | ---------------------------- | ----------------------- | ---------------------------------------------------------------------------- |
| GET    | `/health`                    | Public                  | API and service-configuration health                                         |
| GET    | `/chain/readiness`           | Public                  | Read-only configured network, GatePayments, token, and ABI readiness          |
| GET    | `/me`                        | Authenticated           | Read current profile                                                         |
| PATCH  | `/me`                        | Authenticated           | Update display name                                                          |
| POST   | `/me/wallet/challenge`       | Authenticated           | Issue wallet association challenge                                           |
| POST   | `/me/wallet/verify`          | Authenticated           | Verify wallet signature and associate address                                |
| GET    | `/links`                     | Authenticated           | List current creator links                                                   |
| POST   | `/links`                     | Authenticated multipart | Validate and privately store a file; create Draft                            |
| PATCH  | `/links/:id`                 | Owner only              | Edit metadata; verify `updateListingPrice` if a registered price changes      |
| POST   | `/links/:id/publish`         | Owner only              | Verifies registration/activation transaction before marking the link live     |
| POST   | `/links/:id/pause`           | Owner only              | Verifies `setListingActive(false)` before pausing                               |
| POST   | `/links/:id/archive`         | Owner only              | Verifies `setListingActive(false)` before archiving                             |
| GET    | `/public/links/:slug`        | Public                  | Return live listing fields only; record a view                               |
| POST   | `/purchases/verify`          | Public, rate-limited    | Verifies a confirmed GatePayments receipt and records its entitlement          |
| GET    | `/purchases`                 | Authenticated           | List purchases matching the profile's verified wallet                        |
| GET    | `/creator/purchases`         | Authenticated           | List confirmed sales for owned links                                         |
| GET    | `/creator/analytics`         | Authenticated           | Calculate metrics from confirmed purchases and checkout views                |
| POST   | `/content/:linkId/challenge` | Public, rate-limited    | Issue a wallet challenge for a confirmed purchase of this exact link          |
| POST   | `/content/:linkId/access`    | Public, rate-limited    | Recheck purchase and wallet proof; issue a private 60-second signed URL       |

## Payment Verification

The API checks configured GatePayments bytecode, ABI functions and event shape, `usdc()` token address, token code and metadata, chain, and confirmations before verifying a `PurchaseCompleted` event. This receipt verification is read-only and can record an already successful on-chain purchase while new transactions remain disabled. New transactions require a valid network and one appropriate opt-in: local test mode uses `GATEPAYMENTS_ENABLE_LOCAL_TESTS`, Polygon Amoy testing uses `GATEPAYMENTS_ENABLE_AMOY_TEST_TRANSACTIONS`, and live transaction workflows use `GATEPAYMENTS_ENABLE_LIVE_TRANSACTIONS`. The Amoy test switch is accepted only for `GATEPAYMENTS_MODE=polygon-amoy` and chain ID 80002; it cannot enable mainnet or another network.

Polygon Amoy and local Hardhat are separate modes. Local mode uses `TestUSDC` only and chain ID 31337; Amoy mode requires the configured verified deployment and Circle's documented Amoy USDC address. Access is granted only for an active entitlement backed by a confirmed purchase matching both the requested link and signing wallet. Storage paths and service-role credentials remain server-side; the API issues private signed download URLs for 60 seconds. The API does not deploy contracts or trust browser callbacks as evidence of payment.
