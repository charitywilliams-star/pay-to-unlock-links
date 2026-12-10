import { describe, expect, it } from "vitest";
import {
  allowanceApprovals,
  listingIdForLink,
  purchaseGateListing,
  type GatePaymentsReadiness,
} from "./gatePayments";

describe("GatePayments transaction guards", () => {
  it("derives stable bytes32 listing IDs from the off-chain link ID", () => {
    const listingId = listingIdForLink("f8a0cf6a-222b-4a14-9ee9-0dcfca14aadb");
    expect(listingId).toMatch(/^0x[0-9a-f]{64}$/);
    expect(listingIdForLink("f8a0cf6a-222b-4a14-9ee9-0dcfca14aadb")).toBe(listingId);
  });

  it("does not start a wallet transaction until readiness is explicitly enabled", async () => {
    const readiness: GatePaymentsReadiness = {
      chainId: 80002,
      network: "Polygon Amoy",
      contractAddress: null,
      configuredTokenAddress: null,
      contractTokenAddress: null,
      paymentReady: false,
      blockers: ["No verified GatePayments deployment is configured."],
    };

    await expect(purchaseGateListing(readiness, `0x${"1".repeat(64)}`, "1000000"))
      .rejects.toThrow(/transactions are disabled/);
  });

  it("requests only the missing allowance and resets nonzero allowance before replacement", () => {
    expect(allowanceApprovals(0n, 2_500_000n)).toEqual([2_500_000n]);
    expect(allowanceApprovals(1_000_000n, 2_500_000n)).toEqual([0n, 2_500_000n]);
    expect(allowanceApprovals(3_000_000n, 2_500_000n)).toEqual([]);
  });
});
