import { fileTypeFromBuffer } from 'file-type';
import { AbiCoder, getAddress, keccak256 } from 'ethers';

export const MAX_PRICE_MINOR = 100_000n * 1_000_000n;

export type GateTransactionPermission = 'disabled' | 'local-test' | 'amoy-test' | 'live';

export function gateTransactionPermission({
  mode,
  chainId,
  configuredAmoyChainId,
  localTestOptIn = false,
  amoyTestOptIn = false,
  liveOptIn = false,
}: {
  mode: string;
  chainId: number;
  configuredAmoyChainId: number;
  localTestOptIn?: boolean;
  amoyTestOptIn?: boolean;
  liveOptIn?: boolean;
}): GateTransactionPermission {
  if (mode === 'local') {
    return chainId === 31337 && localTestOptIn ? 'local-test' : 'disabled';
  }
  if (mode !== 'polygon-amoy' || chainId !== 80002 || configuredAmoyChainId !== 80002) {
    return 'disabled';
  }
  if (liveOptIn) return 'live';
  return amoyTestOptIn ? 'amoy-test' : 'disabled';
}

export function parseUsdc(value: string) {
  if (!/^\d{1,6}(?:\.\d{1,6})?$/.test(value)) {
    throw new Error('Enter a positive USDC amount with up to 6 decimal places.');
  }
  const [whole, fraction = ''] = value.split('.');
  const amount = BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, '0'));
  if (amount <= 0n || amount > MAX_PRICE_MINOR) {
    throw new Error('Price must be greater than zero and at most 100,000 USDC.');
  }
  return amount.toString();
}

export function validSlug(value: string) {
  return /^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$/.test(value);
}

export async function safeMime(buffer: Buffer, declaredMime: string) {
  if (declaredMime === 'text/plain') {
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(buffer);
      return !buffer.includes(0);
    } catch {
      return false;
    }
  }
  const detected = await fileTypeFromBuffer(buffer);
  return detected?.mime === declaredMime;
}

export type GatePurchaseEvent = {
  purchaseId: string;
  listingId: string;
  buyer: string;
  creator: string;
  token: string;
  amount: string;
};

export type ExpectedGatePurchase = {
  chainId: bigint;
  contractAddress: string;
  listingId: string;
  buyerWallet: string;
  creatorWallet: string;
  tokenAddress: string;
  amountMinor: string;
};

export function expectedGatePurchaseId(expected: ExpectedGatePurchase) {
  return keccak256(AbiCoder.defaultAbiCoder().encode(
    ['uint256', 'address', 'bytes32', 'address'],
    [expected.chainId, expected.contractAddress, expected.listingId, expected.buyerWallet],
  ));
}

export function validateGatePurchaseEvent(actual: GatePurchaseEvent, expected: ExpectedGatePurchase) {
  const sameAddress = (left: string, right: string) => {
    try { return getAddress(left) === getAddress(right); }
    catch { return false; }
  };
  const checks: [boolean, string, string][] = [
    [actual.purchaseId.toLowerCase() === expectedGatePurchaseId(expected).toLowerCase(), 'WRONG_PURCHASE_ID', 'Purchase event identifier is invalid.'],
    [actual.listingId.toLowerCase() === expected.listingId.toLowerCase(), 'WRONG_LISTING', 'Purchase event is for a different listing.'],
    [sameAddress(actual.buyer, expected.buyerWallet), 'WRONG_BUYER', 'Purchase event buyer does not match the transaction sender.'],
    [sameAddress(actual.creator, expected.creatorWallet), 'WRONG_CREATOR', 'Purchase event creator does not match this listing.'],
    [sameAddress(actual.token, expected.tokenAddress), 'WRONG_TOKEN', 'Purchase event did not use the verified Polygon Amoy USDC token.'],
    [BigInt(actual.amount) === BigInt(expected.amountMinor), 'WRONG_AMOUNT', 'Purchase amount does not match the expected USDC amount.'],
  ];
  const mismatch = checks.find(([valid]) => !valid);
  return mismatch ? { code: mismatch[1], message: mismatch[2] } : null;
}