import crypto from "crypto";
import { OrderStatus } from "@/types/database";

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["accepted", "cancelled"],
  accepted: ["preparing", "ready", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["picked_up", "delivered"],
  picked_up: ["out_for_delivery", "delivered"],
  out_for_delivery: ["delivered"],
  delivered: [],
  cancelled: [],
};

export function canTransitionOrderStatus(
  from: OrderStatus,
  to: OrderStatus
): boolean {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertValidOrderTransition(
  from: OrderStatus,
  to: OrderStatus
): void {
  if (!canTransitionOrderStatus(from, to)) {
    throw new Error(`Illegal order status transition from '${from}' to '${to}'`);
  }
}

function getQrSecret(): string {
  return (
    process.env.CAMPUSBITE_QR_SECRET ||
    process.env.CAMPUSBITE_SESSION_SECRET ||
    "campusbite-local-qr-signing-secret-2026"
  );
}

/**
 * Generates an HMAC-SHA256 signed QR payload:
 * CB|<orderNumber>|<8-char hex signature>
 */
export function signQrToken(orderNumber: string): string {
  const clean = orderNumber.trim().toUpperCase();
  const sig = crypto
    .createHmac("sha256", getQrSecret())
    .update(clean)
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();
  return `CBQR-${clean}-${sig}`;
}

export function verifyQrToken(token: string): {
  valid: boolean;
  orderNumber?: string;
} {
  const parts = token.trim().toUpperCase().split("-");
  // Expected: CBQR - CB - HHMM - XXXX - SIG8 (5 parts) or CBQR-<ORDER>-<SIG8>
  if (parts.length < 3 || parts[0] !== "CBQR") {
    return { valid: false };
  }
  const sig = parts[parts.length - 1];
  const orderNumber = parts.slice(1, -1).join("-");
  const expected = signQrToken(orderNumber);
  return {
    valid: expected === token.trim().toUpperCase() && sig.length === 8,
    orderNumber,
  };
}
