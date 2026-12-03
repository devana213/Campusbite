"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Store,
  QrCode,
  Plus,
  TrendingUp,
  Clock,
  Armchair,
  Power,
  CheckCircle2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { formatINR } from "@/lib/utils";
import {
  CampusPlace,
  Canteen,
  CanteenTable,
  FoodCategory,
  FoodItem,
  Order,
  PickupSlot,
  Seller,
  SellerOrder,
  SellerProduct,
} from "@/types/database";

export function SellerClient() {
  const {
    user,
    demoSwitch,
    setAuthModalOpen,
    refreshSession,
    subscribeRealtime,
    toast,
  } = useApp();

  // Canteen Admin state
  const [canteen, setCanteen] = useState<Canteen | null>(null);
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [foodItems, setFoodItems] = useState<FoodItem[]>([]);
  const [slots, setSlots] = useState<PickupSlot[]>([]);
  const [tables, setTables] = useState<CanteenTable[]>([]);
  const [canteenOrders, setCanteenOrders] = useState<Order[]>([]);
  const [qrInput, setQrInput] = useState("");
  const [newItemName, setNewItemName] = useState("");
  const [newItemPrice, setNewItemPrice] = useState("40");
  const [newItemStock, setNewItemStock] = useState("20");
  const [newItemCat, setNewItemCat] = useState("");
  const [newSlotLabel, setNewSlotLabel] = useState("05:00 PM – 05:15 PM");
  const [newSlotCap, setNewSlotCap] = useState("25");

  // Individual Seller state
  const [mySeller, setMySeller] = useState<Seller | null>(null);
  const [sellerProducts, setSellerProducts] = useState<SellerProduct[]>([]);
  const [sellerOrders, setSellerOrders] = useState<SellerOrder[]>([]);
  const [places, setPlaces] = useState<CampusPlace[]>([]);

  // Seller Registration Form
  const [shopName, setShopName] = useState("");
  const [sellerType, setSellerType] = useState<"hostel" | "night" | "festival">(
    "hostel"
  );
  const [placeId, setPlaceId] = useState("");
  const [shopDesc, setShopDesc] = useState("");
  const [hours, setHours] = useState("06:00 PM – 11:00 PM");
  const [pledge, setPledge] = useState(false);

  // Add Seller Product Form
  const [prodName, setProdName] = useState("");
  const [prodPrice, setProdPrice] = useState("45");
  const [prodStock, setProdStock] = useState("15");

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    if (user.role === "canteen_admin" || user.role === "super_admin") {
      const [cRes, oRes] = await Promise.all([
        fetch("/api/canteen", { cache: "no-store" }),
        fetch("/api/orders", { cache: "no-store" }),
      ]);
      if (cRes.ok) {
        const cData = await cRes.json();
        setCanteen(cData.canteens?.[0] || null);
        setCategories(cData.categories || []);
        setFoodItems(cData.food_items || []);
        setSlots(cData.pickup_slots || []);
        setTables(cData.tables || []);
        if (!newItemCat && cData.categories?.length) {
          setNewItemCat(cData.categories[0].id);
        }
      }
      if (oRes.ok) {
        const oData = await oRes.json();
        setCanteenOrders(oData.orders || []);
      }
    }

    const sRes = await fetch("/api/sellers?includeAll=true", {
      cache: "no-store",
    });
    if (sRes.ok) {
      const sData = await sRes.json();
      setMySeller(sData.my_seller || null);
      setSellerOrders(sData.my_seller_orders || []);
      setPlaces(sData.places || []);
      if (sData.my_seller) {
        setSellerProducts(
          (sData.products || []).filter(
            (p: SellerProduct) => p.seller_id === sData.my_seller.id
          )
        );
      }
      if (!placeId && sData.places?.length) {
        setPlaceId(sData.places[0].id);
      }
    }
  }, [user, newItemCat, placeId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadDashboard());
  }, [loadDashboard]);

  useEffect(() => {
    return subscribeRealtime((ev) => {
      if (
        [
          "food_items",
          "orders",
          "pickup_slots",
          "tables",
          "seller_orders",
          "sellers",
        ].includes(ev.channel)
      ) {
        loadDashboard();
      }
    });
  }, [subscribeRealtime, loadDashboard]);

  const handleUpdateStock = async (
    foodItemId: string,
    stockQty: number,
    isAvailable: boolean
  ) => {
    const res = await fetch("/api/canteen", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_stock",
        food_item_id: foodItemId,
        stock_qty: Math.max(0, stockQty),
        is_available: isAvailable,
      }),
    });
    if (res.ok) {
      toast.success("Live stock updated across all student screens!");
      loadDashboard();
    }
  };

  const handleAddCanteenItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canteen || !newItemName) return;
    const res = await fetch("/api/canteen", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_item",
        canteen_id: canteen.id,
        category_id: newItemCat,
        name: newItemName,
        price: Number(newItemPrice),
        stock_qty: Number(newItemStock),
      }),
    });
    if (res.ok) {
      toast.success(`Added ${newItemName} to live menu!`);
      setNewItemName("");
      loadDashboard();
    }
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canteen) return;
    const res = await fetch("/api/canteen", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upsert_slot",
        canteen_id: canteen.id,
        label: newSlotLabel,
        start_time: "17:00",
        end_time: "17:15",
        max_capacity: Number(newSlotCap),
        is_active: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Could not add slot");
      return;
    }
    toast.success("QuickBite pickup slot configured!");
    loadDashboard();
  };

  const handleVerifyQR = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrInput.trim()) return;
    const res = await fetch("/api/canteen", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify_qr", qr_or_order: qrInput }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Invalid QR code");
      return;
    }
    toast.success(`Verified pickup for ${data.order.order_number}!`);
    setQrInput("");
    loadDashboard();
  };

  const handleCanteenOrderStatus = async (orderId: string, status: string) => {
    const res = await fetch("/api/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order_id: orderId,
        action: "update_status",
        status,
      }),
    });
    if (res.ok) {
      toast.success(`Order updated to ${status}`);
      loadDashboard();
    }
  };

  const handleTableStatus = async (
    tableId: string,
    status: "available" | "occupied" | "maintenance"
  ) => {
    const res = await fetch("/api/tables", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "set_table_status",
        table_id: tableId,
        status,
      }),
    });
    if (res.ok) {
      toast.success(`Table marked ${status}`);
      loadDashboard();
    }
  };

  const handleRegisterSeller = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/sellers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "register_seller",
        shop_name: shopName,
        seller_type: sellerType,
        campus_place_id: placeId,
        description: shopDesc,
        operating_hours: hours,
        food_safety_pledge: pledge,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Registration failed");
      return;
    }
    toast.success("Shop registered and live on CampusBite!");
    await refreshSession();
    loadDashboard();
  };

  const handleToggleAccepting = async () => {
    if (!mySeller) return;
    const next = !mySeller.is_accepting_orders;
    const res = await fetch("/api/sellers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggle_accepting",
        seller_id: mySeller.id,
        is_open: next,
        is_accepting_orders: next,
      }),
    });
    if (res.ok) {
      toast.info(
        next
          ? "Your shop is OPEN and accepting orders"
          : "Shop paused — hidden from students"
      );
      loadDashboard();
    }
  };

  const handleAddSellerProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mySeller) return;
    const res = await fetch("/api/sellers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_product",
        seller_id: mySeller.id,
        name: prodName,
        category: "Campus Specials",
        price: Number(prodPrice),
        stock_qty: Number(prodStock),
      }),
    });
    if (res.ok) {
      toast.success(`Added ${prodName}!`);
      setProdName("");
      loadDashboard();
    }
  };

  const handleSellerOrderStatus = async (orderId: string, status: string) => {
    const res = await fetch("/api/sellers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_seller_order_status",
        order_id: orderId,
        status,
      }),
    });
    if (res.ok) {
      toast.success(`Shop order marked ${status}`);
      loadDashboard();
    }
  };

  if (!user) {
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <Store className="mx-auto h-12 w-12 text-[#FF6B00]" />
        <h1 className="mt-3 text-xl font-extrabold text-slate-900">
          Seller &amp; Canteen Admin Portal
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Manage real-time Amritha Canteen stock, QuickBite slots, QR pickup
          verification, or your Hostel / Night / Festival shop.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button onClick={() => demoSwitch("canteen.admin@cb.amrita.edu")}>
            Demo: Canteen Admin
          </Button>
          <Button
            variant="secondary"
            onClick={() => demoSwitch("priya.seller@cb.amrita.edu")}
          >
            Demo: Hostel Seller
          </Button>
          <Button variant="outline" onClick={() => setAuthModalOpen(true)}>
            Sign In / Register
          </Button>
        </div>
      </Card>
    );
  }

  const isCanteenStaff =
    user.role === "canteen_admin" || user.role === "super_admin";

  const canteenSalesTotal = canteenOrders
    .filter((o) => o.status !== "cancelled")
    .reduce((sum, o) => sum + o.total_amount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Badge variant="orange">{user.role.replace("_", " ")}</Badge>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
            {isCanteenStaff
              ? "Amritha Canteen Admin Console"
              : "Hostel / Night / Festival Seller Portal"}
          </h1>
        </div>
      </div>

      {/* CANTEEN ADMIN DASHBOARD */}
      {isCanteenStaff && (
        <div className="space-y-6">
          {/* Analytics & QR Express Pickup Verification */}
          <div className="grid gap-4 lg:grid-cols-12">
            <Card className="p-5 lg:col-span-4">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                <TrendingUp className="h-4 w-4 text-emerald-600" />
                Canteen Sales Snapshot (Demo)
              </div>
              <div className="mt-2 text-3xl font-extrabold text-slate-900">
                {formatINR(canteenSalesTotal)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {canteenOrders.length} total orders •{" "}
                {foodItems.filter((f) => f.is_available).length}/
                {foodItems.length} items live
              </div>
            </Card>

            <Card className="border-orange-200 bg-orange-50/50 p-5 lg:col-span-8">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <QrCode className="h-4 w-4 text-[#FF6B00]" />
                Express Pickup QR / Order Verification
              </h2>
              <form
                onSubmit={handleVerifyQR}
                className="mt-3 flex flex-wrap gap-2"
              >
                <input
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder="Enter QR token (e.g. QR-QUICKBITE-Q77X) or Order Number..."
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-orange-500"
                />
                <Button type="submit">
                  <CheckCircle2 className="h-4 w-4" />
                  Verify &amp; Hand Over
                </Button>
              </form>
            </Card>
          </div>

          {/* Incoming Orders Queue */}
          <Card className="p-5">
            <h2 className="text-base font-extrabold text-slate-900">
              Live Canteen Orders ({canteenOrders.length})
            </h2>
            <div className="mt-3 space-y-2.5">
              {canteenOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="flex flex-col gap-3 rounded-2xl border border-slate-200 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-slate-900">
                        {ord.order_number}
                      </span>
                      <Badge variant="orange">
                        {ord.ordering_mode.replace("_", " ")}
                      </Badge>
                      <Badge variant="blue">{ord.status}</Badge>
                      {ord.pickup_slot_label && (
                        <span className="text-xs font-semibold text-orange-700">
                          Slot: {ord.pickup_slot_label}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-600">
                      {ord.student_name} •{" "}
                      {ord.items
                        .map((i) => `${i.quantity}× ${i.item_name}`)
                        .join(", ")}{" "}
                      • <strong>{formatINR(ord.total_amount)}</strong>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {["accepted", "preparing", "ready", "delivered"].map(
                      (st) => (
                        <Button
                          key={st}
                          size="sm"
                          variant={ord.status === st ? "primary" : "outline"}
                          onClick={() => handleCanteenOrderStatus(ord.id, st)}
                        >
                          {st}
                        </Button>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Real-Time Stock Control & Add Item */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="p-5 lg:col-span-8">
              <h2 className="text-base font-extrabold text-slate-900">
                Real-Time Menu Stock Control
              </h2>
              <p className="text-xs text-slate-500">
                Changes broadcast immediately to all student devices without
                refreshing.
              </p>
              <div className="mt-4 space-y-2.5">
                {foodItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900">
                        {item.name} ({formatINR(item.price)})
                      </div>
                      <div className="text-slate-500">
                        {item.category_name} • Stock:{" "}
                        <strong>{item.stock_qty}</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          handleUpdateStock(item.id, item.stock_qty + 5, true)
                        }
                      >
                        +5 Stock
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          handleUpdateStock(
                            item.id,
                            Math.max(0, item.stock_qty - 1),
                            item.stock_qty - 1 > 0
                          )
                        }
                      >
                        -1
                      </Button>
                      <Button
                        size="sm"
                        variant={item.is_available ? "danger" : "secondary"}
                        onClick={() =>
                          handleUpdateStock(
                            item.id,
                            item.is_available ? 0 : 20,
                            !item.is_available
                          )
                        }
                      >
                        {item.is_available ? "Mark Sold Out" : "Restock (20)"}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <div className="space-y-5 lg:col-span-4">
              <Card className="p-5">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Plus className="h-4 w-4 text-[#FF6B00]" /> Add Canteen Item
                </h3>
                <form onSubmit={handleAddCanteenItem} className="mt-3 space-y-2.5">
                  <input
                    required
                    value={newItemName}
                    onChange={(e) => setNewItemName(e.target.value)}
                    placeholder="Dish name"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  <select
                    value={newItemCat}
                    onChange={(e) => setNewItemCat(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      required
                      value={newItemPrice}
                      onChange={(e) => setNewItemPrice(e.target.value)}
                      placeholder="Price ₹"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                    <input
                      type="number"
                      required
                      value={newItemStock}
                      onChange={(e) => setNewItemStock(e.target.value)}
                      placeholder="Stock qty"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <Button type="submit" size="sm" className="w-full">
                    Publish to Live Menu
                  </Button>
                </form>
              </Card>

              <Card className="p-5">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Clock className="h-4 w-4 text-[#FF6B00]" /> QuickBite Slot
                  Capacity
                </h3>
                <div className="mt-2 space-y-1.5 text-xs">
                  {slots.map((s) => (
                    <div
                      key={s.id}
                      className="flex justify-between rounded-lg bg-slate-50 px-2.5 py-1.5"
                    >
                      <span>{s.label}</span>
                      <span className="font-bold">
                        {s.booked_count}/{s.max_capacity}
                      </span>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleAddSlot} className="mt-3 space-y-2">
                  <input
                    value={newSlotLabel}
                    onChange={(e) => setNewSlotLabel(e.target.value)}
                    placeholder="Slot label"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  <input
                    type="number"
                    value={newSlotCap}
                    onChange={(e) => setNewSlotCap(e.target.value)}
                    placeholder="Max capacity"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  <Button type="submit" size="sm" variant="secondary" className="w-full">
                    Add Pickup Slot
                  </Button>
                </form>
              </Card>

              <Card className="p-5">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Armchair className="h-4 w-4 text-blue-600" /> Table Status
                </h3>
                <div className="mt-2 space-y-1.5 text-xs">
                  {tables.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5"
                    >
                      <span>
                        {t.table_code} ({t.capacity} seats)
                      </span>
                      <select
                        value={t.status}
                        onChange={(e) =>
                          handleTableStatus(
                            t.id,
                            e.target.value as
                              | "available"
                              | "occupied"
                              | "maintenance"
                          )
                        }
                        className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px]"
                      >
                        <option value="available">available</option>
                        <option value="occupied">occupied</option>
                        <option value="maintenance">maintenance</option>
                      </select>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* INDIVIDUAL HOSTEL / NIGHT / FESTIVAL SELLER SECTION */}
      {!isCanteenStaff && (
        <>
          {!mySeller ? (
            <Card className="mx-auto max-w-xl p-6">
              <h2 className="text-lg font-extrabold text-slate-900">
                Register Your Hostel, Night, or Festival Shop
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Students can sell approved homemade snacks, packaged snacks,
                night study food, or register a campus festival stall.
              </p>
              <form onSubmit={handleRegisterSeller} className="mt-4 space-y-3">
                <input
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="Shop Name (e.g., Agasthya Midnight Chai)"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={sellerType}
                    onChange={(e) =>
                      setSellerType(
                        e.target.value as "hostel" | "night" | "festival"
                      )
                    }
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="hostel">Hostel Marketplace</option>
                    <option value="night">Night Food Seller</option>
                    <option value="festival">Festival Food Stall</option>
                  </select>
                  <select
                    value={placeId}
                    onChange={(e) => setPlaceId(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    {places.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  required
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                  placeholder="Operating hours"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <textarea
                  required
                  value={shopDesc}
                  onChange={(e) => setShopDesc(e.target.value)}
                  placeholder="Describe your food items & hygiene standards..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <label className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pledge}
                    onChange={(e) => setPledge(e.target.checked)}
                    className="mt-0.5 accent-emerald-600"
                  />
                  <span>
                    I accept the{" "}
                    <strong>Campus Food Safety &amp; Hygiene Pledge</strong> and
                    confirm only permitted food items will be sold.
                  </span>
                </label>
                <Button type="submit" size="lg" className="w-full">
                  Launch Seller Shop
                </Button>
              </form>
            </Card>
          ) : (
            <div className="space-y-6">
              <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant={mySeller.is_accepting_orders ? "green" : "red"}>
                      {mySeller.is_accepting_orders
                        ? "Accepting Orders"
                        : "Closed / Hidden"}
                    </Badge>
                    <Badge variant="orange">{mySeller.seller_type}</Badge>
                  </div>
                  <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                    {mySeller.shop_name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {mySeller.campus_place_name} • {mySeller.operating_hours}
                  </p>
                </div>
                <Button
                  variant={mySeller.is_accepting_orders ? "outline" : "primary"}
                  onClick={handleToggleAccepting}
                >
                  <Power className="h-4 w-4" />
                  {mySeller.is_accepting_orders
                    ? "Pause / Close Shop"
                    : "Open & Accept Orders"}
                </Button>
              </Card>

              <div className="grid gap-6 lg:grid-cols-12">
                <Card className="p-5 lg:col-span-7">
                  <h3 className="text-base font-bold text-slate-900">
                    Shop Products ({sellerProducts.length})
                  </h3>
                  <div className="mt-3 space-y-2">
                    {sellerProducts.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
                      >
                        <div>
                          <div className="font-bold text-slate-900">
                            {p.name} ({formatINR(p.price)})
                          </div>
                          <div className="text-slate-500">
                            Stock: {p.stock_qty}
                          </div>
                        </div>
                        <Badge variant={p.is_available ? "green" : "red"}>
                          {p.is_available ? "Live" : "Sold Out"}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card className="p-5 lg:col-span-5">
                  <h3 className="text-base font-bold text-slate-900">
                    Add New Product
                  </h3>
                  <form
                    onSubmit={handleAddSellerProduct}
                    className="mt-3 space-y-2.5"
                  >
                    <input
                      required
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      placeholder="Product name (e.g., Choco Chip Cookie)"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        required
                        value={prodPrice}
                        onChange={(e) => setProdPrice(e.target.value)}
                        placeholder="Price ₹"
                        className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                      <input
                        type="number"
                        required
                        value={prodStock}
                        onChange={(e) => setProdStock(e.target.value)}
                        placeholder="Stock qty"
                        className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>
                    <Button type="submit" size="sm" className="w-full">
                      Add Product
                    </Button>
                  </form>
                </Card>
              </div>

              <Card className="p-5">
                <h3 className="text-base font-bold text-slate-900">
                  Incoming Shop Orders ({sellerOrders.length})
                </h3>
                <div className="mt-3 space-y-2">
                  {sellerOrders.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No orders received yet.
                    </p>
                  ) : (
                    sellerOrders.map((so) => (
                      <div
                        key={so.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs"
                      >
                        <div>
                          <div className="font-bold text-slate-900">
                            {so.order_number} • {so.student_name} •{" "}
                            {formatINR(so.total_amount)}
                          </div>
                          <div className="text-slate-500">
                            {so.items
                              .map((i) => `${i.quantity}× ${i.product_name}`)
                              .join(", ")}
                          </div>
                        </div>
                        <div className="flex gap-1.5">
                          {["accepted", "preparing", "ready", "delivered"].map(
                            (st) => (
                              <Button
                                key={st}
                                size="sm"
                                variant={so.status === st ? "primary" : "outline"}
                                onClick={() =>
                                  handleSellerOrderStatus(so.id, st)
                                }
                              >
                                {st}
                              </Button>
                            )
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
