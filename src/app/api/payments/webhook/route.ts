import { NextRequest, NextResponse } from "next/server";
import { getActivePaymentProvider } from "@/lib/payments/provider";
import { withStoreLock } from "@/lib/store";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-webhook-signature") || "";
  const provider = getActivePaymentProvider();

  if (!provider.verifyWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  try {
    const event = JSON.parse(rawBody) as {
      event_id?: string;
      order_number?: string;
      status?: "captured" | "refunded";
    };
    if (!event.event_id || !event.order_number) {
      return NextResponse.json({ error: "Missing event_id or order_number" }, { status: 400 });
    }

    const outcome = await withStoreLock(async (state) => {
      if (state.processed_webhooks.includes(event.event_id!)) {
        return { duplicate: true };
      }
      state.processed_webhooks.push(event.event_id!);
      const order = state.orders.find((o) => o.order_number === event.order_number);
      if (order && event.status === "refunded") {
        order.payment_status = "refunded";
      } else if (order && event.status === "captured") {
        order.payment_status = "demo_paid";
      }
      return { duplicate: false, orderNumber: event.order_number };
    });

    return NextResponse.json({ ok: true, ...outcome });
  } catch {
    return NextResponse.json({ error: "Malformed webhook JSON" }, { status: 400 });
  }
}
