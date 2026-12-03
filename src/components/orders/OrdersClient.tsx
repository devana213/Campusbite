"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Clock,
  MapPin,
  Bike,
  CheckCircle2,
  XCircle,
  Star,
  Navigation,
  Receipt,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { QRCodeDisplay } from "@/components/ui/QRCodeDisplay";
import { ORDER_STATUS_LABELS } from "@/lib/constants";
import { formatINR } from "@/lib/utils";
import { DeliveryRequest, Order, SellerOrder } from "@/types/database";

interface LiveTrackingState {
  trackingActive: boolean;
  partnerName?: string;
  location?: { latitude: number; longitude: number; updated_at: string } | null;
  pickupPlace?: { name: string } | null;
  dropPlace?: { name: string } | null;
}

export function OrdersClient() {
  const { user, setAuthModalOpen, subscribeRealtime, toast } = useApp();
  const [orders, setOrders] = useState<Order[]>([]);
  const [sellerOrders, setSellerOrders] = useState<SellerOrder[]>([]);
  const [deliveryReqs, setDeliveryReqs] = useState<
    Record<string, DeliveryRequest>
  >({});
  const [trackingByOrder, setTrackingByOrder] = useState<
    Record<string, LiveTrackingState>
  >({});
  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const loadOrders = useCallback(async () => {
    if (!user) return;
    const res = await fetch("/api/orders", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders || []);
      setSellerOrders(data.seller_orders || []);
      setDeliveryReqs(data.delivery_requests || {});
    }
  }, [user]);

  useEffect(() => {
    void Promise.resolve().then(() => loadOrders());
  }, [loadOrders]);

  useEffect(() => {
    return subscribeRealtime((ev) => {
      if (
        [
          "orders",
          "seller_orders",
          "delivery_requests",
          "delivery_locations",
        ].includes(ev.channel)
      ) {
        loadOrders();
      }
    });
  }, [subscribeRealtime, loadOrders]);

  const fetchTracking = async (orderId: string) => {
    const res = await fetch(`/api/delivery?orderId=${orderId}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setTrackingByOrder((prev) => ({ ...prev, [orderId]: data }));
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    const res = await fetch("/api/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order_id: orderId, action: "cancel" }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Could not cancel order");
      return;
    }
    toast.info("Order cancelled and stock/slot restored.");
    loadOrders();
  };

  const handleConfirmSeal = async (orderId: string) => {
    const res = await fetch("/api/delivery", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "confirm_seal", order_id: orderId }),
    });
    if (res.ok) {
      toast.success("Seal verified intact!");
      loadOrders();
    }
  };

  const handleReportTampering = async (orderId: string) => {
    const reason = window.prompt(
      "Describe the packaging or seal issue (partner will be suspended pending admin review):"
    );
    if (!reason || reason.trim().length < 5) return;
    const res = await fetch("/api/delivery", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "report_tampering",
        order_id: orderId,
        reason,
      }),
    });
    if (res.ok) {
      toast.info("Tampering incident filed. Delivery partner suspended pending review.");
      loadOrders();
    }
  };

  const handleSubmitReview = async (order: Order) => {
    const res = await fetch("/api/student/extras", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "submit_review",
        target_type: "canteen",
        target_id: order.canteen_id,
        order_id: order.id,
        rating,
        comment: comment || "Great campus service!",
      }),
    });
    if (res.ok) {
      toast.success("Review submitted! Thank you.");
      setReviewOrderId(null);
      setComment("");
    }
  };

  if (!user) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Receipt className="mx-auto h-10 w-10 text-[#FF6B00]" />
        <h1 className="mt-3 text-xl font-bold text-slate-900">
          Your Orders &amp; QuickBite Passes
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Sign in to track live canteen preparation, view QuickBite QR codes,
          and monitor student delivery riders.
        </p>
        <Button className="mt-5" onClick={() => setAuthModalOpen(true)}>
          Sign In / Switch Demo Account
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Orders &amp; Live Tracking
          </h1>
          <p className="text-xs text-slate-500">
            Real-time status updates, QuickBite QR tickets &amp; delivery rider
            tracking.
          </p>
        </div>
        <Link href="/canteen">
          <Button>New Canteen Order</Button>
        </Link>
      </div>

      {orders.length === 0 && sellerOrders.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          You have not placed any orders yet. Explore the{" "}
          <Link href="/canteen" className="font-bold text-[#FF6B00] underline">
            Amritha Canteen menu
          </Link>{" "}
          or{" "}
          <Link href="/explore" className="font-bold text-[#FF6B00] underline">
            Hostel &amp; Night Marketplace
          </Link>
          !
        </Card>
      ) : (
        <div className="space-y-4">
          {orders.map((ord) => {
            const st = ORDER_STATUS_LABELS[ord.status] || {
              label: ord.status,
              color: "bg-slate-100 text-slate-800",
            };
            const dr = deliveryReqs[ord.id];
            const tracking = trackingByOrder[ord.id];
            const canCancel = ["pending", "accepted"].includes(ord.status);

            return (
              <Card key={ord.id} className="p-5">
                <div className="flex flex-col gap-5 lg:flex-row lg:justify-between">
                  <div className="flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-extrabold text-slate-900">
                        {ord.order_number}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${st.color}`}
                      >
                        {st.label}
                      </span>
                      <Badge variant="orange">
                        {ord.ordering_mode === "schedule_collect"
                          ? "QuickBite Slot"
                          : ord.ordering_mode === "order_eat"
                          ? "Dine-In"
                          : "Campus Delivery"}
                      </Badge>
                    </div>

                    <div className="text-xs text-slate-500">
                      {ord.canteen_name} • Payment:{" "}
                      <strong className="uppercase">{ord.payment_method}</strong>{" "}
                      ({ord.payment_status.replace("_", " ")})
                    </div>

                    {ord.pickup_slot_label && (
                      <div className="inline-flex items-center gap-1.5 rounded-xl bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-800">
                        <Clock className="h-3.5 w-3.5" />
                        Express Pickup Slot: {ord.pickup_slot_label}
                      </div>
                    )}

                    {ord.delivery_place_name && (
                      <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                        <MapPin className="h-3.5 w-3.5" />
                        Drop: {ord.delivery_place_name}
                        {ord.delivery_address_note
                          ? ` (${ord.delivery_address_note})`
                          : ""}
                      </div>
                    )}

                    {/* Line items */}
                    <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-1">
                      {ord.items.map((item) => (
                        <div key={item.id} className="flex justify-between">
                          <span className="font-medium text-slate-800">
                            {item.quantity} × {item.item_name}
                          </span>
                          <span className="font-semibold text-slate-900">
                            {formatINR(item.line_total)}
                          </span>
                        </div>
                      ))}
                      <div className="flex justify-between border-t border-slate-200 pt-1.5 text-slate-500">
                        <span>
                          Delivery {formatINR(ord.delivery_fee)} + Convenience{" "}
                          {formatINR(ord.convenience_fee)}
                        </span>
                        <span className="text-sm font-extrabold text-[#FF6B00]">
                          Total {formatINR(ord.total_amount)}
                        </span>
                      </div>
                    </div>

                    {/* Live Delivery Tracking */}
                    {ord.ordering_mode === "order_deliver" && dr && (
                      <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-bold text-blue-900">
                            <Bike className="h-4 w-4 text-blue-600" />
                            Delivery Status: {dr.status.replace("_", " ")}
                            {dr.partner_name
                              ? ` • Partner: ${dr.partner_name}`
                              : " • Waiting for partner"}
                          </div>
                          {dr.seal_number && (
                            <div className="mt-1 flex flex-wrap gap-2 text-[11px] font-semibold text-slate-700">
                              <span>Seal: {dr.seal_number}</span>
                              {dr.handover_otp && (
                                <span>Handover OTP: {dr.handover_otp}</span>
                              )}
                              {!dr.seal_intact_confirmed && dr.status === "completed" && (
                                <button
                                  onClick={() => handleConfirmSeal(ord.id)}
                                  className="text-emerald-700 underline cursor-pointer"
                                >
                                  Confirm Seal Intact
                                </button>
                              )}
                              <button
                                onClick={() => handleReportTampering(ord.id)}
                                className="text-red-600 underline cursor-pointer"
                              >
                                Report Tampering
                              </button>
                            </div>
                          )}
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => fetchTracking(ord.id)}
                            >
                              <Navigation className="h-3.5 w-3.5" />
                              Refresh Live GPS
                            </Button>
                            <Link href={`/map?orderId=${ord.id}`}>
                              <Button size="sm">Track on Map</Button>
                            </Link>
                          </div>
                        </div>

                        {tracking && (
                          <div className="mt-2 rounded-xl bg-white p-2.5 text-[11px] text-slate-700">
                            {tracking.trackingActive && tracking.location ? (
                              <span>
                                Live Partner Coordinates:{" "}
                                <code className="font-mono font-semibold">
                                  {tracking.location.latitude.toFixed(5)},{" "}
                                  {tracking.location.longitude.toFixed(5)}
                                </code>{" "}
                                (Updated{" "}
                                {new Date(
                                  tracking.location.updated_at
                                ).toLocaleTimeString()}
                                )
                              </span>
                            ) : (
                              <span>
                                Live location sharing starts when a partner picks
                                up your order and automatically stops upon
                                completion.
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="flex flex-wrap gap-2">
                      {canCancel && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleCancelOrder(ord.id)}
                        >
                          <XCircle className="h-3.5 w-3.5 text-red-600" />
                          Cancel Order
                        </Button>
                      )}
                      {ord.status === "delivered" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            setReviewOrderId(
                              reviewOrderId === ord.id ? null : ord.id
                            )
                          }
                        >
                          <Star className="h-3.5 w-3.5" />
                          Rate Food
                        </Button>
                      )}
                    </div>

                    {reviewOrderId === ord.id && (
                      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-orange-200 bg-orange-50/50 p-3">
                        <select
                          value={rating}
                          onChange={(e) => setRating(Number(e.target.value))}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} Stars
                            </option>
                          ))}
                        </select>
                        <input
                          value={comment}
                          onChange={(e) => setComment(e.target.value)}
                          placeholder="Share feedback on taste or pickup speed..."
                          className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                        />
                        <Button size="sm" onClick={() => handleSubmitReview(ord)}>
                          Submit
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* QR Ticket */}
                  {ord.status !== "cancelled" && (
                    <div className="flex flex-col items-center justify-center">
                      <QRCodeDisplay
                        value={ord.qr_token}
                        label={
                          ord.qr_verified_at
                            ? "Pickup Verified ✓"
                            : "Show at Express Counter"
                        }
                      />
                      {ord.qr_verified_at && (
                        <span className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Collected
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}

          {/* Seller / Hostel / Night / Festival Orders */}
          {sellerOrders.length > 0 && (
            <div className="pt-4 space-y-3">
              <h2 className="text-lg font-bold text-slate-900">
                Hostel, Night &amp; Festival Shop Orders
              </h2>
              {sellerOrders.map((so) => {
                const revealedSpot = (
                  so as SellerOrder & { revealed_pickup_spot?: string | null }
                ).revealed_pickup_spot;
                return (
                <Card key={so.id} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-slate-900">
                          {so.order_number}
                        </span>
                        <Badge variant="orange">{so.seller_name}</Badge>
                        <Badge variant="blue">{so.status}</Badge>
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        {so.items
                          .map((i) => `${i.quantity}× ${i.product_name}`)
                          .join(", ")}{" "}
                        • Total {formatINR(so.total_amount)}
                      </div>
                      {revealedSpot ? (
                        <div className="mt-1 text-xs font-semibold text-emerald-700">
                          Exact Pickup Spot: {revealedSpot}
                        </div>
                      ) : (
                        <div className="mt-1 text-[11px] text-slate-400">
                          Exact pickup spot unlocks once seller accepts your order.
                        </div>
                      )}
                    </div>
                    <QRCodeDisplay value={so.qr_token} size={84} />
                  </div>
                </Card>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
