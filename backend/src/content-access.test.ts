import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { Interface, Wallet, type HDNodeWallet } from 'ethers';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expectedGatePurchaseId } from './domain.js';

const mocks = vi.hoisted(() => ({
  state: {
    gateAddress: '0x0000000000000000000000000000000000000100',
    tokenAddress: '0x0000000000000000000000000000000000000300',
    creatorWallet: '0x0000000000000000000000000000000000000200',
    listingId: `0x${'a'.repeat(64)}`,
    transactionHash: `0x${'b'.repeat(64)}`,
    blockNumber: 10,
    contractCode: '0x',
    links: [] as Array<Record<string, any>>,
    purchases: [] as Array<Record<string, any>>,
    entitlements: [] as Array<Record<string, any>>,
    buyerWallet: '',
    receiptStatus: 1,
    signedUrlRequests: [] as Array<{ path: string; expiresIn: number }>,
  },
}));

vi.mock('@supabase/supabase-js', () => {
  class QueryBuilder {
    private readonly filters: Record<string, unknown> = {};

    constructor(private readonly table: string) {}

    select() { return this; }
    eq(column: string, value: unknown) { this.filters[column] = value; return this; }
    is(column: string, value: unknown) { this.filters[column] = value; return this; }

    private result() {
      const state = mocks.state;
      const rows = this.table === 'content_links' ? state.links
        : this.table === 'purchases' ? state.purchases
          : this.table === 'entitlements' ? state.entitlements
            : this.table === 'profiles' ? [{ id: 'creator-id', wallet_address: state.creatorWallet }]
              : [];
      const row = rows.find((candidate) => Object.entries(this.filters).every(([key, value]) => candidate[key] === value));
      return { data: row ?? null, error: null };
    }

    async maybeSingle() { return this.result(); }
    async single() { return this.result(); }
  }

  return {
    createClient: () => ({
      from: (table: string) => new QueryBuilder(table),
      rpc: async (_name: string, args: Record<string, any>) => {
        const purchaseId = `purchase-${mocks.state.purchases.length + 1}`;
        mocks.state.purchases.push({
          id: purchaseId,
          link_id: args.p_link_id,
          buyer_wallet: args.p_buyer_wallet,
          status: 'confirmed',
        });
        mocks.state.entitlements.push({
          id: `entitlement-${mocks.state.entitlements.length + 1}`,
          purchase_id: purchaseId,
          link_id: args.p_link_id,
          buyer_wallet: args.p_buyer_wallet,
          revoked_at: null,
        });
        return { data: purchaseId, error: null };
      },
      storage: {
        from: () => ({
          createSignedUrl: async (path: string, expiresIn: number) => {
            mocks.state.signedUrlRequests.push({ path, expiresIn });
            return {
              data: { signedUrl: `https://private-storage.test/object?expires=${Date.now() + expiresIn * 1000}` },
              error: null,
            };
          },
        }),
      },
    }),
  };
});

vi.mock('ethers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('ethers')>();

  class MockProvider {
    async getNetwork() { return { chainId: 31337n }; }
    async getCode(address: string) {
      return address.toLowerCase() === mocks.state.gateAddress.toLowerCase()
        ? mocks.state.contractCode
        : '0x6001';
    }
    async getTransaction() {
      return {
        to: mocks.state.gateAddress,
        from: mocks.state.buyerWallet,
      };
    }
    async getTransactionReceipt() {
      const iface = new actual.Interface(JSON.parse(
        await readFile(resolve(process.cwd(), '../contracts/abi/GatePayments.json'), 'utf8'),
      ));
      const purchaseId = expectedGatePurchaseId({
        chainId: 31337n,
        contractAddress: mocks.state.gateAddress,
        listingId: mocks.state.listingId,
        buyerWallet: mocks.state.buyerWallet,
        creatorWallet: mocks.state.creatorWallet,
        tokenAddress: mocks.state.tokenAddress,
        amountMinor: '1000000',
      });
      const encoded = iface.encodeEventLog('PurchaseCompleted', [
        purchaseId,
        mocks.state.listingId,
        mocks.state.buyerWallet,
        mocks.state.creatorWallet,
        mocks.state.tokenAddress,
        '1000000',
        1,
      ]);
      return {
        hash: mocks.state.transactionHash,
        status: mocks.state.receiptStatus,
        blockNumber: mocks.state.blockNumber,
        logs: [{
          address: mocks.state.gateAddress,
          topics: encoded.topics,
          data: encoded.data,
          index: 0,
        }],
      };
    }
    async getBlockNumber() { return 12; }
    async destroy() {}
  }

  class MockContract {
    constructor(_address: string) {}
    async usdc() { return mocks.state.tokenAddress; }
    async name() { return 'Gate Test USDC'; }
    async symbol() { return 'gUSDC'; }
    async decimals() { return 6; }
    async listings() {
      return { creator: mocks.state.creatorWallet, price: 1_000_000n, active: true };
    }
    async purchases(_listingId: string, buyerWallet: string) {
      return buyerWallet.toLowerCase() === mocks.state.buyerWallet.toLowerCase();
    }
  }

  return { ...actual, JsonRpcProvider: MockProvider, Contract: MockContract };
});

const linkId = '11111111-1111-4111-8111-111111111111';
const otherLinkId = '22222222-2222-4222-8222-222222222222';
const gateAbiPath = resolve(process.cwd(), '../contracts/abi/GatePayments.json');
const configuredEnv = [
  'NODE_ENV',
  'GATEPAYMENTS_MODE',
  'LOCAL_GATEPAYMENTS_CONTRACT_ADDRESS',
  'LOCAL_TESTUSDC_ADDRESS',
  'LOCAL_RPC_URL',
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'GATEPAYMENTS_ENABLE_LOCAL_TESTS',
  'GATEPAYMENTS_ENABLE_LIVE_TRANSACTIONS',
] as const;
const originalEnv = Object.fromEntries(configuredEnv.map((key) => [key, process.env[key]]));
let app: (typeof import('./server.js'))['app'];
let gateInterface: Interface;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.GATEPAYMENTS_MODE = 'local';
  process.env.LOCAL_GATEPAYMENTS_CONTRACT_ADDRESS = mocks.state.gateAddress;
  process.env.LOCAL_TESTUSDC_ADDRESS = mocks.state.tokenAddress;
  process.env.LOCAL_RPC_URL = 'http://127.0.0.1:8545';
  process.env.SUPABASE_URL = 'http://127.0.0.1:54321';
  process.env.SUPABASE_ANON_KEY = 'test-anon-key';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
  process.env.GATEPAYMENTS_ENABLE_LOCAL_TESTS = 'false';
  process.env.GATEPAYMENTS_ENABLE_LIVE_TRANSACTIONS = 'false';

  const abi = JSON.parse(await readFile(gateAbiPath, 'utf8'));
  gateInterface = new Interface(abi);
  const markers = [
    'registerListing(bytes32,uint256)',
    'purchase(bytes32)',
    'updateListingPrice(bytes32,uint256)',
    'setListingActive(bytes32,bool)',
    'purchases(bytes32,address)',
    'listings(bytes32)',
    'PurchaseCompleted(bytes32,bytes32,address,address,address,uint256,uint64)',
  ].map((signature) => {
    return signature.startsWith('PurchaseCompleted')
      ? gateInterface.getEvent(signature)!.topicHash
      : gateInterface.getFunction(signature)!.selector;
  });
  mocks.state.contractCode = `0x${markers.map((marker) => marker.slice(2)).join('')}`;
  ({ app } = await import('./server.js'));
});

afterAll(() => {
  for (const key of configuredEnv) {
    const value = originalEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

beforeEach(() => {
  mocks.state.links = [
    {
      id: linkId,
      creator_id: 'creator-id',
      title: 'Protected guide',
      price_minor: '1000000',
      contract_listing_id: mocks.state.listingId,
      status: 'live',
      storage_path: 'creator-id/private-file',
    },
    {
      id: otherLinkId,
      creator_id: 'creator-id',
      title: 'Another guide',
      price_minor: '1000000',
      contract_listing_id: `0x${'c'.repeat(64)}`,
      status: 'live',
      storage_path: 'creator-id/another-private-file',
    },
  ];
  mocks.state.purchases = [];
  mocks.state.entitlements = [];
  mocks.state.buyerWallet = '';
  mocks.state.receiptStatus = 1;
  mocks.state.signedUrlRequests = [];
});

async function setupBuyer(): Promise<HDNodeWallet> {
  const wallet = Wallet.createRandom();
  mocks.state.buyerWallet = wallet.address;
  return wallet;
}

function submitPurchase(wallet: HDNodeWallet, id = linkId) {
  return request(app)
    .post('/api/v1/purchases/verify')
    .send({
      txHash: mocks.state.transactionHash,
      linkId: id,
      buyerWallet: wallet.address,
    });
}

describe('secure content unlock', () => {
  it('records a successful GatePayments purchase while live transactions remain disabled', async () => {
    const wallet = await setupBuyer();
    const response = await submitPurchase(wallet).expect(200);

    expect(response.body.status).toBe('confirmed');
    expect(mocks.state.purchases).toHaveLength(1);
    expect(mocks.state.entitlements).toHaveLength(1);
    expect(mocks.state.entitlements[0]).toMatchObject({
      link_id: linkId,
      buyer_wallet: wallet.address,
      revoked_at: null,
    });
    expect(process.env.GATEPAYMENTS_ENABLE_LIVE_TRANSACTIONS).toBe('false');
  });

  it('does not record a failed on-chain purchase', async () => {
    const wallet = await setupBuyer();
    mocks.state.receiptStatus = 0;

    const response = await submitPurchase(wallet).expect(400);

    expect(response.body.error.code).toBe('TRANSACTION_FAILED');
    expect(mocks.state.purchases).toHaveLength(0);
    expect(mocks.state.entitlements).toHaveLength(0);
  });

  it('denies cross-listing access when the wallet only bought a different listing', async () => {
    const wallet = await setupBuyer();
    mocks.state.purchases = [{
      id: 'purchase-for-other-link',
      link_id: linkId,
      buyer_wallet: wallet.address,
      status: 'confirmed',
    }];
    mocks.state.entitlements = [{
      id: 'entitlement-for-other-link',
      purchase_id: 'purchase-for-other-link',
      link_id: linkId,
      buyer_wallet: wallet.address,
      revoked_at: null,
    }];

    const challengeResponse = await request(app)
      .post(`/api/v1/content/${otherLinkId}/challenge`)
      .send({ walletAddress: wallet.address })
      .expect(403);

    expect(challengeResponse.body.error.code).toBe('ENTITLEMENT_REQUIRED');

    const validChallenge = await request(app)
      .post(`/api/v1/content/${linkId}/challenge`)
      .send({ walletAddress: wallet.address })
      .expect(200);
    const signature = await wallet.signMessage(validChallenge.body.message);
    const accessResponse = await request(app)
      .post(`/api/v1/content/${otherLinkId}/access`)
      .send({ walletAddress: wallet.address, signature })
      .expect(400);

    expect(accessResponse.body.error.code).toBe('CHALLENGE_EXPIRED');
    expect(mocks.state.signedUrlRequests).toHaveLength(0);
  });

  it('issues a private signed URL that expires after 60 seconds only after wallet proof', async () => {
    const wallet = await setupBuyer();
    await submitPurchase(wallet).expect(200);
    const challenge = await request(app)
      .post(`/api/v1/content/${linkId}/challenge`)
      .send({ walletAddress: wallet.address })
      .expect(200);
    const signature = await wallet.signMessage(challenge.body.message);

    const response = await request(app)
      .post(`/api/v1/content/${linkId}/access`)
      .send({ walletAddress: wallet.address, signature })
      .expect(200);

    const requestedAt = Date.now();
    const expiresAt = Number(new URL(response.body.url).searchParams.get('expires'));
    expect(response.body.url).toMatch(/^https:\/\/private-storage\.test\//);
    expect(response.body.expires_in).toBe(60);
    expect(expiresAt).toBeGreaterThanOrEqual(requestedAt + 59_000);
    expect(expiresAt).toBeLessThanOrEqual(requestedAt + 60_000);
    expect(mocks.state.signedUrlRequests).toEqual([{
      path: 'creator-id/private-file',
      expiresIn: 60,
    }]);
  });
});
