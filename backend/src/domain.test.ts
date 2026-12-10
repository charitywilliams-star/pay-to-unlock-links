import { describe, expect, it } from 'vitest';
import { expectedGatePurchaseId, gateTransactionPermission, parseUsdc, safeMime, validSlug, validateGatePurchaseEvent } from './domain.js';

describe('gateTransactionPermission', () => {
  const amoy = {
    mode: 'polygon-amoy',
    chainId: 80002,
    configuredAmoyChainId: 80002,
  };

  it('keeps transactions disabled by default when both Amoy opt-ins are false', () => {
    expect(gateTransactionPermission(amoy)).toBe('disabled');
    expect(gateTransactionPermission({
      ...amoy,
      amoyTestOptIn: false,
      liveOptIn: false,
    })).toBe('disabled');
  });

  it('allows the test-only opt-in on Polygon Amoy without enabling live transactions', () => {
    expect(gateTransactionPermission({
      ...amoy,
      amoyTestOptIn: true,
      liveOptIn: false,
    })).toBe('amoy-test');
  });

  it.each([
    ['Polygon mainnet', { mode: 'polygon-mainnet', chainId: 137, configuredAmoyChainId: 137 }],
    ['Ethereum mainnet', { mode: 'ethereum-mainnet', chainId: 1, configuredAmoyChainId: 1 }],
    ['a mismatched Amoy chain', { ...amoy, configuredAmoyChainId: 137 }],
  ])('does not allow the Amoy test opt-in on %s', (_network, network) => {
    expect(gateTransactionPermission({
      ...network,
      amoyTestOptIn: true,
      liveOptIn: false,
    })).toBe('disabled');
  });

  it('keeps live permission controlled by the live opt-in', () => {
    expect(gateTransactionPermission({
      ...amoy,
      amoyTestOptIn: false,
      liveOptIn: true,
    })).toBe('live');
  });

  it('keeps Amoy test opt-in separate from local test transactions', () => {
    expect(gateTransactionPermission({
      mode: 'local',
      chainId: 31337,
      configuredAmoyChainId: 80002,
      amoyTestOptIn: true,
    })).toBe('disabled');
    expect(gateTransactionPermission({
      mode: 'local',
      chainId: 31337,
      configuredAmoyChainId: 80002,
      localTestOptIn: true,
    })).toBe('local-test');
  });
});

describe('parseUsdc', () => {
  it('converts decimal USDC strings to exact six-decimal base units', () => {
    expect(parseUsdc('12.3')).toBe('12300000');
    expect(parseUsdc('0.000001')).toBe('1');
    expect(parseUsdc('100000')).toBe('100000000000');
  });

  it.each(['0', '-1', '1e2', '1.0000001', '100000.000001'])('rejects invalid price %s', (value) => {
    expect(() => parseUsdc(value)).toThrow();
  });
});

describe('validSlug', () => {
  it('accepts lower-case route slugs and rejects invalid boundaries', () => {
    expect(validSlug('exam-guide')).toBe(true);
    expect(validSlug('ab')).toBe(false);
    expect(validSlug('-bad')).toBe(false);
    expect(validSlug('UPPER')).toBe(false);
  });
});

describe('safeMime', () => {
  it('matches uploaded bytes to an allowed declared type', async () => {
    expect(await safeMime(Buffer.from('%PDF-1.7\n'), 'application/pdf')).toBe(true);
    expect(await safeMime(Buffer.from('not a pdf'), 'application/pdf')).toBe(false);
    expect(await safeMime(Buffer.from('hello gate'), 'text/plain')).toBe(true);
    expect(await safeMime(Buffer.from([0xff, 0x00]), 'text/plain')).toBe(false);
  });
});

describe('validateGatePurchaseEvent', () => {
  const expected = {
    chainId: 80002n,
    contractAddress: '0x0000000000000000000000000000000000000001',
    listingId: `0x${'1'.repeat(64)}`,
    buyerWallet: '0x0000000000000000000000000000000000000002',
    creatorWallet: '0x0000000000000000000000000000000000000003',
    tokenAddress: '0x0000000000000000000000000000000000000004',
    amountMinor: '2500000',
  };
  const actual = {
    purchaseId: expectedGatePurchaseId(expected),
    listingId: expected.listingId,
    buyer: expected.buyerWallet,
    creator: expected.creatorWallet,
    token: expected.tokenAddress,
    amount: expected.amountMinor,
  };

  it('accepts an event matching the expected chain, listing, wallets, token, and amount', () => {
    expect(validateGatePurchaseEvent(actual, expected)).toBeNull();
  });

  it.each([
    ['listingId', `0x${'2'.repeat(64)}`, 'WRONG_LISTING'],
    ['buyer', '0x0000000000000000000000000000000000000005', 'WRONG_BUYER'],
    ['creator', '0x0000000000000000000000000000000000000005', 'WRONG_CREATOR'],
    ['token', '0x0000000000000000000000000000000000000005', 'WRONG_TOKEN'],
    ['amount', '2500001', 'WRONG_AMOUNT'],
    ['purchaseId', `0x${'0'.repeat(64)}`, 'WRONG_PURCHASE_ID'],
  ] as const)('rejects a mismatched %s', (field, value, code) => {
    expect(validateGatePurchaseEvent({ ...actual, [field]: value }, expected)?.code).toBe(code);
  });
});