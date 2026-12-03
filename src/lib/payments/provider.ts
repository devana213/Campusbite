import crypto from "crypto";

export interface CreatePaymentIntentInput {
  orderId: string;
  orderNumber: string;
  amountINR: number;
  method: "upi" | "cash_on_pickup" | "cash_on_delivery";
}

export interface PaymentIntentResult {
  provider: "demo_mock" | "razorpay";
  paymentReference: string;
  status: "demo_paid" | "pending_cod" | "awaiting_capture";
}

export interface PaymentProvider {
  name: "demo_mock" | "razorpay";
  createIntent(input: CreatePaymentIntentInput): Promise<PaymentIntentResult>;
  verifyWebhookSignature(payload: string, signature: string): boolean;
}

export class DemoMockPaymentProvider implements PaymentProvider {
  name = "demo_mock" as const;

  async createIntent(
    input: CreatePaymentIntentInput
  ): Promise<PaymentIntentResult> {
    return {
      provider: "demo_mock",
      paymentReference: `DEMO-PAY-${input.orderNumber}`,
      status: input.method === "upi" ? "demo_paid" : "pending_cod",
    };
  }

  verifyWebhookSignature(payload: string, signature: string): boolean {
    const secret = process.env.CAMPUSBITE_SESSION_SECRET || "demo-webhook-secret";
    const expected = crypto
      .createHmac("sha256", secret)
      .update(payload)
      .digest("hex");
    return expected === signature;
  }
}

export class RazorpayStubProvider implements PaymentProvider {
  name = "razorpay" as const;

  async createIntent(
    input: CreatePaymentIntentInput
  ): Promise<PaymentIntentResult> {
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      throw new Error(
        "Razorpay keys are not configured. Keep online_payments feature flag OFF or use demo mock."
      );
    }
    return {
      provider: "razorpay",
      paymentReference: `rzp_pending_${input.orderNumber}`,
      status: "awaiting_capture",
    };
  }

  verifyWebhookSignature(payload: string, signature: string): boolean {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) return false;
    const expected = crypto
      .createHmac("sha256", secret)
      .update(payload)
      .digest("hex");
    return expected === signature;
  }
}

export function getActivePaymentProvider(): PaymentProvider {
  if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    return new RazorpayStubProvider();
  }
  return new DemoMockPaymentProvider();
}
