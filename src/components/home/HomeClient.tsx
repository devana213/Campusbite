"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  MapPin,
  Clock,
  Sparkles,
  Bike,
  Store,
  Moon,
  PartyPopper,
  Armchair,
  Gift,
  ArrowRight,
  Plus,
  CheckCircle2,
  Flame,
  Receipt,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  Badge,
  Button,
  Card,
  FoodImage,
  SkeletonCard,
  VegIndicator,
} from "@/components/ui/primitives";
import { formatINR } from "@/lib/utils";
import { FoodItem, Order, PickupSlot, Seller, Festival } from "@/types/database";

export function HomeClient() {
  const { user, addToCart, setAuthModalOpen, subscribeRealtime } = useApp();
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [foodItems, setFoodItems] = useState<FoodItem[]>([]);
  const [slots, setSlots] = useState<PickupSlot[]>([]);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [festivals, setFestivals] = useState<Festival[]>([]);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);

  const loadHomeData = useCallback(async () => {
    try {
      const [canteenRes, sellersRes] = await Promise.all([
        fetch("/api/canteen", { cache: "no-store" }),
        fetch("/api/sellers", { cache: "no-store" }),
      ]);
      if (canteenRes.ok) {
        const cData = await canteenRes.json();
        setFoodItems(cData.food_items || []);
        setSlots(cData.pickup_slots || []);
      }
      if (sellersRes.ok) {
        const sData = await sellersRes.json();
        setSellers(sData.sellers || []);
        setFestivals(sData.festivals || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOrders = useCallback(async () => {
    if (!user) {
      setRecentOrders([]);
      return;
    }
    const res = await fetch("/api/orders", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setRecentOrders((data.orders || []).slice(0, 3));
    }
  }, [user]);

  useEffect(() => {
    loadHomeData();
  }, [loadHomeData]);

  useEffect(() => {
    void Promise.resolve().then(() => loadOrders());
  }, [loadOrders]);

  useEffect(() => {
    return subscribeRealtime((ev) => {
      if (
        ["food_items", "pickup_slots", "sellers"].includes(ev.channel)
      ) {
        loadHomeData();
      }
      if (ev.channel === "orders") {
        loadOrders();
      }
    });
  }, [subscribeRealtime, loadHomeData, loadOrders]);

  const query = search.trim().toLowerCase();
  const filteredFood = query
    ? foodItems.filter(
        (f) =>
          f.name.toLowerCase().includes(query) ||
          (f.category_name || "").toLowerCase().includes(query) ||
          f.description.toLowerCase().includes(query)
      )
    : foodItems;

  const filteredSellers = query
    ? sellers.filter(
        (s) =>
          s.shop_name.toLowerCase().includes(query) ||
          s.description.toLowerCase().includes(query)
      )
    : sellers;

  const featuredItems = filteredFood.filter((f) => f.is_featured).slice(0, 4);
  const popularItems = filteredFood.filter((f) => f.is_popular).slice(0, 6);
  const hostelSellers = filteredSellers.filter((s) => s.seller_type === "hostel");
  const nightSellers = filteredSellers.filter((s) => s.seller_type === "night");
  const festivalSellers = filteredSellers.filter(
    (s) => s.seller_type === "festival"
  );
  const activeFest = festivals.find((f) => f.is_active);

  return (
    <div className="space-y-6">
      {/* Hero Greeting + Search + Campus Location */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#FF6B00] via-[#F97316] to-amber-500 p-6 text-white shadow-lg">
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold backdrop-blur-xs">
              <MapPin className="h-3.5 w-3.5" />
              Amrita Vishwa Vidyapeetham, Coimbatore •{" "}
              {user?.hostel_block || "Ettimadai Campus"}
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              {user
                ? `Vanakkam, ${user.full_name.split(" ")[0]}!`
                : "Your Campus. Your Food. Your Earnings."}
            </h1>
            <p className="text-sm text-orange-50 sm:text-base">
              Skip canteen queues with QuickBite slots, check live stock before
              walking in, book tables, or get affordable student-powered hostel
              deliveries.
            </p>

            {/* Search Bar */}
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-white p-1.5 text-slate-900 shadow-md">
              <Search className="ml-2.5 h-4 w-4 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dosa, fried rice, night maggi, hostel brownies..."
                className="w-full bg-transparent px-2 py-2 text-sm outline-none placeholder:text-slate-400"
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  className="rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100"
                >
                  Clear
                </button>
              )}
              <Link href="/canteen">
                <Button size="sm">Browse Menu</Button>
              </Link>
            </div>
          </div>

          {/* Student Profile / Rewards Card */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/25 bg-white/15 p-4 backdrop-blur-md lg:w-72">
            {user ? (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-orange-100">
                      Signed in as {user.role.replace("_", " ")}
                    </div>
                    <div className="text-base font-bold">{user.full_name}</div>
                    {user.roll_number && (
                      <div className="text-xs text-orange-100">
                        {user.roll_number}
                      </div>
                    )}
                  </div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-lg font-extrabold text-[#FF6B00]">
                    {user.full_name.charAt(0)}
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-white/20 px-3 py-2">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Gift className="h-4 w-4" />
                    Reward Points
                  </div>
                  <span className="text-base font-extrabold">
                    {user.reward_points} pts
                  </span>
                </div>
              </>
            ) : (
              <div className="space-y-3 text-center">
                <div className="text-sm font-bold">
                  Join CampusBite or Try Demo Roles
                </div>
                <p className="text-xs text-orange-50">
                  Switch between Student, Delivery Partner, Seller &amp; Admin
                  with one click.
                </p>
                <button
                  onClick={() => setAuthModalOpen(true)}
                  className="w-full rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-[#FF6B00] shadow-xs transition hover:bg-orange-50 cursor-pointer"
                >
                  Sign In / Demo Switch
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Primary Action Strip: QuickBite, Delivery, Table Booking, Satellite Map */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link href="/canteen?mode=schedule_collect">
          <Card className="h-full border-orange-200/70 bg-gradient-to-br from-white to-orange-50/60 p-4 hover:border-orange-400">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FF6B00] text-white">
              <Clock className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-slate-900">
              QuickBite Slot Booking
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Book lunch in advance &amp; skip queues with QR express pickup.
            </p>
          </Card>
        </Link>

        <Link href="/canteen?mode=order_deliver">
          <Card className="h-full p-4 hover:border-orange-300">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Bike className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-slate-900">
              Student Delivery (₹10)
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Affordable peer-to-peer campus delivery to hostels &amp; blocks.
            </p>
          </Card>
        </Link>

        <Link href="/canteen?tab=tables">
          <Card className="h-full p-4 hover:border-orange-300">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Armchair className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-slate-900">
              Canteen Table Booking
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Reserve dine-in seats for your group before reaching canteen.
            </p>
          </Card>
        </Link>

        <Link href="/map">
          <Card className="h-full p-4 hover:border-orange-300">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600 text-white">
              <MapPin className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-slate-900">
              Satellite Campus Map
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Explore Ettimadai canteens, hostels, stalls &amp; live riders.
            </p>
          </Card>
        </Link>
      </section>

      {/* Live QuickBite Slots Preview */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Sparkles className="h-5 w-5 text-[#FF6B00]" />
              QuickBite Advance Pickup Slots (Today)
            </h2>
            <p className="text-xs text-slate-500">
              Live capacity updates automatically — book your pickup window like
              a movie ticket.
            </p>
          </div>
          <Link
            href="/canteen"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#FF6B00] hover:underline"
          >
            Book Slot <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {slots.map((slot) => {
            const left = slot.max_capacity - slot.booked_count;
            const full = left <= 0 || !slot.is_active;
            return (
              <Link key={slot.id} href={`/canteen?slot=${slot.id}`}>
                <Card
                  className={`p-3.5 transition hover:border-orange-400 ${
                    full ? "opacity-60" : ""
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900">
                    {slot.label}
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <Badge variant={full ? "red" : left <= 5 ? "amber" : "green"}>
                      {full ? "Full" : `${left} left`}
                    </Badge>
                    <span className="text-[11px] text-slate-400">
                      {slot.booked_count}/{slot.max_capacity}
                    </span>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Featured Food Items */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Flame className="h-5 w-5 text-[#FF6B00]" />
              Featured &amp; Live Canteen Menu
              <Badge variant="default">Sample Demo Data</Badge>
            </h2>
            <p className="text-xs text-slate-500">
              Real-time stock synced from Amritha Canteen admin dashboard.
            </p>
          </div>
          <Link
            href="/canteen"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#FF6B00] hover:underline"
          >
            Full Menu <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(search ? filteredFood : featuredItems).map((item) => {
              const soldOut = !item.is_available || item.stock_qty <= 0;
              return (
                <Card
                  key={item.id}
                  className="flex flex-col overflow-hidden hover:shadow-md"
                >
                  <div className="relative h-36 w-full bg-slate-100">
                    <FoodImage
                      src={item.image_url}
                      alt={item.name}
                      className="h-full w-full"
                    />
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <VegIndicator isVeg={item.is_veg} />
                      <Badge variant="slate">{item.category_name}</Badge>
                    </div>
                    {soldOut && (
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-900/60">
                        <span className="rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white">
                          SOLD OUT
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900">
                          {item.name}
                        </h3>
                        <span className="text-sm font-extrabold text-[#FF6B00]">
                          {formatINR(item.price)}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                        {item.description}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between pt-2 border-t border-slate-100">
                      <div className="text-[11px] font-medium text-slate-500">
                        {soldOut
                          ? "Unavailable"
                          : `${item.stock_qty} left • ~${item.prep_minutes}m`}
                      </div>
                      <Button
                        size="sm"
                        disabled={soldOut}
                        onClick={() => addToCart(item)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Popular Canteen Items Strip */}
      {!search && popularItems.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold text-slate-900">
            Popular Amritha Canteen Picks
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {popularItems.map((item) => {
              const soldOut = !item.is_available || item.stock_qty <= 0;
              return (
                <Card
                  key={item.id}
                  className="flex items-center gap-3 p-3 hover:border-orange-200"
                >
                  <FoodImage
                    src={item.image_url}
                    alt={item.name}
                    className="h-16 w-16 shrink-0 rounded-xl"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <VegIndicator isVeg={item.is_veg} />
                      <span className="truncate text-sm font-bold text-slate-900">
                        {item.name}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {formatINR(item.price)} (+{formatINR(item.parcel_charge)}{" "}
                      parcel) • {soldOut ? "Sold Out" : `${item.stock_qty} left`}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={soldOut}
                    onClick={() => addToCart(item)}
                  >
                    + Add
                  </Button>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {/* Hostel, Night & Festival Marketplaces */}
      <section className="grid gap-4 lg:grid-cols-3">
        {/* Hostel Marketplace */}
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 text-[#FF6B00]">
                <Store className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Hostel Snack Market
                </h3>
                <p className="text-xs text-slate-500">
                  Verified student sellers
                </p>
              </div>
            </div>
            <Link
              href="/explore?type=hostel"
              className="text-xs font-bold text-[#FF6B00] hover:underline"
            >
              View All
            </Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {hostelSellers.length === 0 ? (
              <p className="text-xs text-slate-400">
                No hostel sellers active right now.
              </p>
            ) : (
              hostelSellers.map((s) => (
                <Link
                  key={s.id}
                  href={`/explore?seller=${s.id}`}
                  className="block rounded-xl border border-slate-100 bg-slate-50 p-3 transition hover:border-orange-200"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">
                      {s.shop_name}
                    </span>
                    <Badge variant="green">Open</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 line-clamp-1">
                    {s.campus_place_name} • {s.operating_hours}
                  </p>
                </Link>
              ))
            )}
          </div>
        </Card>

        {/* Night Food Sellers */}
        <Card className="border-slate-800 bg-slate-900 p-5 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
                <Moon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold">Night Food Marketplace</h3>
                <p className="text-xs text-slate-400">
                  Late-night study cravings
                </p>
              </div>
            </div>
            <Link
              href="/explore?type=night"
              className="text-xs font-bold text-amber-400 hover:underline"
            >
              Order Night
            </Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {nightSellers.length === 0 ? (
              <p className="text-xs text-slate-400">
                Night sellers are currently closed.
              </p>
            ) : (
              nightSellers.map((s) => (
                <Link
                  key={s.id}
                  href={`/explore?seller=${s.id}`}
                  className="block rounded-xl border border-slate-700 bg-slate-800/80 p-3 transition hover:border-amber-400"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold">{s.shop_name}</span>
                    <Badge variant="amber">Accepting</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-300 line-clamp-1">
                    {s.operating_hours} • {s.campus_place_name}
                  </p>
                </Link>
              ))
            )}
          </div>
        </Card>

        {/* Festival Stalls */}
        <Card className="border-violet-200 bg-gradient-to-br from-white to-violet-50/70 p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600 text-white">
                <PartyPopper className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Festival Food Stalls
                </h3>
                <p className="text-xs text-slate-500">
                  {activeFest ? activeFest.name : "No active campus fest"}
                </p>
              </div>
            </div>
            <Link
              href="/explore?type=festival"
              className="text-xs font-bold text-violet-700 hover:underline"
            >
              Explore
            </Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {!activeFest || festivalSellers.length === 0 ? (
              <p className="text-xs text-slate-500">
                Festival marketplace activates during campus fests like Anokha.
              </p>
            ) : (
              festivalSellers.map((s) => (
                <Link
                  key={s.id}
                  href={`/explore?seller=${s.id}`}
                  className="block rounded-xl border border-violet-100 bg-white p-3 transition hover:border-violet-300"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">
                      {s.shop_name}
                    </span>
                    <Badge variant="blue">Fest Live</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 line-clamp-1">
                    {s.campus_place_name} • Pre-order enabled
                  </p>
                </Link>
              ))
            )}
          </div>
        </Card>
      </section>

      {/* Recent Orders + Offers */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Receipt className="h-4 w-4 text-[#FF6B00]" />
              Recent Orders
            </h3>
            <Link
              href="/orders"
              className="text-xs font-bold text-[#FF6B00] hover:underline"
            >
              All Orders
            </Link>
          </div>
          <div className="mt-3 space-y-2.5">
            {!user ? (
              <p className="text-xs text-slate-500">
                Sign in to view your live QuickBite QR codes and delivery
                tracking.
              </p>
            ) : recentOrders.length === 0 ? (
              <p className="text-xs text-slate-500">
                No canteen orders yet. Try placing a QuickBite or delivery order!
              </p>
            ) : (
              recentOrders.map((ord) => (
                <Link
                  key={ord.id}
                  href="/orders"
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 hover:border-orange-200"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {ord.order_number} • {formatINR(ord.total_amount)}
                    </div>
                    <div className="text-xs text-slate-500">
                      {ord.ordering_mode.replace("_", " ")} •{" "}
                      {ord.items.map((i) => `${i.quantity}x ${i.item_name}`).join(", ")}
                    </div>
                  </div>
                  <Badge variant="orange">{ord.status.replace("_", " ")}</Badge>
                </Link>
              ))
            )}
          </div>
        </Card>

        <Card className="border-emerald-200 bg-gradient-to-br from-white to-emerald-50/70 p-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Gift className="h-4 w-4 text-emerald-600" />
              Campus Offers &amp; Batch Savings
            </h3>
            <Badge variant="green">Zero Hidden Fees</Badge>
          </div>
          <ul className="mt-3 space-y-2 text-xs text-slate-700">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                <strong>Batch Delivery Bonus:</strong> Orders heading to the same
                hostel automatically bundle, boosting student partner earnings!
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                <strong>Redeem Points:</strong> 10 CampusBite points = ₹1 off at
                checkout (up to 20% of food subtotal).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                <strong>Transparent Breakdown:</strong> Food + parcel + delivery +
                convenience fee shown clearly before confirmation.
              </span>
            </li>
          </ul>
        </Card>
      </section>
    </div>
  );
}
