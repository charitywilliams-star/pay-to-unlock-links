import dotenv from 'dotenv';
dotenv.config({ path: process.env.ENV_FILE || '../.env' });
import cors from 'cors';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import multer from 'multer';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Contract, getAddress, Interface, JsonRpcProvider, keccak256, toUtf8Bytes, verifyMessage } from 'ethers';
import { z } from 'zod';
import { gateTransactionPermission, parseUsdc, safeMime, validSlug, validateGatePurchaseEvent } from './domain.js';

declare global {
  namespace Express {
    interface Request { userId?: string; requestId?: string }
  }
}

const PORT = Number(process.env.PORT || 4000);
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const GATEPAYMENTS_MODE = process.env.GATEPAYMENTS_MODE || 'polygon-amoy';
const LOCAL_MODE = GATEPAYMENTS_MODE === 'local';
const CHAIN_ID = LOCAL_MODE ? 31337 : 80002;
const CONFIGURED_AMOY_CHAIN_ID = Number(process.env.POLYGON_AMOY_CHAIN_ID || 80002);
const EXPECTED_AMOY_USDC = '0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582';
const CONTRACT_ADDRESS_RAW = LOCAL_MODE
  ? process.env.LOCAL_GATEPAYMENTS_CONTRACT_ADDRESS || ''
  : process.env.GATEPAYMENTS_CONTRACT_ADDRESS || '';
const TOKEN_ADDRESS_RAW = LOCAL_MODE
  ? process.env.LOCAL_TESTUSDC_ADDRESS || ''
  : process.env.GATEPAYMENTS_TOKEN_ADDRESS || '';
const configuredConfirmations = Number(process.env.POLYGON_AMOY_CONFIRMATIONS || 2);
const CONFIRMATIONS_REQUIRED = LOCAL_MODE
  ? 1
  : Number.isSafeInteger(configuredConfirmations) && configuredConfirmations > 0
    ? configuredConfirmations
    : 2;
const STORAGE_BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'protected-content';
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const ABI_PATH = resolve(process.cwd(), process.env.GATEPAYMENTS_ABI_PATH || '../contracts/abi/GatePayments.json');
const TOKEN_ABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
];
const linkSchema = z.object({
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().max(500).optional().default(''),
  price: z.string(),
  slug: z.string().min(3).max(50),
});
const walletSchema = z.object({ address: z.string().regex(/^0x[a-fA-F0-9]{40}$/) });
const verifySchema = z.object({
  txHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/),
  linkId: z.string().uuid(),
  buyerWallet: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
});
const creatorTransactionSchema = z.object({
  txHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/),
  walletAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
});
const app = express();
const walletChallenges = new Map<string, { message: string; address: string; expires: number }>();
const accessChallenges = new Map<string, { message: string; expires: number }>();

class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

function adminClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new ApiError(503, 'SERVICE_NOT_CONFIGURED', 'Supabase is not configured on the server.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function authClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) throw new ApiError(503, 'SERVICE_NOT_CONFIGURED', 'Supabase authentication is not configured on the server.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function provider() {
  const rpc = LOCAL_MODE
    ? process.env.LOCAL_RPC_URL || 'http://127.0.0.1:8545'
    : process.env.POLYGON_AMOY_RPC_URL || 'https://polygon-amoy-bor-rpc.publicnode.com';
  return new JsonRpcProvider(rpc, CHAIN_ID);
}

function deployedAbiStatus() {
  if (!existsSync(ABI_PATH)) {
    return { available: false, requiredFunctionsAvailable: false, purchaseEventAvailable: false, codeMarkers: [] as string[] };
  }
  try {
    const raw = JSON.parse(readFileSync(ABI_PATH, 'utf8'));
    const abi = Array.isArray(raw) ? raw : raw.abi;
    if (!Array.isArray(abi)) {
      return { available: false, requiredFunctionsAvailable: false, purchaseEventAvailable: false, codeMarkers: [] as string[] };
    }
    const contractInterface = new Interface(abi);
    const requiredFunctionsAvailable = [
      'registerListing(bytes32,uint256)',
      'purchase(bytes32)',
      'updateListingPrice(bytes32,uint256)',
      'setListingActive(bytes32,bool)',
      'purchases(bytes32,address)',
      'listings(bytes32)',
      'usdc()',
    ].every((signature) => contractInterface.getFunction(signature) !== null);
    const codeMarkers = [
      'registerListing(bytes32,uint256)',
      'purchase(bytes32)',
      'updateListingPrice(bytes32,uint256)',
      'setListingActive(bytes32,bool)',
      'purchases(bytes32,address)',
      'listings(bytes32)',
    ].map((signature) => contractInterface.getFunction(signature)?.selector ?? '');
    const event = contractInterface.getEvent('PurchaseCompleted(bytes32,bytes32,address,address,address,uint256,uint64)');
    const purchaseEventAvailable = event?.inputs.map((input) => input.name).join(',') ===
      'purchaseId,listingId,buyer,creator,token,amount,timestamp';
    if (event) codeMarkers.push(event.topicHash);
    return { available: true, requiredFunctionsAvailable, purchaseEventAvailable, codeMarkers };
  } catch {
    return { available: false, requiredFunctionsAvailable: false, purchaseEventAvailable: false, codeMarkers: [] as string[] };
  }
}

function gatePaymentsInterface() {
  const raw = JSON.parse(readFileSync(ABI_PATH, 'utf8'));
  const abi = Array.isArray(raw) ? raw : raw.abi;
  if (!Array.isArray(abi)) throw new ApiError(503, 'GATEPAYMENTS_ABI_INVALID', 'GatePayments ABI is invalid.');
  return new Interface(abi);
}

async function chainReadiness() {
  const abiStatus = deployedAbiStatus();
  const configuredContractAddress = isAddress(CONTRACT_ADDRESS_RAW) ? getAddress(CONTRACT_ADDRESS_RAW) : null;
  const configuredTokenAddress = isAddress(TOKEN_ADDRESS_RAW) ? getAddress(TOKEN_ADDRESS_RAW) : null;
  const result: Record<string, unknown> = {
    chainId: CHAIN_ID,
    network: LOCAL_MODE ? 'Local Hardhat' : 'Polygon Amoy',
    mode: GATEPAYMENTS_MODE,
    confirmationsRequired: CONFIRMATIONS_REQUIRED,
    contractAddress: configuredContractAddress,
    contractCodeBytes: 0,
    contractTokenAddress: null,
    configuredTokenAddress,
    tokenCodeBytes: 0,
    tokenName: null,
    tokenSymbol: null,
    tokenDecimals: null,
    abiAvailable: abiStatus.available,
    requiredContractFunctionsAvailable: abiStatus.requiredFunctionsAvailable,
    purchaseEventAvailable: abiStatus.purchaseEventAvailable,
    contractBytecodeMatchesAbi: false,
    purchaseVerificationReady: false,
    transactionPermission: 'disabled',
    paymentReady: false,
    blockers: [] as string[],
  };
  const blockers = result.blockers as string[];
  if (!['local', 'polygon-amoy'].includes(GATEPAYMENTS_MODE)) blockers.push('GATEPAYMENTS_MODE must be local or polygon-amoy.');
  if (!LOCAL_MODE && CONFIGURED_AMOY_CHAIN_ID !== 80002) blockers.push('Polygon Amoy configuration must use chain ID 80002.');
  if (!configuredContractAddress) blockers.push(`A valid ${LOCAL_MODE ? 'local GatePayments' : 'GatePayments'} contract address is not configured.`);
  if (!configuredTokenAddress) blockers.push(`A valid ${LOCAL_MODE ? 'local TestUSDC' : 'Polygon Amoy token'} address is not configured.`);
  if (configuredContractAddress) {
    const rpc = provider();
    try {
      const network = await rpc.getNetwork();
      if (network.chainId !== BigInt(CHAIN_ID)) blockers.push(`RPC chain ID ${network.chainId} does not match configured chain ID ${CHAIN_ID}.`);
      const contractCode = await rpc.getCode(configuredContractAddress);
      result.contractCodeBytes = contractCode === '0x' ? 0 : (contractCode.length - 2) / 2;
      if (contractCode === '0x') blockers.push('No contract code exists at the configured GatePayments address.');
      if (contractCode !== '0x') {
        const codeMarkersFound = abiStatus.codeMarkers.length > 0 &&
          abiStatus.codeMarkers.every((marker) => contractCode.toLowerCase().includes(marker.slice(2).toLowerCase()));
        result.contractBytecodeMatchesAbi = codeMarkersFound;
        if (!codeMarkersFound) blockers.push('Configured GatePayments address bytecode does not match the generated ABI selectors and event topic.');
        const contract = new Contract(configuredContractAddress, ['function usdc() view returns (address)'], rpc);
        const returnedToken = getAddress(await contract.usdc());
        result.contractTokenAddress = returnedToken;
        if (configuredTokenAddress && returnedToken !== configuredTokenAddress) blockers.push('GatePayments usdc() does not match the configured token address.');
        const tokenCode = await rpc.getCode(returnedToken);
        result.tokenCodeBytes = tokenCode === '0x' ? 0 : (tokenCode.length - 2) / 2;
        if (tokenCode === '0x') {
          blockers.push('The configured token address has no code; token metadata cannot be verified.');
        } else {
          const token = new Contract(returnedToken, TOKEN_ABI, rpc);
          const [name, symbol, decimals] = await Promise.all([token.name(), token.symbol(), token.decimals()]);
          result.tokenName = String(name);
          result.tokenSymbol = String(symbol);
          result.tokenDecimals = Number(decimals);
          if (Number(decimals) !== 6) blockers.push('Configured token must use six decimals.');
          if (LOCAL_MODE) {
            if (CHAIN_ID !== 31337) blockers.push('Local Hardhat mode must use chain ID 31337.');
            if (String(name) !== 'Gate Test USDC' || String(symbol) !== 'gUSDC') blockers.push('Local mode must use the Gate Test USDC token.');
          } else {
            if (CHAIN_ID !== 80002) blockers.push('Polygon Amoy mode must use chain ID 80002.');
            if (returnedToken.toLowerCase() !== EXPECTED_AMOY_USDC.toLowerCase()) blockers.push('Configured token is not Circle\'s documented Polygon Amoy USDC address.');
            if (String(symbol) !== 'USDC' || String(name).trim() !== 'USDC') blockers.push('Token name and symbol do not match Circle Polygon Amoy USDC.');
          }
        }
      }
    } catch (error) {
      blockers.push(error instanceof Error ? `${LOCAL_MODE ? 'Local Hardhat' : 'Amoy'} read-only verification failed: ${error.message}` : 'Chain read-only verification failed.');
    } finally {
      await rpc.destroy();
    }
  }
  if (!abiStatus.available) blockers.push('GatePayments ABI is missing from contracts/abi/GatePayments.json.');
  else {
    if (!abiStatus.requiredFunctionsAvailable) blockers.push('GatePayments ABI is missing one or more required functions.');
    if (!abiStatus.purchaseEventAvailable) blockers.push('GatePayments ABI does not match the expected PurchaseCompleted event fields.');
  }
  const transactionPermission = gateTransactionPermission({
    mode: GATEPAYMENTS_MODE,
    chainId: CHAIN_ID,
    configuredAmoyChainId: CONFIGURED_AMOY_CHAIN_ID,
    localTestOptIn: process.env.GATEPAYMENTS_ENABLE_LOCAL_TESTS === 'true',
    amoyTestOptIn: process.env.GATEPAYMENTS_ENABLE_AMOY_TEST_TRANSACTIONS === 'true',
    liveOptIn: process.env.GATEPAYMENTS_ENABLE_LIVE_TRANSACTIONS === 'true',
  });
  result.transactionPermission = transactionPermission;
  const transactionsExplicitlyEnabled = transactionPermission !== 'disabled';
  result.purchaseVerificationReady = blockers.length === 0;
  if (!transactionsExplicitlyEnabled) {
    blockers.push(LOCAL_MODE
      ? 'Local test transactions are disabled by configuration.'
      : 'Polygon Amoy transactions are disabled. Enable the Amoy test transaction opt-in or the separate live transaction setting.');
  }
  result.paymentReady = blockers.length === 0;
  return result;
}

function isAddress(value: string) {
  try {
    getAddress(value);
    return true;
  } catch {
    return false;
  }
}

async function requireTransactionsReady() {
  const readiness = await chainReadiness();
  if (!readiness.paymentReady) {
    throw new ApiError(503, 'GATEPAYMENTS_NOT_READY', `GatePayments transactions are disabled: ${(readiness.blockers as string[]).join(' ')}`);
  }
  return readiness;
}

async function getConfirmedTransaction(txHash: string, expectedSigner: string, forPurchaseVerification = false) {
  const readiness = forPurchaseVerification
    ? await chainReadiness()
    : await requireTransactionsReady();
  if (forPurchaseVerification && !readiness.purchaseVerificationReady) {
    throw new ApiError(503, 'GATEPAYMENTS_NOT_READY', `GatePayments purchase verification is unavailable: ${(readiness.blockers as string[]).join(' ')}`);
  }
  const contractAddress = readiness.contractAddress as string;
  const rpc = provider();
  try {
    const [transaction, receipt, currentBlock] = await Promise.all([
      rpc.getTransaction(txHash),
      rpc.getTransactionReceipt(txHash),
      rpc.getBlockNumber(),
    ]);
    if (!transaction || !receipt) throw new ApiError(202, 'PAYMENT_NOT_CONFIRMED', 'Transaction is not yet available on the configured network.');
    if (receipt.status !== 1) throw new ApiError(400, 'TRANSACTION_FAILED', 'The submitted transaction failed.');
    if (!transaction.to || getAddress(transaction.to) !== getAddress(contractAddress)) {
      throw new ApiError(400, 'WRONG_CONTRACT', 'Transaction was not sent to the configured GatePayments contract.');
    }
    if (getAddress(transaction.from) !== getAddress(expectedSigner)) {
      throw new ApiError(400, 'WRONG_WALLET', 'Transaction sender does not match the associated wallet.');
    }
    const confirmations = currentBlock - receipt.blockNumber + 1;
    if (confirmations < CONFIRMATIONS_REQUIRED) {
      throw new ApiError(202, 'PAYMENT_NOT_CONFIRMED', `Transaction has ${confirmations} of ${CONFIRMATIONS_REQUIRED} required confirmations.`);
    }
    return { readiness, receipt, transaction, rpc };
  } catch (error) {
    await rpc.destroy();
    throw error;
  }
}

function findContractEvent(receipt: Awaited<ReturnType<JsonRpcProvider['getTransactionReceipt']>>, eventName: string) {
  if (!receipt) throw new ApiError(202, 'PAYMENT_NOT_CONFIRMED', 'Transaction receipt is unavailable.');
  const contractAddress = getAddress(CONTRACT_ADDRESS_RAW);
  const contractInterface = gatePaymentsInterface();
  return receipt.logs
    .filter((log) => getAddress(log.address) === contractAddress)
    .map((log) => ({ log, parsed: contractInterface.parseLog(log) }))
    .find(({ parsed }) => parsed?.name === eventName);
}

async function creatorWalletFor(link: { creator_id: string }) {
  const { data, error } = await adminClient().from('profiles').select('wallet_address').eq('id', link.creator_id).single();
  if (error || !data?.wallet_address) {
    throw new ApiError(409, 'CREATOR_WALLET_REQUIRED', 'Associate and verify the creator wallet before using GatePayments.');
  }
  return getAddress(data.wallet_address);
}

function routeParam(request: Request, name: string) {
  const value = request.params[name];
  return Array.isArray(value) ? value[0] || '' : value || '';
}

function respondError(error: unknown, request: Request, response: Response, _next: NextFunction) {
  if (error instanceof multer.MulterError) {
    response.status(400).json({ error: { code: 'INVALID_UPLOAD', message: error.code === 'LIMIT_FILE_SIZE' ? 'File exceeds the 25 MB limit.' : 'The uploaded file could not be accepted.', requestId: request.requestId } });
    return;
  }
  const status = error instanceof ApiError ? error.status : 500;
  const code = error instanceof ApiError ? error.code : 'INTERNAL_ERROR';
  const message = error instanceof ApiError ? error.message : 'An unexpected server error occurred.';
  if (status >= 500) console.error({ requestId: request.requestId, error: error instanceof Error ? error.message : 'unknown' });
  response.status(status).json({ error: { code, message, requestId: request.requestId } });
}

app.disable('x-powered-by');
app.use((request, response, next) => {
  request.requestId = randomUUID();
  response.setHeader('X-Request-Id', request.requestId);
  next();
});
app.use(helmet());
app.use(cors({ origin: FRONTEND_URL.split(',').map((origin) => origin.trim()), credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use('/api/', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-8', legacyHeaders: false }));

const router = express.Router();
const authRateLimit = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false });
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
  fileFilter: (_request, file, callback) => {
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'text/plain', 'application/zip'];
    if (allowed.includes(file.mimetype)) callback(null, true);
    else callback(new ApiError(400, 'INVALID_FILE_TYPE', 'Upload a PDF, PNG, JPEG, GIF, WebP, plain-text, or ZIP file.'));
  },
});

async function requireAuth(request: Request, _response: Response, next: NextFunction) {
  try {
    const authorization = request.header('authorization') || '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    if (!token) throw new ApiError(401, 'AUTH_REQUIRED', 'Sign in to continue.');
    const { data, error } = await authClient().auth.getUser(token);
    if (error || !data.user) throw new ApiError(401, 'INVALID_SESSION', 'Your session is invalid or has expired.');
    request.userId = data.user.id;
    next();
  } catch (error) {
    next(error);
  }
}

async function loadLink(linkId: string) {
  if (!z.string().uuid().safeParse(linkId).success) throw new ApiError(400, 'INVALID_LINK_ID', 'Content link identifier is invalid.');
  const db = adminClient();
  const { data, error } = await db.from('content_links').select('*').eq('id', linkId).maybeSingle();
  if (error) throw new ApiError(500, 'DATABASE_ERROR', 'Could not load the content link.');
  if (!data) throw new ApiError(404, 'LINK_NOT_FOUND', 'Content link was not found.');
  return data;
}

async function requireOwnedLink(linkId: string, userId: string) {
  const link = await loadLink(linkId);
  if (link.creator_id !== userId) throw new ApiError(404, 'LINK_NOT_FOUND', 'Content link was not found.');
  return link;
}

async function requireActivePurchaseEntitlement(linkId: string, buyerWallet: string) {
  const db = adminClient();
  const { data: entitlement, error: entitlementError } = await db.from('entitlements')
    .select('purchase_id')
    .eq('link_id', linkId)
    .eq('buyer_wallet', buyerWallet)
    .is('revoked_at', null)
    .maybeSingle();
  if (entitlementError) throw new ApiError(500, 'DATABASE_ERROR', 'Could not verify this content entitlement.');
  if (!entitlement) throw new ApiError(403, 'ENTITLEMENT_REQUIRED', 'A verified purchase from this wallet is required.');

  const { data: purchase, error: purchaseError } = await db.from('purchases')
    .select('id')
    .eq('id', entitlement.purchase_id)
    .eq('link_id', linkId)
    .eq('buyer_wallet', buyerWallet)
    .eq('status', 'confirmed')
    .maybeSingle();
  if (purchaseError) throw new ApiError(500, 'DATABASE_ERROR', 'Could not verify the purchase for this content.');
  if (!purchase) throw new ApiError(403, 'ENTITLEMENT_REQUIRED', 'A verified purchase from this wallet is required.');
}

router.get('/health', (_request, response) => {
  response.json({
    status: 'ok',
    chainId: CHAIN_ID,
    network: LOCAL_MODE ? 'Local Hardhat' : 'Polygon Amoy',
    gatePaymentsContract: isAddress(CONTRACT_ADDRESS_RAW) ? getAddress(CONTRACT_ADDRESS_RAW) : null,
    configuration: {
      supabase: Boolean(
        process.env.SUPABASE_URL &&
        (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY),
      ),
      mode: GATEPAYMENTS_MODE,
      rpc: LOCAL_MODE
        ? process.env.LOCAL_RPC_URL ? 'configured' : 'local-default'
        : process.env.POLYGON_AMOY_RPC_URL ? 'configured' : 'public-default',
      gatePaymentsAbi: existsSync(ABI_PATH),
    },
  });
});

router.get('/chain/readiness', async (_request, response) => {
  response.json(await chainReadiness());
});

router.get('/me', requireAuth, async (request, response) => {
  const db = adminClient();
  const { data, error } = await db.from('profiles').select('id,display_name,username,wallet_address,created_at,updated_at').eq('id', request.userId).maybeSingle();
  if (error) throw new ApiError(500, 'DATABASE_ERROR', 'Could not load your profile.');
  response.json({ profile: data });
});

router.patch('/me', requireAuth, async (request, response) => {
  const parsed = z.object({ display_name: z.string().trim().min(1).max(80) }).safeParse(request.body);
  if (!parsed.success) throw new ApiError(400, 'INVALID_PROFILE', 'Display name must be between 1 and 80 characters.');
  const { data, error } = await adminClient().from('profiles').update({ display_name: parsed.data.display_name, updated_at: new Date().toISOString() }).eq('id', request.userId).select('id,display_name,username,wallet_address,created_at,updated_at').single();
  if (error) throw new ApiError(500, 'DATABASE_ERROR', 'Could not update your profile.');
  response.json({ profile: data });
});

router.post('/me/wallet/challenge', requireAuth, authRateLimit, async (request, response) => {
  const parsed = walletSchema.safeParse(request.body);
  if (!parsed.success) throw new ApiError(400, 'INVALID_WALLET', 'Enter a valid EVM wallet address.');
  const address = getAddress(parsed.data.address);
  const nonce = randomBytes(24).toString('hex');
  const message = `Gate wallet association\nUser: ${request.userId}\nWallet: ${address}\nNonce: ${nonce}\nExpires: ${new Date(Date.now() + 5 * 60_000).toISOString()}`;
  walletChallenges.set(request.userId!, { message, address, expires: Date.now() + 5 * 60_000 });
  response.json({ message });
});

router.post('/me/wallet/verify', requireAuth, authRateLimit, async (request, response) => {
  const parsed = z.object({ address: z.string().regex(/^0x[a-fA-F0-9]{40}$/), signature: z.string().min(100).max(200) }).safeParse(request.body);
  if (!parsed.success) throw new ApiError(400, 'INVALID_SIGNATURE', 'Wallet signature request is invalid.');
  const challenge = walletChallenges.get(request.userId!);
  walletChallenges.delete(request.userId!);
  const address = getAddress(parsed.data.address);
  if (!challenge || challenge.expires < Date.now() || challenge.address !== address) throw new ApiError(400, 'CHALLENGE_EXPIRED', 'Request a new wallet verification challenge.');
  let signer: string;
  try { signer = getAddress(verifyMessage(challenge.message, parsed.data.signature)); }
  catch { throw new ApiError(400, 'INVALID_SIGNATURE', 'Wallet signature could not be verified.'); }
  if (signer !== address) throw new ApiError(400, 'INVALID_SIGNATURE', 'Signature does not match the wallet address.');
  const { data, error } = await adminClient().from('profiles').update({ wallet_address: address, updated_at: new Date().toISOString() }).eq('id', request.userId).select('wallet_address').single();
  if (error) throw new ApiError(error.code === '23505' ? 409 : 500, error.code === '23505' ? 'WALLET_IN_USE' : 'DATABASE_ERROR', error.code === '23505' ? 'This wallet is associated with another profile.' : 'Could not associate this wallet.');
  response.json({ wallet_address: data.wallet_address });
});

router.get('/links', requireAuth, async (request, response) => {
  const { data, error } = await adminClient().from('content_links').select('id,title,description,slug,price_minor,contract_listing_id,status,created_at,updated_at').eq('creator_id', request.userId).order('created_at', { ascending: false });
  if (error) throw new ApiError(500, 'DATABASE_ERROR', 'Could not load your links.');
  response.json(data);
});

router.get('/links/:id', requireAuth, async (request, response) => {
  const link = await requireOwnedLink(routeParam(request, 'id'), request.userId!);
  response.json({
    id: link.id,
    title: link.title,
    description: link.description,
    slug: link.slug,
    price_minor: link.price_minor,
    contract_listing_id: link.contract_listing_id,
    status: link.status,
    created_at: link.created_at,
    updated_at: link.updated_at,
  });
});

router.post('/links', requireAuth, upload.single('file'), async (request, response) => {
  const parsed = linkSchema.safeParse(request.body);
  if (!parsed.success) throw new ApiError(400, 'INVALID_LINK', 'Check the title, description, price, and slug fields.');
  if (!validSlug(parsed.data.slug)) throw new ApiError(400, 'INVALID_SLUG', 'Slug must use lowercase letters, digits, or hyphens and be 3 to 50 characters.');
  if (!request.file) throw new ApiError(400, 'FILE_REQUIRED', 'A protected file is required.');
  if (!await safeMime(request.file.buffer, request.file.mimetype)) throw new ApiError(400, 'INVALID_FILE_CONTENT', 'The file contents do not match an allowed file type.');
  let priceMinor: string;
  try { priceMinor = parseUsdc(parsed.data.price); }
  catch (error) { throw new ApiError(400, 'INVALID_PRICE', error instanceof Error ? error.message : 'Invalid USDC price.'); }
  const db = adminClient();
  const path = `${request.userId}/${randomUUID()}`;
  const { error: uploadError } = await db.storage.from(STORAGE_BUCKET).upload(path, request.file.buffer, { contentType: request.file.mimetype, upsert: false });
  if (uploadError) throw new ApiError(500, 'STORAGE_ERROR', 'Could not store the file in private storage.');
  const { data, error } = await db.from('content_links').insert({ creator_id: request.userId, title: parsed.data.title, description: parsed.data.description, slug: parsed.data.slug, price_minor: priceMinor, storage_path: path, status: 'draft' }).select('id,title,description,slug,price_minor,status,created_at').single();
  if (error) {
    await db.storage.from(STORAGE_BUCKET).remove([path]);
    throw new ApiError(error.code === '23505' ? 409 : 500, error.code === '23505' ? 'SLUG_TAKEN' : 'DATABASE_ERROR', error.code === '23505' ? 'That slug is already in use.' : 'Could not save this link.');
  }
  response.status(201).json(data);
});

router.patch('/links/:id', requireAuth, async (request, response) => {
  const parsed = z.object({
    title: z.string().trim().min(3).max(100),
    description: z.string().trim().max(500).optional().default(''),
    price: z.string().optional(),
    txHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/).optional(),
    walletAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/).optional(),
  }).safeParse(request.body);
  if (!parsed.success) throw new ApiError(400, 'INVALID_LINK', 'Check the title and description.');
  const linkId = routeParam(request, 'id');
  const link = await requireOwnedLink(linkId, request.userId!);
  const update: Record<string, unknown> = {
    title: parsed.data.title,
    description: parsed.data.description,
    updated_at: new Date().toISOString(),
  };
  if (parsed.data.price !== undefined) {
    let updatedPrice: string;
    try { updatedPrice = parseUsdc(parsed.data.price); }
    catch (error) { throw new ApiError(400, 'INVALID_PRICE', error instanceof Error ? error.message : 'Invalid token amount.'); }
    if (updatedPrice !== String(link.price_minor)) {
      if (link.contract_listing_id) {
        if (!parsed.data.txHash || !parsed.data.walletAddress) {
          throw new ApiError(400, 'PRICE_TRANSACTION_REQUIRED', 'A confirmed GatePayments price update transaction is required.');
        }
        const creatorWallet = await creatorWalletFor(link);
        if (getAddress(parsed.data.walletAddress) !== creatorWallet) throw new ApiError(403, 'WRONG_WALLET', 'Wallet does not match the associated creator wallet.');
        const verified = await getConfirmedTransaction(parsed.data.txHash, creatorWallet);
        try {
          const event = findContractEvent(verified.receipt, 'ListingPriceUpdated');
          const args = event?.parsed?.args;
          if (!args || String(args.listingId).toLowerCase() !== String(link.contract_listing_id).toLowerCase() || BigInt(args.price) !== BigInt(updatedPrice)) {
            throw new ApiError(400, 'PRICE_EVENT_MISMATCH', 'Transaction does not contain the expected listing price update.');
          }
          const payments = new Contract(getAddress(CONTRACT_ADDRESS_RAW), gatePaymentsInterface(), verified.rpc);
          const listing = await payments.listings(link.contract_listing_id);
          if (BigInt(listing.price) !== BigInt(updatedPrice) || getAddress(listing.creator) !== creatorWallet) {
            throw new ApiError(400, 'LISTING_STATE_MISMATCH', 'On-chain listing state does not match the requested price.');
          }
        } finally {
          await verified.rpc.destroy();
        }
      }
      update.price_minor = updatedPrice;
    }
  }
  const { data, error } = await adminClient().from('content_links').update(update).eq('id', linkId).eq('creator_id', request.userId).select('id,title,description,slug,price_minor,status,created_at').single();
  if (error) throw new ApiError(500, 'DATABASE_ERROR', 'Could not update the link.');
  response.json(data);
});

router.post('/links/:id/publish', requireAuth, async (request, response) => {
  const link = await requireOwnedLink(routeParam(request, 'id'), request.userId!);
  const parsed = creatorTransactionSchema.safeParse(request.body);
  if (!parsed.success) throw new ApiError(400, 'INVALID_TRANSACTION', 'Confirmed GatePayments transaction and wallet are required.');
  const creatorWallet = await creatorWalletFor(link);
  if (getAddress(parsed.data.walletAddress) !== creatorWallet) throw new ApiError(403, 'WRONG_WALLET', 'Wallet does not match the associated creator wallet.');
  const verified = await getConfirmedTransaction(parsed.data.txHash, creatorWallet);
  try {
    const listingId = link.contract_listing_id || keccak256(toUtf8Bytes(link.id));
    const isRegistered = Boolean(link.contract_listing_id);
    const event = findContractEvent(verified.receipt, isRegistered ? 'ListingStatusUpdated' : 'ListingRegistered');
    const args = event?.parsed?.args;
    if (!args || String(args.listingId).toLowerCase() !== listingId.toLowerCase()) {
      throw new ApiError(400, 'LISTING_EVENT_MISMATCH', 'Transaction does not contain the expected GatePayments listing event.');
    }
    if (isRegistered) {
      if (args.active !== true) throw new ApiError(400, 'LISTING_EVENT_MISMATCH', 'Listing activation event is not active.');
    } else if (getAddress(args.creator) !== creatorWallet || BigInt(args.price) !== BigInt(link.price_minor)) {
      throw new ApiError(400, 'LISTING_EVENT_MISMATCH', 'Listing registration creator or price does not match this draft.');
    }
    const payments = new Contract(getAddress(CONTRACT_ADDRESS_RAW), gatePaymentsInterface(), verified.rpc);
    const listing = await payments.listings(listingId);
    if (
      getAddress(listing.creator) !== creatorWallet ||
      BigInt(listing.price) !== BigInt(link.price_minor) ||
      listing.active !== true
    ) {
      throw new ApiError(400, 'LISTING_STATE_MISMATCH', 'On-chain listing is not active or does not match this draft.');
    }
    const { data, error } = await adminClient().from('content_links').update({
      status: 'live',
      contract_listing_id: listingId,
      updated_at: new Date().toISOString(),
    }).eq('id', link.id).eq('creator_id', request.userId).select('id,status,contract_listing_id').single();
    if (error) throw new ApiError(500, 'DATABASE_ERROR', 'Could not publish the verified GatePayments listing.');
    response.json(data);
  } finally {
    await verified.rpc.destroy();
  }
});

async function setLinkStatus(request: Request, response: Response, nextStatus: 'paused' | 'archived') {
  const link = await requireOwnedLink(routeParam(request, 'id'), request.userId!);
  if (!link.contract_listing_id) throw new ApiError(409, 'LISTING_NOT_REGISTERED', 'Publish this link on GatePayments before changing its status.');
  const parsed = creatorTransactionSchema.safeParse(request.body);
  if (!parsed.success) throw new ApiError(400, 'INVALID_TRANSACTION', 'Confirmed GatePayments transaction and wallet are required.');
  const creatorWallet = await creatorWalletFor(link);
  if (getAddress(parsed.data.walletAddress) !== creatorWallet) throw new ApiError(403, 'WRONG_WALLET', 'Wallet does not match the associated creator wallet.');
  const verified = await getConfirmedTransaction(parsed.data.txHash, creatorWallet);
  try {
    const event = findContractEvent(verified.receipt, 'ListingStatusUpdated');
    const args = event?.parsed?.args;
    if (!args || String(args.listingId).toLowerCase() !== String(link.contract_listing_id).toLowerCase() || args.active !== false) {
      throw new ApiError(400, 'LISTING_EVENT_MISMATCH', 'Transaction does not contain the expected listing deactivation.');
    }
    const payments = new Contract(getAddress(CONTRACT_ADDRESS_RAW), gatePaymentsInterface(), verified.rpc);
    const listing = await payments.listings(link.contract_listing_id);
    if (getAddress(listing.creator) !== creatorWallet || listing.active !== false) {
      throw new ApiError(400, 'LISTING_STATE_MISMATCH', 'On-chain listing is not inactive or does not belong to this creator.');
    }
    const { data, error } = await adminClient().from('content_links').update({
      status: nextStatus,
      updated_at: new Date().toISOString(),
    }).eq('id', link.id).eq('creator_id', request.userId).select('id,status').single();
    if (error) throw new ApiError(500, 'DATABASE_ERROR', 'Could not update the verified GatePayments listing.');
    response.json(data);
  } finally {
    await verified.rpc.destroy();
  }
}

router.post('/links/:id/pause', requireAuth, async (request, response, next) => {
  try {
    await setLinkStatus(request, response, 'paused');
  } catch (error) {
    next(error);
  }
});

router.post('/links/:id/archive', requireAuth, async (request, response, next) => {
  try {
    await setLinkStatus(request, response, 'archived');
  } catch (error) {
    next(error);
  }
});

router.get('/public/links/:slug', async (request, response) => {
  const db = adminClient();
  const slug = routeParam(request, 'slug');
  if (!validSlug(slug)) throw new ApiError(404, 'LINK_UNAVAILABLE', 'This link is not live or could not be found.');
  const { data: link, error } = await db.from('content_links').select('id,creator_id,title,description,slug,price_minor,contract_listing_id,status').eq('slug', slug).eq('status', 'live').maybeSingle();
  if (error || !link) throw new ApiError(404, 'LINK_UNAVAILABLE', 'This link is not live or could not be found.');
  const [{ data: profile }, { error: viewError }] = await Promise.all([
    db.from('profiles').select('display_name').eq('id', link.creator_id).single(),
    db.from('checkout_events').insert({ link_id: link.id, event_type: 'view' }),
  ]);
  if (viewError) console.error({ requestId: request.requestId, event: 'checkout_view_write_failed' });
  response.json({
    id: link.id,
    title: link.title,
    description: link.description,
    slug: link.slug,
    price_minor: link.price_minor,
    contract_listing_id: link.contract_listing_id,
    creator_name: profile?.display_name || 'Creator',
  });
});

router.post('/purchases/verify', authRateLimit, async (request, response) => {
  const parsed = verifySchema.safeParse(request.body);
  if (!parsed.success) throw new ApiError(400, 'INVALID_PAYMENT_REQUEST', 'Transaction hash, listing, or buyer wallet is invalid.');
  const link = await loadLink(parsed.data.linkId);
  if (link.status !== 'live' || !link.contract_listing_id) throw new ApiError(409, 'LINK_NOT_LIVE', 'This link is not registered and live on GatePayments.');
  const buyerWallet = getAddress(parsed.data.buyerWallet);
  const creatorWallet = await creatorWalletFor(link);
  const verified = await getConfirmedTransaction(parsed.data.txHash, buyerWallet, true);
  try {
    const event = findContractEvent(verified.receipt, 'PurchaseCompleted');
    const args = event?.parsed?.args;
    if (!args) throw new ApiError(400, 'PURCHASE_EVENT_MISSING', 'Transaction has no GatePayments PurchaseCompleted event.');
    const tokenAddress = getAddress(verified.readiness.contractTokenAddress as string);
    const actual = {
      purchaseId: String(args.purchaseId),
      listingId: String(args.listingId),
      buyer: getAddress(args.buyer),
      creator: getAddress(args.creator),
      token: getAddress(args.token),
      amount: String(args.amount),
    };
    const mismatch = validateGatePurchaseEvent(actual, {
      chainId: BigInt(CHAIN_ID),
      contractAddress: getAddress(CONTRACT_ADDRESS_RAW),
      listingId: String(link.contract_listing_id),
      buyerWallet,
      creatorWallet,
      tokenAddress,
      amountMinor: String(link.price_minor),
    });
    if (mismatch) throw new ApiError(400, mismatch.code, mismatch.message);
    const payments = new Contract(getAddress(CONTRACT_ADDRESS_RAW), gatePaymentsInterface(), verified.rpc);
    const [listing, purchased] = await Promise.all([
      payments.listings(link.contract_listing_id),
      payments.purchases(link.contract_listing_id, buyerWallet),
    ]);
    if (getAddress(listing.creator) !== creatorWallet || BigInt(listing.price) !== BigInt(link.price_minor)) {
      throw new ApiError(400, 'LISTING_STATE_MISMATCH', 'Purchase does not match the registered GatePayments listing.');
    }
    if (!purchased) throw new ApiError(400, 'PURCHASE_STATE_MISMATCH', 'GatePayments does not record this wallet as having purchased the listing.');
    const { data, error } = await adminClient().rpc('record_verified_purchase', {
      p_link_id: link.id,
      p_creator_id: link.creator_id,
      p_buyer_wallet: buyerWallet,
      p_amount_minor: link.price_minor,
      p_token_address: tokenAddress,
      p_chain_id: CHAIN_ID,
      p_tx_hash: verified.receipt.hash,
      p_log_index: event.log.index,
      p_block_number: verified.receipt.blockNumber,
    });
    if (error || !data) throw new ApiError(500, 'PURCHASE_RECORD_FAILED', 'Could not record the verified GatePayments purchase.');
    response.json({ status: 'confirmed', purchaseId: data });
  } finally {
    await verified.rpc.destroy();
  }
});

router.get('/purchases', requireAuth, async (request, response) => {
  const db = adminClient();
  const { data: profile } = await db.from('profiles').select('wallet_address').eq('id', request.userId).single();
  if (!profile?.wallet_address) return response.json([]);
  const { data, error } = await db.from('purchases').select('id,amount_minor,buyer_wallet,tx_hash,confirmed_at,status,content_links(title)').eq('buyer_wallet', getAddress(profile.wallet_address)).eq('status', 'confirmed').order('confirmed_at', { ascending: false });
  if (error) throw new ApiError(500, 'DATABASE_ERROR', 'Could not load your purchases.');
  response.json((data || []).map((purchase: any) => ({ ...purchase, link_title: purchase.content_links?.title || 'Paid content' })));
});

router.get('/creator/purchases', requireAuth, async (request, response) => {
  const { data, error } = await adminClient().from('purchases').select('id,link_id,amount_minor,buyer_wallet,tx_hash,confirmed_at,status,content_links(title)').eq('creator_id', request.userId).eq('status', 'confirmed').order('confirmed_at', { ascending: false }).limit(100);
  if (error) throw new ApiError(500, 'DATABASE_ERROR', 'Could not load creator sales.');
  response.json((data || []).map((purchase: any) => ({ ...purchase, link_title: purchase.content_links?.title || 'Paid content' })));
});

router.get('/creator/analytics', requireAuth, async (request, response) => {
  const { data, error } = await adminClient().rpc('creator_analytics', { p_creator_id: request.userId });
  if (error || !data) throw new ApiError(500, 'DATABASE_ERROR', 'Could not calculate verified analytics.');
  const checkoutViews = Number(data.checkout_views);
  response.json({
    ...data,
    conversion_rate: checkoutViews ? Number(data.unlocks) / checkoutViews * 100 : null,
  });
});

router.post('/content/:linkId/challenge', authRateLimit, async (request, response) => {
  const linkId = routeParam(request, 'linkId');
  await loadLink(linkId);
  const parsed = walletSchema.safeParse({ address: request.body?.walletAddress });
  if (!parsed.success) throw new ApiError(400, 'INVALID_WALLET', 'Enter a valid buyer wallet address.');
  const address = getAddress(parsed.data.address);
  await requireActivePurchaseEntitlement(linkId, address);
  const nonce = randomBytes(24).toString('hex');
  const message = `Gate content access\nLink: ${linkId}\nWallet: ${address}\nNonce: ${nonce}\nExpires: ${new Date(Date.now() + 5 * 60_000).toISOString()}`;
  accessChallenges.set(`${linkId}:${address.toLowerCase()}`, { message, expires: Date.now() + 5 * 60_000 });
  response.json({ message });
});

router.post('/content/:linkId/access', authRateLimit, async (request, response) => {
  const linkId = routeParam(request, 'linkId');
  await loadLink(linkId);
  const parsed = z.object({ walletAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/), signature: z.string().min(100).max(200) }).safeParse(request.body);
  if (!parsed.success) throw new ApiError(400, 'INVALID_SIGNATURE', 'Wallet access proof is invalid.');
  const address = getAddress(parsed.data.walletAddress);
  const key = `${linkId}:${address.toLowerCase()}`;
  const challenge = accessChallenges.get(key);
  accessChallenges.delete(key);
  if (!challenge || challenge.expires < Date.now()) throw new ApiError(400, 'CHALLENGE_EXPIRED', 'Request a new content access challenge.');
  let signer: string;
  try { signer = getAddress(verifyMessage(challenge.message, parsed.data.signature)); }
  catch { throw new ApiError(400, 'INVALID_SIGNATURE', 'Wallet signature could not be verified.'); }
  if (signer !== address) throw new ApiError(403, 'WRONG_WALLET', 'Signature does not match the entitled wallet.');
  await requireActivePurchaseEntitlement(linkId, address);
  const db = adminClient();
  const link = await loadLink(linkId);
  const { data, error } = await db.storage.from(STORAGE_BUCKET).createSignedUrl(link.storage_path, 60, { download: true });
  if (error || !data?.signedUrl) throw new ApiError(500, 'CONTENT_UNAVAILABLE', 'Could not create temporary content access.');
  response.json({ url: data.signedUrl, expires_in: 60 });
});

app.use('/api/v1', router);
app.use((_request, response) => response.status(404).json({ error: { code: 'NOT_FOUND', message: 'API endpoint was not found.' } }));
app.use(respondError);

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => console.log(`Gate API listening on http://localhost:${PORT}`));
}

export { app };