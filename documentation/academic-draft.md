# Gate: Pay-to-Unlock Links

**Academic project draft.** Replace bracketed items with institution-approved details and actual implementation evidence. Do not submit unverified testnet transactions, screenshots, participant data, or claims as results.

## Abstract

This project develops Gate, a web application prototype for controlling access to creator-provided digital content following a verified payment. The system combines a creator dashboard, private file storage, a browser wallet, an existing Polygon Amoy Gate contract, and a backend intended to verify the deployed `LinkUnlocked` event before creating an access entitlement. The deployed address has code, but the configured `usdc()` token address has no code and the complete contract ABI is unavailable. Payments are disabled; this draft makes no claim of a successful end-to-end blockchain transaction. Actual integration results, screenshots, and evaluation evidence must be added after configured testing.

**Keywords:** blockchain, Ethereum, smart contract, ERC-20, content access, entitlement, testnet.

## Front Matter Placeholders

- Institution, department, programme, candidate name, registration number, supervisor, and submission date: **[insert approved details]**.
- Declaration, certification, dedication, acknowledgements: **[complete using institutional format]**.
- Table of contents, list of figures, and list of tables: **[generate after final formatting]**.

## Chapter One: Introduction

### Background

Digital distribution allows creators to provide documents and other media through networked services. A paid-access workflow must coordinate payment confirmation with delivery: a payment notice from a browser is not sufficient evidence that the payment settled, and a public file URL would bypass the intended access boundary. Public blockchains provide transaction records and smart contracts provide deterministic program execution. Ethereum describes a network in which contracts and transactions are executed by participating nodes [1]. ERC-20 defines a common interface for fungible tokens [2], allowing a payment contract to interact with token balances and allowances through a standard API.

### Problem Statement

Manual confirmation and manual content sharing can delay delivery and make it difficult for a creator to distinguish a completed payment from an incomplete or unrelated transaction. An application must also protect uploaded content from unauthorised retrieval. Gate is designed to check the configured Polygon Amoy contract event server-side and issue access only when a matching entitlement has been recorded; that payment verification is currently disabled pending the ABI and token checks.

### Aim and Objectives

The aim is to design and implement a testnet web application for creator-published paid content links with independently verified USDC payment and controlled content access. Objectives are to provide creator accounts and wallet association; create and manage paid links; store files privately; accept test USDC through a contract; verify receipts and events on the backend; record purchases and entitlements; and show verified sales and analytics.

### Research Questions

1. How can blockchain records improve the auditability of payments for digital-content access?
2. How can a smart contract transfer configured ERC-20 payments directly to a creator?
3. How can a backend verify payment before granting access to protected content?
4. How can a dashboard present link and purchase information from verified records?

### Significance, Scope, and Limitations

The prototype provides a practical demonstration for creators, buyers, and students studying distributed applications. Its intended scope is Polygon Amoy testnet only. The supplied token address could not be verified and is not treated as USDC. It excludes mainnet payments, fiat processing, custody, tax services, and guaranteed prevention of redistribution after download. Testnet performance and assets do not establish production readiness or real-world financial value. **[Add institution-specific significance and project delimitations.]**

### Definitions

- **Blockchain:** a replicated ledger maintained through a network protocol.
- **Smart contract:** code deployed to a blockchain and invoked through transactions.
- **ERC-20:** an Ethereum token interface standard for fungible tokens.
- **Wallet:** software that controls keys and signs user-authorized blockchain messages or transactions.
- **Transaction hash:** identifier for a submitted blockchain transaction.
- **Entitlement:** an application record authorizing a verified buyer wallet to request content.
- **Testnet:** a blockchain network used for development and testing rather than intended real-value settlement.

## Chapter Two: Literature Review

### Digital Content Monetisation and Access Control

Digital monetisation connects a creator's content to a payment or other access condition. In a web application, the content origin and authorization service remain important: an immutable payment record alone does not secure an independently hosted file. Gate therefore treats blockchain settlement and private object delivery as separate responsibilities. **[Add peer-reviewed work on digital content commerce and access control from the institution's approved databases; document the search method and comparison criteria.]**

### Blockchain, Ethereum, Contracts, and Tokens

Ethereum's technical documentation describes accounts, transactions, execution, and network operations [1]. The Ethereum Yellow Paper formalizes the Ethereum state transition and execution model [3]. ERC-20 specifies token operations including `transfer`, `approve`, and `transferFrom` [2]. In Gate, the buyer authorizes token spending, and the contract transfers the exact listed amount to the creator. A backend checks the resulting receipt and event rather than trusting a client-side callback.

### Stablecoins, Test Assets, and Related Systems

USDC is an ERC-20 token issued across supported networks; the issuer's current address list is the reference for a selected network [4]. Polygon Amoy is used for application development and testing; its assets are not production money. The configured token address currently has no code, so its metadata and identity are unverified. **[Review and cite comparable paywall, creator-commerce, and blockchain access systems using real sources. Do not invent systems, authors, or evaluation results.]**

### Research Gap and Conceptual Framework

The project focuses on the boundary between an on-chain payment and off-chain protected content: a verified event must be mapped to the correct database listing and buyer wallet before a short-lived access capability is issued. This is a design focus, not a claim that no prior system addresses the problem. Add a source-based comparison and state the gap after the literature review is complete.

```mermaid
flowchart LR
  Creator --> Listing[Live listing and private file]
  Buyer --> Wallet[Polygon Amoy wallet and configured token]
  Wallet --> Contract[Gate payment contract]
  Contract --> Receipt[Confirmed purchase event]
  Receipt --> Verifier[Backend verification]
  Verifier --> Entitlement[Purchase and entitlement records]
  Entitlement --> Delivery[Short-lived authorized download]
```

## Chapter Three: System Analysis and Methodology

### Existing and Proposed System

The repository began as a static dashboard with hardcoded example amounts, activity, and link rows. Its controls demonstrated interface behavior but did not persist links or process transactions. The proposed system preserves the dashboard visual language while replacing demo activity with authenticated API data and empty/loading/error states. The current repository's exact local behavior should be described as a baseline, not as the completed system.

### Requirements and Method

Functional requirements cover email authentication, wallet association, protected uploads, unique slugs, creator link lifecycle, public checkout, Polygon Amoy token payment, receipt verification, entitlement checks, purchase history, and verified metrics. Payment and link lifecycle transactions remain blocked until the ABI and token are verified. Non-functional requirements include least-privilege access, input validation, privacy, responsive layout, and clear testnet labeling. The implementation uses incremental, test-driven milestones; **[state the department's required development methodology and justify it]**.

### Architecture and Data Design

The React/Vite frontend calls an Express API. Supabase provides authentication, PostgreSQL, and a private storage bucket. The browser wallet signs wallet challenges and, after integration is unblocked, user transactions. The API's read-only readiness endpoint checks Polygon Amoy contract and token state. Payment verification is not enabled. See `docs/architecture.md` and `database/migrations/001_initial_schema.sql` for the current component and schema details.

```mermaid
erDiagram
  AUTH_USER ||--|| PROFILE : owns
  PROFILE ||--o{ CONTENT_LINK : creates
  CONTENT_LINK ||--o{ PURCHASE : receives
  PROFILE ||--o{ PURCHASE : creator
  PURCHASE ||--|| ENTITLEMENT : grants
  CONTENT_LINK ||--o{ CHECKOUT_EVENT : records
```

### Contract and Security Design

The complete ABI for the deployed contract was not supplied, so its functions and event fields are not assumed. The API currently blocks payment verification and entitlement creation. The database and storage authorization remain server-mediated. See `docs/smart-contract.md` for verified deployment facts and current limitations.

## Chapter Four: Implementation and Testing

### Environment and Implementation

The repository uses React, TypeScript, Vite, ethers.js, Express, Zod, Supabase, PostgreSQL, Solidity, Hardhat, and OpenZeppelin. See the root README for installation and configuration. Supabase credentials, RPC access, wallet accounts, test tokens, and deployment results are external setup inputs.

### Test Results and Evidence

At the time this draft was written, local component and contract tests had been run; the current exact counts and commands are maintained in `docs/testing.md`. These do not constitute a complete configured E2E run. Add actual setup details and results here only after rerunning the documented commands. Add screenshots captured from the running application and redact private identifiers as appropriate.

- Contract address: `0x52eB1f5519B7684a9DEa34Eb7FD71990a17a5e07` on Polygon Amoy. The address has bytecode; record its deployment transaction only after independently verifying it.
- Token metadata: **unavailable; supplied token address has no code on two checked Amoy RPCs**.
- Complete ABI: **not supplied; obtain the exact deployed ABI before integration**.
- Verified transaction hashes and dates: **[not available; add actual evidence only]**.
- Creator/buyer screenshots: **[capture from the implemented configured app; none fabricated]**.
- Test-case matrix with expected and actual results: **[complete after configured integration testing]**.

## Chapter Five: Summary, Conclusion, and Recommendations

### Summary and Conclusion

Gate implements the foundation for a testnet paid-content workflow: authenticated creator API boundaries, private content storage integration, Polygon Amoy wallet switching, and read-only checks of the existing deployment. Local tests do not prove a deployed end-to-end purchase. The final conclusion must be updated after the ABI and token are verified and the full acceptance scenario has been executed.

### Objectives Achieved

The dashboard, API, schema, Amoy wallet switching, readiness checks, local test harness, and unit tests have implementation coverage in this repository. Supabase-backed authentication, uploads, live listing, verified token interaction, deployed `LinkUnlocked` receipt verification, and buyer file delivery remain blocked or dependent on external configuration and must be demonstrated before being claimed as achieved.

### Limitations and Recommendations

The current prototype needs configured integration testing, a production-grade shared nonce store for horizontally scaled APIs, uploaded-file malware scanning, operational monitoring, and reviewed rate/retention policies. Any recommendation about future extensions should be based on the completed test evidence and institutional assessment.

## References

1. Ethereum.org. (n.d.). _Ethereum developer documentation_. https://ethereum.org/developers/docs/
2. Vogelsteller, F., & Buterin, V. (2015). _EIP-20: Token Standard_. Ethereum Improvement Proposals. https://eips.ethereum.org/EIPS/eip-20
3. Wood, G. (2014). _Ethereum: A secure decentralised generalised transaction ledger (Yellow Paper)_. https://ethereum.github.io/yellowpaper/paper.pdf
4. Circle. (n.d.). _USDC contract addresses_. https://developers.circle.com/stablecoins/usdc-contract-addresses
5. OpenZeppelin. (n.d.). _OpenZeppelin Contracts documentation_. https://docs.openzeppelin.com/contracts/
6. Supabase. (n.d.). _Supabase documentation_. https://supabase.com/docs
7. Hardhat. (n.d.). _Hardhat documentation_. https://hardhat.org/docs
8. ethers. (n.d.). _ethers.js documentation_. https://docs.ethers.org/
