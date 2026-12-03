"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Clock,
  Utensils,
  Bike,
  Armchair,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  MapPin,
  Sparkles,
  Search,
  AlertTriangle,
  Star,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  Badge,
  Button,
  Card,
  FoodImage,
  VegIndicator,
} from "@/components/ui/primitives";
import { TABLE_TIME_SLOTS } from "@/lib/constants";
import { formatINR, haversineMeters, todayISODate } from "@/lib/utils";
import {
  CampusPlace,
  Canteen,
  CanteenTable,
  FoodCategory,
  FoodItem,
  OrderingMode,
  PaymentMethod,
  PickupSlot,
  PlatformSettings,
  Review,
  TableReservation,
} from "@/types/database";

export function CanteenClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const {
    user,
    cart,
    addToCart,
    updateCartQty,
    clearCart,
    setAuthModalOpen,
    refreshSession,
    subscribeRealtime,
    toast,
  } = useApp();

  const initialTab = searchParams.get("tab") === "tables" ? "tables" : "menu";
  const initialMode = (searchParams.get("mode") as OrderingMode) || "schedule_collect";
  const initialSlot = searchParams.get("slot") || "";

  const [activeTab, setActiveTab] = useState<"menu" | "tables">(initialTab);
  const [canteen, setCanteen] = useState<Canteen | null>(null);
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [items, setItems] = useState<FoodItem[]>([]);
  const [slots, setSlots] = useState<PickupSlot[]>([]);
  const [tables, setTables] = useState<CanteenTable[]>([]);
  const [reservations, setReservations] = useState<TableReservation[]>([]);
  const [places, setPlaces] = useState<CampusPlace[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);

  const [selectedCat, setSelectedCat] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [vegOnly, setVegOnly] = useState(false);

  // Checkout state
  const [orderingMode, setOrderingMode] = useState<OrderingMode>(initialMode);
  const [selectedSlotId, setSelectedSlotId] = useState<string>(initialSlot);
  const [selectedDeliveryPlaceId, setSelectedDeliveryPlaceId] = useState<string>("");
  const [deliveryNote, setDeliveryNote] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("upi");
  const [redeemPoints, setRedeemPoints] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);

  // Table booking state
  const [tableSlot, setTableSlot] = useState<string>(TABLE_TIME_SLOTS[1]);
  const [partySize, setPartySize] = useState<number>(2);
  const [bookingTableId, setBookingTableId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [canteenRes, mapRes] = await Promise.all([
      fetch("/api/canteen", { cache: "no-store" }),
      fetch("/api/map", { cache: "no-store" }),
    ]);
    if (canteenRes.ok) {
      const data = await canteenRes.json();
      setCanteen(data.canteens?.[0] || null);
      setCategories(data.categories || []);
      setItems(data.food_items || []);
      setSlots(data.pickup_slots || []);
      setTables(data.tables || []);
      setReservations(data.reservations || []);
      setReviews(data.reviews || []);
      setSettings(data.settings || null);

      if (!selectedSlotId && data.pickup_slots?.length) {
        const firstAvailable = data.pickup_slots.find(
          (s: PickupSlot) => s.is_active && s.booked_count < s.max_capacity
        );
        if (firstAvailable) setSelectedSlotId(firstAvailable.id);
      }
    }
    if (mapRes.ok) {
      const mData = await mapRes.json();
      const dropTargets = (mData.places || []).filter(
        (p: CampusPlace) => p.category !== "canteen"
      );
      setPlaces(mData.places || []);
      if (!selectedDeliveryPlaceId && dropTargets.length > 0) {
        setSelectedDeliveryPlaceId(dropTargets[0].id);
      }
    }
  }, [selectedSlotId, selectedDeliveryPlaceId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  useEffect(() => {
    return subscribeRealtime((ev) => {
      if (
        ["food_items", "pickup_slots", "tables", "reservations"].includes(
          ev.channel
        )
      ) {
        loadData();
      }
    });
  }, [subscribeRealtime, loadData]);

  const filteredItems = items.filter((item) => {
    if (selectedCat !== "all" && item.category_id !== selectedCat) return false;
    if (vegOnly && !item.is_veg) return false;
    if (
      search &&
      !item.name.toLowerCase().includes(search.toLowerCase()) &&
      !item.description.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  // Price Breakdown Calculations (Server re-validates everything on checkout)
  const foodSubtotal = cart.reduce(
    (sum, c) => sum + c.foodItem.price * c.quantity,
    0
  );
  const parcelTotal =
    orderingMode === "order_eat"
      ? 0
      : cart.reduce((sum, c) => sum + c.foodItem.parcel_charge * c.quantity, 0);

  let deliveryFee = 0;
  if (orderingMode === "order_deliver" && cart.length > 0 && settings) {
    const canteenPlace = places.find((p) => p.id === canteen?.location_id);
    const dropPlace = places.find((p) => p.id === selectedDeliveryPlaceId);
    const dist =
      canteenPlace && dropPlace
        ? haversineMeters(
            canteenPlace.latitude,
            canteenPlace.longitude,
            dropPlace.latitude,
            dropPlace.longitude
          )
        : 300;
    deliveryFee =
      dist > 450 ? settings.base_delivery_fee + 5 : settings.base_delivery_fee;
  }

  const convenienceFee = cart.length > 0 ? settings?.convenience_fee ?? 2 : 0;
  const maxDiscount = Math.floor(foodSubtotal * 0.2);
  const pointsAvailableDiscount = user
    ? Math.min(Math.floor(user.reward_points / 10), maxDiscount)
    : 0;
  const discountAmount = redeemPoints ? pointsAvailableDiscount : 0;
  const grandTotal = Math.max(
    0,
    foodSubtotal + parcelTotal + deliveryFee + convenienceFee - discountAmount
  );

  const handleCheckout = async () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (!canteen || cart.length === 0) return;

    setPlacingOrder(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          canteen_id: canteen.id,
          ordering_mode: orderingMode,
          items: cart.map((c) => ({
            food_item_id: c.foodItem.id,
            quantity: c.quantity,
          })),
          pickup_slot_id:
            orderingMode === "schedule_collect" ? selectedSlotId : null,
          delivery_place_id:
            orderingMode === "order_deliver" ? selectedDeliveryPlaceId : null,
          delivery_address_note: deliveryNote || null,
          payment_method: paymentMethod,
          redeem_points: redeemPoints ? discountAmount * 10 : 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not place order");
        loadData();
        return;
      }

      clearCart();
      await refreshSession();
      toast.success(
        `Order ${data.order.order_number} confirmed! Redirecting to Orders & QR Pass...`
      );
      router.push("/orders");
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleReserveTable = async (tableId: string) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    setBookingTableId(tableId);
    try {
      const res = await fetch("/api/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          table_id: tableId,
          slot_label: tableSlot,
          slot_date: todayISODate(),
          party_size: partySize,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Table reservation failed");
        return;
      }
      toast.success(
        `Table reserved! Booking Code: ${data.reservation.booking_code}`
      );
      loadData();
    } finally {
      setBookingTableId(null);
    }
  };

  const handleCancelReservation = async (reservationId: string) => {
    const res = await fetch("/api/tables", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "cancel_reservation",
        reservation_id: reservationId,
      }),
    });
    if (res.ok) {
      toast.info("Table reservation cancelled");
      loadData();
    }
  };

  const today = todayISODate();
  const dropLocations = places.filter((p) => p.category !== "canteen");

  return (
    <div className="space-y-6">
      {/* Canteen Banner */}
      <Card className="overflow-hidden border-orange-200 bg-gradient-to-r from-white via-orange-50/40 to-amber-50/50 p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={canteen?.is_open ? "green" : "red"}>
                {canteen?.is_open ? "Open Now" : "Closed"}
              </Badge>
              <Badge variant="orange">Real-Time Stock Sync</Badge>
              <Badge variant="default">Sample Demo Menu &amp; Prices</Badge>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-slate-900">
              {canteen?.name || "Amritha Canteen"}
            </h1>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm">
              {canteen?.description}
            </p>
            <div className="mt-2 flex flex-wrap gap-4 text-xs font-medium text-slate-600">
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-[#FF6B00]" />
                {canteen?.operating_hours}
              </span>
              <span className="flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5 text-[#FF6B00]" />
                Express Pickup: {canteen?.express_pickup_point}
              </span>
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              variant={activeTab === "menu" ? "primary" : "outline"}
              onClick={() => setActiveTab("menu")}
            >
              <Utensils className="h-4 w-4" />
              Menu &amp; QuickBite
            </Button>
            <Button
              variant={activeTab === "tables" ? "primary" : "outline"}
              onClick={() => setActiveTab("tables")}
            >
              <Armchair className="h-4 w-4" />
              Table Booking
            </Button>
          </div>
        </div>
      </Card>

      {activeTab === "menu" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Live Menu & Filters */}
          <div className="space-y-4 lg:col-span-8">
            {/* Search & Veg Filter */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter canteen dishes..."
                  className="w-full text-sm outline-none"
                />
              </div>
              <button
                onClick={() => setVegOnly((v) => !v)}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                  vegOnly
                    ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-white text-slate-600"
                }`}
              >
                <VegIndicator isVeg={true} />
                Veg Only
              </button>
            </div>

            {/* 7 Required Categories */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              <button
                onClick={() => setSelectedCat("all")}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  selectedCat === "all"
                    ? "bg-[#FF6B00] text-white"
                    : "bg-white text-slate-600 border border-slate-200"
                }`}
              >
                All Items
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCat(cat.id)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                    selectedCat === cat.id
                      ? "bg-[#FF6B00] text-white"
                      : "bg-white text-slate-600 border border-slate-200"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Menu Grid */}
            <div className="grid gap-3.5 sm:grid-cols-2">
              {filteredItems.map((item) => {
                const soldOut = !item.is_available || item.stock_qty <= 0;
                const inCart = cart.find((c) => c.foodItem.id === item.id);
                return (
                  <Card
                    key={item.id}
                    className={`flex gap-3 p-3.5 ${
                      soldOut ? "opacity-75 bg-slate-50" : ""
                    }`}
                  >
                    <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                      <FoodImage
                        src={item.image_url}
                        alt={item.name}
                        className="h-full w-full"
                      />
                      {soldOut && (
                        <div className="absolute inset-0 flex items-center justify-center bg-slate-900/65">
                          <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            SOLD OUT
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5 truncate">
                            <VegIndicator isVeg={item.is_veg} />
                            <h3 className="truncate text-sm font-bold text-slate-900">
                              {item.name}
                            </h3>
                          </div>
                          <span className="text-sm font-extrabold text-[#FF6B00]">
                            {formatINR(item.price)}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                          {item.description}
                        </p>
                      </div>

                      <div className="mt-2 flex items-center justify-between">
                        <div className="text-[11px] text-slate-500">
                          {soldOut ? (
                            <span className="font-semibold text-red-600">
                              Unavailable
                            </span>
                          ) : (
                            <span>
                              <strong>{item.stock_qty}</strong> left • +
                              {formatINR(item.parcel_charge)} parcel • ~
                              {item.prep_minutes}m
                            </span>
                          )}
                        </div>
                        {inCart ? (
                          <div className="flex items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-1.5 py-0.5">
                            <button
                              onClick={() =>
                                updateCartQty(item.id, inCart.quantity - 1)
                              }
                              className="p-1 text-[#FF6B00] cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="text-xs font-bold text-slate-900">
                              {inCart.quantity}
                            </span>
                            <button
                              onClick={() =>
                                updateCartQty(item.id, inCart.quantity + 1)
                              }
                              className="p-1 text-[#FF6B00] cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            disabled={soldOut}
                            onClick={() => addToCart(item)}
                          >
                            + Add
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>

            {/* Canteen Reviews */}
            {reviews.length > 0 && (
              <Card className="p-4">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                  Student Canteen Reviews
                </h3>
                <div className="mt-2.5 space-y-2">
                  {reviews.slice(0, 3).map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl bg-slate-50 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between font-semibold text-slate-800">
                        <span>{r.student_name || "Student"}</span>
                        <span className="text-amber-600">★ {r.rating}/5</span>
                      </div>
                      <p className="mt-1 text-slate-600">{r.comment}</p>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>

          {/* Right: 3 Ordering Modes + QuickBite Slot Picker + Transparent Checkout */}
          <div id="cart" className="lg:col-span-4">
            <Card className="sticky top-20 space-y-4 p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">
                  Your Canteen Order
                </h2>
                {cart.length > 0 && (
                  <button
                    onClick={clearCart}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Clear
                  </button>
                )}
              </div>

              {/* THREE ORDERING MODES */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Choose Ordering Mode
                </label>
                <div className="grid gap-2">
                  <button
                    type="button"
                    onClick={() => setOrderingMode("schedule_collect")}
                    className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition cursor-pointer ${
                      orderingMode === "schedule_collect"
                        ? "border-[#FF6B00] bg-orange-50/70"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6B00]" />
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Mode 1: Schedule &amp; Collect (QuickBite)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Reserve a future pickup slot &amp; skip queue with QR
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setOrderingMode("order_eat")}
                    className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition cursor-pointer ${
                      orderingMode === "order_eat"
                        ? "border-[#FF6B00] bg-orange-50/70"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <Utensils className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Mode 2: Order &amp; Eat (Dine-In)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Zero parcel charge • Pair with a table reservation
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setOrderingMode("order_deliver")}
                    className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition cursor-pointer ${
                      orderingMode === "order_deliver"
                        ? "border-[#FF6B00] bg-orange-50/70"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <Bike className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Mode 3: Order &amp; Deliver
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Student partner delivers to hostel or academic block
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Mode-specific selector */}
              {orderingMode === "schedule_collect" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    Select QuickBite Pickup Slot
                  </label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {slots.map((slot) => {
                      const left = slot.max_capacity - slot.booked_count;
                      const full = left <= 0 || !slot.is_active;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          disabled={full}
                          onClick={() => setSelectedSlotId(slot.id)}
                          className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer disabled:opacity-45 ${
                            selectedSlotId === slot.id
                              ? "border-[#FF6B00] bg-orange-50 text-slate-900"
                              : "border-slate-200 text-slate-700"
                          }`}
                        >
                          <span>{slot.label}</span>
                          <Badge variant={full ? "red" : "green"}>
                            {full ? "Full" : `${left} left`}
                          </Badge>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {orderingMode === "order_deliver" && (
                <div className="space-y-2">
                  <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
                    <MapPin className="h-3.5 w-3.5 text-[#FF6B00]" />
                    Campus Delivery Destination
                  </label>
                  <select
                    value={selectedDeliveryPlaceId}
                    onChange={(e) => setSelectedDeliveryPlaceId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-orange-500"
                  >
                    {dropLocations.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} {!p.verified ? "(Demo Location)" : "(Verified)"}
                      </option>
                    ))}
                  </select>
                  <input
                    value={deliveryNote}
                    onChange={(e) => setDeliveryNote(e.target.value)}
                    placeholder="Room / Lab / Gate note (e.g. Room B-204)"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-orange-500"
                  />
                </div>
              )}

              {/* Cart Items */}
              {cart.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
                  Add items from the live canteen menu to begin.
                </div>
              ) : (
                <>
                  <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                    {cart.map((c) => (
                      <div
                        key={c.foodItem.id}
                        className="flex items-center justify-between text-xs"
                      >
                        <div className="min-w-0 flex-1 pr-2">
                          <div className="truncate font-semibold text-slate-800">
                            {c.foodItem.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatINR(c.foodItem.price)} × {c.quantity}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() =>
                              updateCartQty(c.foodItem.id, c.quantity - 1)
                            }
                            className="rounded-lg border border-slate-200 px-1.5 py-0.5 text-slate-600 cursor-pointer"
                          >
                            -
                          </button>
                          <span className="font-bold">{c.quantity}</span>
                          <button
                            onClick={() =>
                              updateCartQty(c.foodItem.id, c.quantity + 1)
                            }
                            className="rounded-lg border border-slate-200 px-1.5 py-0.5 text-slate-600 cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Points Redeem */}
                  {user && pointsAvailableDiscount > 0 && (
                    <label className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs cursor-pointer">
                      <span className="font-semibold text-emerald-900">
                        Redeem {discountAmount > 0 ? discountAmount * 10 : pointsAvailableDiscount * 10} pts (-
                        {formatINR(pointsAvailableDiscount)})
                      </span>
                      <input
                        type="checkbox"
                        checked={redeemPoints}
                        onChange={(e) => setRedeemPoints(e.target.checked)}
                        className="accent-emerald-600"
                      />
                    </label>
                  )}

                  {/* Payment Mode */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">
                      Payment Mode (Demo Prototype)
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) =>
                        setPaymentMethod(e.target.value as PaymentMethod)
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
                    >
                      <option value="upi">UPI (Demo Instant Mock)</option>
                      <option value="cash_on_pickup">Cash on Pickup</option>
                      {orderingMode === "order_deliver" && (
                        <option value="cash_on_delivery">
                          Cash on Delivery
                        </option>
                      )}
                    </select>
                  </div>

                  {/* Transparent Price Breakdown */}
                  <div className="space-y-1.5 rounded-2xl bg-slate-50 p-3 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Food price</span>
                      <span>{formatINR(foodSubtotal)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Parcel charge</span>
                      <span>{formatINR(parcelTotal)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Delivery fee</span>
                      <span>{formatINR(deliveryFee)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Convenience fee</span>
                      <span>{formatINR(convenienceFee)}</span>
                    </div>
                    {discountAmount > 0 && (
                      <div className="flex justify-between font-semibold text-emerald-600">
                        <span>Reward discount</span>
                        <span>-{formatINR(discountAmount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-extrabold text-slate-900">
                      <span>Final total</span>
                      <span className="text-[#FF6B00]">
                        {formatINR(grandTotal)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-1.5 rounded-xl bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      Prototype notice: UPI uses clearly labelled mock checkout.
                      No real money is charged.
                    </span>
                  </div>

                  <Button
                    size="lg"
                    className="w-full"
                    disabled={placingOrder}
                    onClick={handleCheckout}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {placingOrder
                      ? "Confirming..."
                      : `Confirm Order • ${formatINR(grandTotal)}`}
                  </Button>
                </>
              )}
            </Card>
          </div>
        </div>
      ) : (
        /* CANTEEN TABLE BOOKING TAB */
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <Card className="p-5">
              <h2 className="text-lg font-bold text-slate-900">
                Reserve a Canteen Table (Today: {today})
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                66.7% of surveyed students reported insufficient seating. Reserve
                a table for your slot — double-booking is blocked atomically.
              </p>

              <div className="mt-4 flex flex-wrap gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Time Slot
                  </label>
                  <select
                    value={tableSlot}
                    onChange={(e) => setTableSlot(e.target.value)}
                    className="mt-1 block rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
                  >
                    {TABLE_TIME_SLOTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Party Size
                  </label>
                  <select
                    value={partySize}
                    onChange={(e) => setPartySize(Number(e.target.value))}
                    className="mt-1 block rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? "Student" : "Students"}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                {tables.map((t) => {
                  const isReservedForSlot = reservations.some(
                    (r) =>
                      r.table_id === t.id &&
                      r.slot_label === tableSlot &&
                      r.status === "confirmed"
                  );
                  const tooSmall = partySize > t.capacity;
                  const unavailable =
                    t.status === "maintenance" || isReservedForSlot || tooSmall;

                  return (
                    <Card
                      key={t.id}
                      className={`p-4 ${
                        isReservedForSlot ? "bg-slate-50 border-slate-200" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-base font-extrabold text-slate-900">
                          {t.table_code}
                        </span>
                        <Badge
                          variant={
                            isReservedForSlot
                              ? "red"
                              : t.status === "occupied"
                              ? "amber"
                              : "green"
                          }
                        >
                          {isReservedForSlot ? "Booked" : t.status}
                        </Badge>
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        {t.zone} • Seats {t.capacity}
                      </div>
                      <Button
                        size="sm"
                        className="mt-3 w-full"
                        disabled={unavailable || bookingTableId === t.id}
                        onClick={() => handleReserveTable(t.id)}
                      >
                        {isReservedForSlot
                          ? "Slot Taken"
                          : tooSmall
                          ? `Max ${t.capacity} seats`
                          : bookingTableId === t.id
                          ? "Booking..."
                          : "Reserve Table"}
                      </Button>
                    </Card>
                  );
                })}
              </div>
            </Card>
          </div>

          <div className="lg:col-span-4">
            <Card className="p-5">
              <h3 className="text-base font-bold text-slate-900">
                Active Reservations ({today})
              </h3>
              <div className="mt-3 space-y-2.5">
                {reservations.filter((r) => r.status === "confirmed").length ===
                0 ? (
                  <p className="text-xs text-slate-400">
                    No active reservations yet for today.
                  </p>
                ) : (
                  reservations
                    .filter((r) => r.status === "confirmed")
                    .map((res) => (
                      <div
                        key={res.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between font-bold text-slate-900">
                          <span>
                            {res.table_code} ({res.booking_code})
                          </span>
                          <Badge variant="green">Confirmed</Badge>
                        </div>
                        <div className="mt-1 text-slate-600">
                          {res.slot_label} • {res.party_size} guests •{" "}
                          {res.student_name}
                        </div>
                        {user &&
                          (res.student_id === user.id ||
                            user.role === "canteen_admin" ||
                            user.role === "super_admin") && (
                            <button
                              onClick={() => handleCancelReservation(res.id)}
                              className="mt-2 font-semibold text-red-600 hover:underline cursor-pointer"
                            >
                              Cancel Reservation
                            </button>
                          )}
                      </div>
                    ))
                )}
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
