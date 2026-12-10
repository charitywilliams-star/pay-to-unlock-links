import { BrowserProvider, Contract, keccak256, toUtf8Bytes, type TransactionReceipt } from "ethers";
import gatePaymentsAbi from "../../../contracts/abi/GatePayments.json";
import { getInjectedProvider } from "./wallet";

export type GatePaymentsReadiness = {
  chainId: number;
  network: string;
  confirmationsRequired?: number;
  contractAddress: string | null;
  configuredTokenAddress: string | null;
  contractTokenAddress: string | null;
  paymentReady: boolean;
  blockers: string[];
};

const erc20Abi = [
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function decimals() view returns (uint8)",
  "function name() view returns (string)",
  "function symbol() view returns (string)",
];

export function listingIdForLink(linkId: string) {
  return keccak256(toUtf8Bytes(linkId));
}

export function allowanceApprovals(currentAllowance: bigint, requiredAmount: bigint) {
  if (currentAllowance >= requiredAmount) return [];
  return currentAllowance > 0n ? [0n, requiredAmount] : [requiredAmount];
}

function requiredConfirmations(readiness: GatePaymentsReadiness) {
  return readiness.confirmationsRequired ?? 1;
}

function assertReady(readiness: GatePaymentsReadiness) {
  if (!readiness.paymentReady || !readiness.contractAddress || !readiness.configuredTokenAddress) {
    throw new Error(`GatePayments transactions are disabled: ${readiness.blockers.join(" ")}`);
  }
}

async function getWalletContext(readiness: GatePaymentsReadiness) {
  assertReady(readiness);
  const ethereum = getInjectedProvider();
  if (!ethereum) throw new Error("Install an injected EVM wallet to continue.");
  const provider = new BrowserProvider(ethereum as any);
  const network = await provider.getNetwork();
  if (network.chainId !== BigInt(readiness.chainId)) {
    throw new Error(`Switch your wallet to ${readiness.network} before continuing.`);
  }
  const signer = await provider.getSigner();
  return { provider, signer, signerAddress: await signer.getAddress() };
}

export async function registerGateListing(
  readiness: GatePaymentsReadiness,
  linkId: string,
  priceMinor: string,
) {
  const { signer, signerAddress } = await getWalletContext(readiness);
  const contract = new Contract(readiness.contractAddress!, gatePaymentsAbi, signer);
  const transaction = await contract.registerListing(listingIdForLink(linkId), BigInt(priceMinor));
  const receipt = await transaction.wait(requiredConfirmations(readiness)) as TransactionReceipt | null;
  if (!receipt) throw new Error("Listing registration transaction was not confirmed.");
  return { txHash: receipt.hash, listingId: listingIdForLink(linkId), creator: signerAddress };
}

export async function setGateListingActive(
  readiness: GatePaymentsReadiness,
  listingId: string,
  active: boolean,
) {
  const { signer } = await getWalletContext(readiness);
  const contract = new Contract(readiness.contractAddress!, gatePaymentsAbi, signer);
  const transaction = await contract.setListingActive(listingId, active);
  const receipt = await transaction.wait(requiredConfirmations(readiness)) as TransactionReceipt | null;
  if (!receipt) throw new Error("Listing status transaction was not confirmed.");
  return receipt.hash;
}

export async function updateGateListingPrice(
  readiness: GatePaymentsReadiness,
  listingId: string,
  priceMinor: string,
) {
  const { signer } = await getWalletContext(readiness);
  const contract = new Contract(readiness.contractAddress!, gatePaymentsAbi, signer);
  const transaction = await contract.updateListingPrice(listingId, BigInt(priceMinor));
  const receipt = await transaction.wait(requiredConfirmations(readiness)) as TransactionReceipt | null;
  if (!receipt) throw new Error("Listing price transaction was not confirmed.");
  return receipt.hash;
}

export async function purchaseGateListing(
  readiness: GatePaymentsReadiness,
  listingId: string,
  priceMinor: string,
  onApproval?: () => void,
) {
  const { signer, signerAddress } = await getWalletContext(readiness);
  const paymentContract = new Contract(readiness.contractAddress!, gatePaymentsAbi, signer);
  const [tokenAddress, listing, alreadyPurchased] = await Promise.all([
    paymentContract.usdc() as Promise<string>,
    paymentContract.listings(listingId),
    paymentContract.purchases(listingId, signerAddress) as Promise<boolean>,
  ]);
  if (tokenAddress.toLowerCase() !== readiness.configuredTokenAddress!.toLowerCase()) {
    throw new Error("GatePayments token address does not match the verified configuration.");
  }
  if (alreadyPurchased) throw new Error("This wallet has already purchased this listing.");
  if (!listing.active) throw new Error("This listing is not active.");
  if (BigInt(listing.price) !== BigInt(priceMinor)) {
    throw new Error("The on-chain listing price changed. Reload this listing before paying.");
  }

  const token = new Contract(readiness.configuredTokenAddress!, erc20Abi, signer);
  const decimals = Number(await token.decimals());
  if (decimals !== 6) throw new Error("The configured payment token must use six decimals.");
  const currentAllowance = BigInt(await token.allowance(signerAddress, readiness.contractAddress!));
  const price = BigInt(priceMinor);
  const approvalAmounts = allowanceApprovals(currentAllowance, price);
  if (approvalAmounts.length) {
    onApproval?.();
    for (const amount of approvalAmounts) {
      const approval = await token.approve(readiness.contractAddress!, amount);
      if (!await approval.wait(requiredConfirmations(readiness))) throw new Error("USDC approval was not confirmed.");
    }
  }

  const transaction = await paymentContract.purchase(listingId);
  const receipt = await transaction.wait(requiredConfirmations(readiness)) as TransactionReceipt | null;
  if (!receipt) throw new Error("Purchase transaction was not confirmed.");
  return { txHash: receipt.hash, buyer: signerAddress };
}
