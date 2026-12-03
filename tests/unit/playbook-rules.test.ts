import { describe, expect, it } from "vitest";
import {
  assertValidOrderTransition,
  canTransitionOrderStatus,
  signQrToken,
  verifyQrToken,
} from "@/lib/domain/order-state-machine";
import { checkRateLimit } from "@/lib/rate-limit";
import { computePartnerLevel, haversineMeters } from "@/lib/utils";

describe("Order State Machine", () => {
  it("allows valid status progressions", () => {
    expect(canTransitionOrderStatus("pending", "accepted")).toBe(true);
    expect(canTransitionOrderStatus("accepted", "preparing")).toBe(true);
    expect(canTransitionOrderStatus("preparing", "ready")).toBe(true);
    expect(canTransitionOrderStatus("ready", "picked_up")).toBe(true);
    expect(canTransitionOrderStatus("picked_up", "out_for_delivery")).toBe(true);
    expect(canTransitionOrderStatus("out_for_delivery", "delivered")).toBe(true);
  });

  it("rejects illegal backward or post-terminal transitions", () => {
    expect(() => assertValidOrderTransition("delivered", "pending")).toThrow();
    expect(() => assertValidOrderTransition("cancelled", "ready")).toThrow();
    expect(canTransitionOrderStatus("ready", "pending")).toBe(false);
  });
});

describe("Signed QR Tokens", () => {
  it("signs and verifies authentic order QR tokens", () => {
    const token = signQrToken("CB-1215-ABCD");
    expect(token.startsWith("CBQR-CB-1215-ABCD-")).toBe(true);
    expect(verifyQrToken(token)).toEqual({
      valid: true,
      orderNumber: "CB-1215-ABCD",
    });
  });

  it("rejects tampered QR tokens", () => {
    const token = signQrToken("CB-1215-ABCD");
    const tampered = token.slice(0, -2) + "FF";
    expect(verifyQrToken(tampered).valid).toBe(false);
  });
});

describe("Campus Utilities & Rate Limiting", () => {
  it("computes campus distances accurately with Haversine", () => {
    const dist = haversineMeters(10.9027, 76.9006, 10.9044, 76.8988);
    expect(dist).toBeGreaterThan(200);
    expect(dist).toBeLessThan(350);
  });

  it("computes delivery partner levels", () => {
    expect(computePartnerLevel(0)).toBe("bronze");
    expect(computePartnerLevel(150)).toBe("silver");
    expect(computePartnerLevel(320)).toBe("gold");
  });

  it("enforces sliding window rate limits", () => {
    const key = `unit-test-${Date.now()}`;
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(false);
  });
});
