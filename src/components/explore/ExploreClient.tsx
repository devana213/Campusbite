"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Store,
  Moon,
  PartyPopper,
  Star,
  MapPin,
  Clock,
  ShieldCheck,
  ShoppingBag,
  Plus,
  Minus,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  Badge,
  Button,
  Card,
  FoodImage,
  VegIndicator,
} from "@/components/ui/primitives";
import { formatINR } from "@/lib/utils";
import {
  CampusPlace,
  Festival,
  PaymentMethod,
  Seller,
  SellerProduct,
} from "@/types/database";

export function ExploreClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, setAuthModalOpen, subscribeRealtime, toast } = useApp();

  const initialType =
    (searchParams.get("type") as "all" | "hostel" | "night" | "festival") ||
    "all";

  const [filterType, setFilterType] = useState<
    "all" | "hostel" | "night" | "festival"
  >(initialType);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [festivals, setFestivals] = useState<Festival[]>([]);
  const [places, setPlaces] = useState<CampusPlace[]>([]);
  const [selectedSellerId, setSelectedSellerId] = useState<string>(
    searchParams.get("seller") || ""
  );

  // Seller cart (single seller at a time)
  const [sellerCart, setSellerCart] = useState<
    Record<string, { product: SellerProduct; quantity: number }>
  >({});
  const [fulfillmentMode, setFulfillmentMode] = useState<"pickup" | "delivery">(
    "pickup"
  );
  const [deliveryPlaceId, setDeliveryPlaceId] = useState<string>("");
  const [deliveryNote, setDeliveryNote] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("upi");
  const [placing, setPlacing] = useState(false);

  const loadMarketplace = useCallback(async () => {
    const res = await fetch("/api/sellers", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setSellers(data.sellers || []);
      setProducts(data.products || []);
      setFestivals(data.festivals || []);
      setPlaces(data.places || []);
      if (!selectedSellerId && (data.sellers || []).length > 0) {
        setSelectedSellerId(data.sellers[0].id);
      }
      if (!deliveryPlaceId && (data.places || []).length > 0) {
        setDeliveryPlaceId(data.places[0].id);
      }
    }
  }, [selectedSellerId, deliveryPlaceId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadMarketplace());
  }, [loadMarketplace]);

  useEffect(() => {
    return subscribeRealtime((ev) => {
      if (["sellers", "seller_orders"].includes(ev.channel)) {
        loadMarketplace();
      }
    });
  }, [subscribeRealtime, loadMarketplace]);

  const filteredSellers =
    filterType === "all"
      ? sellers
      : sellers.filter((s) => s.seller_type === filterType);

  const activeSeller =
    filteredSellers.find((s) => s.id === selectedSellerId) ||
    filteredSellers[0] ||
    null;

  const sellerProducts = activeSeller
    ? products.filter((p) => p.seller_id === activeSeller.id)
    : [];

  const addSellerItem = (product: SellerProduct) => {
    if (!product.is_available || product.stock_qty <= 0) {
      toast.error(`${product.name} is sold out`);
      return;
    }
    setSellerCart((prev) => {
      // Clear items from a different seller
      const currentValues = Object.values(prev);
      const base =
        currentValues.length > 0 &&
        currentValues[0].product.seller_id !== product.seller_id
          ? {}
          : prev;
      const existing = base[product.id];
      const nextQty = existing ? existing.quantity + 1 : 1;
      if (nextQty > product.stock_qty) {
        toast.error(`Only ${product.stock_qty} left`);
        return base;
      }
      return { ...base, [product.id]: { product, quantity: nextQty } };
    });
    toast.success(`Added ${product.name}`);
  };

  const updateSellerQty = (productId: string, qty: number) => {
    setSellerCart((prev) => {
      if (qty <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      const existing = prev[productId];
      if (!existing) return prev;
      return {
        ...prev,
        [productId]: {
          ...existing,
          quantity: Math.min(qty, existing.product.stock_qty),
        },
      };
    });
  };

  const cartEntries = Object.values(sellerCart);
  const foodSubtotal = cartEntries.reduce(
    (sum, e) => sum + e.product.price * e.quantity,
    0
  );
  const parcelTotal = cartEntries.reduce(
    (sum, e) => sum + e.product.parcel_charge * e.quantity,
    0
  );
  const deliveryFee =
    fulfillmentMode === "delivery" && cartEntries.length > 0 ? 10 : 0;
  const grandTotal = foodSubtotal + parcelTotal + deliveryFee;

  const handleCheckoutSeller = async () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (!activeSeller || cartEntries.length === 0) return;

    setPlacing(true);
    try {
      const res = await fetch("/api/sellers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "place_seller_order",
          seller_id: activeSeller.id,
          fulfillment_mode: fulfillmentMode,
          delivery_place_id:
            fulfillmentMode === "delivery" ? deliveryPlaceId : null,
          delivery_address_note: deliveryNote || null,
          payment_method: paymentMethod,
          items: cartEntries.map((c) => ({
            product_id: c.product.id,
            quantity: c.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Order failed");
        return;
      }
      setSellerCart({});
      toast.success(`Seller order ${data.order.order_number} placed!`);
      router.push("/orders");
    } finally {
      setPlacing(false);
    }
  };

  const activeFest = festivals.find((f) => f.is_active);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Campus Local Marketplaces
          </h1>
          <p className="text-xs text-slate-500">
            Student-operated Hostel Snacks, Night Food Vendors &amp; Festival
            Stalls (Only open &amp; verified sellers shown).
          </p>
        </div>
        <Button variant="secondary" onClick={() => router.push("/seller")}>
          <Store className="h-4 w-4" />
          Open / Manage Your Shop
        </Button>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setFilterType("all")}
          className={`rounded-full px-4 py-2 text-xs font-bold cursor-pointer ${
            filterType === "all"
              ? "bg-[#FF6B00] text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          All Open Sellers
        </button>
        <button
          onClick={() => setFilterType("hostel")}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold cursor-pointer ${
            filterType === "hostel"
              ? "bg-[#FF6B00] text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          <Store className="h-3.5 w-3.5" /> Hostel Sellers
        </button>
        <button
          onClick={() => setFilterType("night")}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold cursor-pointer ${
            filterType === "night"
              ? "bg-slate-900 text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          <Moon className="h-3.5 w-3.5" /> Night Food
        </button>
        <button
          onClick={() => setFilterType("festival")}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold cursor-pointer ${
            filterType === "festival"
              ? "bg-violet-600 text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          <PartyPopper className="h-3.5 w-3.5" /> Festival Stalls
          {activeFest && <span className="h-2 w-2 rounded-full bg-emerald-400" />}
        </button>
      </div>

      {filteredSellers.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          No verified sellers are currently open in this category.
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Seller List */}
          <div className="space-y-3 lg:col-span-4">
            {filteredSellers.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  setSelectedSellerId(s.id);
                  setSellerCart({});
                }}
                className={`w-full rounded-2xl border p-4 text-left transition cursor-pointer ${
                  activeSeller?.id === s.id
                    ? "border-[#FF6B00] bg-orange-50/50 shadow-xs"
                    : "border-slate-200 bg-white hover:border-orange-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-slate-900">
                    {s.shop_name}
                  </span>
                  <Badge
                    variant={
                      s.seller_type === "night"
                        ? "slate"
                        : s.seller_type === "festival"
                        ? "blue"
                        : "orange"
                    }
                  >
                    {s.seller_type}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                  {s.description}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-500">
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-[#FF6B00]" />
                    {s.campus_place_name}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {s.operating_hours}
                  </span>
                  <span className="flex items-center gap-1 text-amber-600 font-bold">
                    <Star className="h-3 w-3 fill-amber-500" /> {s.rating_avg}
                  </span>
                </div>
              </button>
            ))}
          </div>

          {/* Active Seller Menu & Checkout */}
          <div className="space-y-5 lg:col-span-8">
            {activeSeller && (
              <Card className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-extrabold text-slate-900">
                        {activeSeller.shop_name}
                      </h2>
                      {activeSeller.is_verified && (
                        <Badge variant="green">
                          <ShieldCheck className="h-3 w-3" /> Verified &amp;
                          Safety Pledge
                        </Badge>
                      )}
                      {activeSeller.is_demo && (
                        <Badge variant="default">Demo Seller</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {activeSeller.description}
                    </p>
                  </div>
                </div>

                {/* Products */}
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {sellerProducts.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      This seller has not listed products yet.
                    </p>
                  ) : (
                    sellerProducts.map((prod) => {
                      const soldOut = !prod.is_available || prod.stock_qty <= 0;
                      const inCart = sellerCart[prod.id];
                      return (
                        <div
                          key={prod.id}
                          className="flex gap-3 rounded-2xl border border-slate-200 p-3"
                        >
                          <FoodImage
                            src={prod.image_url}
                            alt={prod.name}
                            className="h-20 w-20 shrink-0 rounded-xl"
                          />
                          <div className="flex flex-1 flex-col justify-between">
                            <div>
                              <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-1">
                                  <VegIndicator isVeg={prod.is_veg} />
                                  <span className="text-sm font-bold text-slate-900">
                                    {prod.name}
                                  </span>
                                </div>
                                <span className="text-sm font-extrabold text-[#FF6B00]">
                                  {formatINR(prod.price)}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">
                                {prod.description}
                              </p>
                            </div>
                            <div className="mt-2 flex items-center justify-between">
                              <span className="text-[11px] text-slate-500">
                                {soldOut ? "Sold Out" : `${prod.stock_qty} left`}
                              </span>
                              {inCart ? (
                                <div className="flex items-center gap-1.5 rounded-xl bg-orange-50 px-2 py-0.5">
                                  <button
                                    onClick={() =>
                                      updateSellerQty(
                                        prod.id,
                                        inCart.quantity - 1
                                      )
                                    }
                                    className="text-[#FF6B00] cursor-pointer"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="text-xs font-bold">
                                    {inCart.quantity}
                                  </span>
                                  <button
                                    onClick={() =>
                                      updateSellerQty(
                                        prod.id,
                                        inCart.quantity + 1
                                      )
                                    }
                                    className="text-[#FF6B00] cursor-pointer"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <Button
                                  size="sm"
                                  disabled={soldOut}
                                  onClick={() => addSellerItem(prod)}
                                >
                                  + Add
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Seller Checkout */}
                {cartEntries.length > 0 && (
                  <div className="mt-5 rounded-2xl border border-orange-200 bg-orange-50/50 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <ShoppingBag className="h-4 w-4 text-[#FF6B00]" />
                      Checkout from {activeSeller.shop_name}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="text-xs font-semibold text-slate-700">
                          Fulfillment
                        </label>
                        <select
                          value={
                            activeSeller.seller_type === "hostel"
                              ? "pickup"
                              : fulfillmentMode
                          }
                          disabled={activeSeller.seller_type === "hostel"}
                          onChange={(e) =>
                            setFulfillmentMode(
                              e.target.value as "pickup" | "delivery"
                            )
                          }
                          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs disabled:bg-slate-100"
                        >
                          <option value="pickup">
                            Pickup at {activeSeller.campus_place_name}
                            {activeSeller.seller_type === "hostel"
                              ? " (Hostel Pickup-Only — exact spot shared on acceptance)"
                              : ""}
                          </option>
                          {activeSeller.seller_type !== "hostel" && (
                            <option value="delivery">
                              Campus Delivery (+₹10)
                            </option>
                          )}
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-slate-700">
                          Payment (Demo)
                        </label>
                        <select
                          value={paymentMethod}
                          onChange={(e) =>
                            setPaymentMethod(e.target.value as PaymentMethod)
                          }
                          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                        >
                          <option value="upi">UPI (Demo Mock)</option>
                          <option value="cash_on_pickup">Cash on Pickup</option>
                          {fulfillmentMode === "delivery" && (
                            <option value="cash_on_delivery">
                              Cash on Delivery
                            </option>
                          )}
                        </select>
                      </div>
                    </div>

                    {fulfillmentMode === "delivery" && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <select
                          value={deliveryPlaceId}
                          onChange={(e) => setDeliveryPlaceId(e.target.value)}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                        >
                          {places.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <input
                          value={deliveryNote}
                          onChange={(e) => setDeliveryNote(e.target.value)}
                          placeholder="Hostel / Room note"
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-orange-200 pt-3">
                      <div className="text-xs text-slate-700">
                        Food {formatINR(foodSubtotal)} + Parcel{" "}
                        {formatINR(parcelTotal)} + Delivery{" "}
                        {formatINR(deliveryFee)} ={" "}
                        <strong className="text-base text-[#FF6B00]">
                          {formatINR(grandTotal)}
                        </strong>
                      </div>
                      <Button
                        disabled={placing}
                        onClick={handleCheckoutSeller}
                      >
                        {placing ? "Placing Order..." : "Confirm Shop Order"}
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
