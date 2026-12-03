"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bike,
  Power,
  MapPin,
  Trophy,
  Flame,
  Award,
  Layers,
  Navigation,
  CheckCircle2,
  Package,
  IndianRupee,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { formatINR } from "@/lib/utils";
import {
  DeliveryBatch,
  DeliveryPartner,
  DeliveryRequest,
} from "@/types/database";

interface LeaderboardEntry {
  rank: number;
  id: string;
  full_name: string;
  points: number;
  total_deliveries: number;
  total_earnings: number;
  level: string;
  streak_days: number;
}

export function DeliveryClient() {
  const { user, demoSwitch, setAuthModalOpen, subscribeRealtime, toast } =
    useApp();
  const [partner, setPartner] = useState<DeliveryPartner | null>(null);
  const [openRequests, setOpenRequests] = useState<DeliveryRequest[]>([]);
  const [openBatches, setOpenBatches] = useState<DeliveryBatch[]>([]);
  const [myDeliveries, setMyDeliveries] = useState<DeliveryRequest[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadDeliveryData = useCallback(async () => {
    if (!user) return;
    const res = await fetch("/api/delivery", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setPartner(data.partner || null);
      setOpenRequests(data.openRequests || []);
      setOpenBatches(data.openBatches || []);
      setMyDeliveries(data.myDeliveries || []);
      setLeaderboard(data.leaderboard || []);
    }
  }, [user]);

  useEffect(() => {
    void Promise.resolve().then(() => loadDeliveryData());
  }, [loadDeliveryData]);

  useEffect(() => {
    return subscribeRealtime((ev) => {
      if (["delivery_requests", "orders"].includes(ev.channel)) {
        loadDeliveryData();
      }
    });
  }, [subscribeRealtime, loadDeliveryData]);

  const callDeliveryApi = async (body: Record<string, unknown>, id?: string) => {
    if (id) setBusyId(id);
    try {
      const res = await fetch("/api/delivery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Action failed");
        loadDeliveryData();
        return null;
      }
      await loadDeliveryData();
      return data;
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleOnline = async () => {
    if (!partner) return;
    const res = await callDeliveryApi({
      action: "toggle_online",
      is_online: !partner.is_online,
    });
    if (res) {
      toast.success(
        res.partner.is_online
          ? "You are now ONLINE and receiving campus requests"
          : "You are now OFFLINE"
      );
    }
  };

  const handleClaimRequest = async (requestId: string) => {
    const res = await callDeliveryApi(
      { action: "claim", request_id: requestId },
      requestId
    );
    if (res) {
      toast.success("Delivery claimed! Head to pickup location.");
    }
  };

  const handleClaimBatch = async (batchId: string) => {
    const res = await callDeliveryApi(
      { action: "claim_batch", batch_id: batchId },
      batchId
    );
    if (res) {
      toast.success(
        `Batch claimed (${res.requests?.length || 2} orders)! Combined route active.`
      );
    }
  };

  const handleUpdateStatus = async (
    requestId: string,
    status: "picked_up" | "in_transit" | "completed"
  ) => {
    const res = await callDeliveryApi(
      { action: "update_status", request_id: requestId, status },
      requestId
    );
    if (res) {
      toast.success(
        status === "completed"
          ? "Delivery completed! Earnings & points credited."
          : `Status updated to ${status.replace("_", " ")}`
      );
    }
  };

  const handleSendGpsPing = async (requestId: string) => {
    if (typeof navigator !== "undefined" && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const res = await callDeliveryApi({
            action: "update_location",
            request_id: requestId,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
          if (res) toast.success("Live GPS coordinates shared with student!");
        },
        async () => {
          // Graceful campus demo fallback if desktop denies GPS
          const res = await callDeliveryApi({
            action: "update_location",
            request_id: requestId,
            latitude: 10.9035,
            longitude: 76.8998,
          });
          if (res) {
            toast.info(
              "Browser GPS unavailable — shared simulated campus walkway coordinates."
            );
          }
        }
      );
    }
  };

  if (!user || (user.role !== "delivery_partner" && user.role !== "super_admin")) {
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <Bike className="mx-auto h-12 w-12 text-[#FF6B00]" />
        <h1 className="mt-3 text-xl font-extrabold text-slate-900">
          Student Delivery Partner Hub
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Earn ₹10–₹17 per short campus walk and boost your earnings with
          eco-batch deliveries! Sign in as a Student Delivery Partner to go
          online.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button
            onClick={() => demoSwitch("karthik.delivery@cb.amrita.edu")}
          >
            Demo: Karthik Menon (Partner 1)
          </Button>
          <Button
            variant="secondary"
            onClick={() => demoSwitch("rohan.delivery@cb.amrita.edu")}
          >
            Demo: Rohan Verma (Partner 2)
          </Button>
          <Button variant="outline" onClick={() => setAuthModalOpen(true)}>
            Register / Sign In
          </Button>
        </div>
      </Card>
    );
  }

  const activeDeliveries = myDeliveries.filter((d) =>
    ["accepted", "picked_up", "in_transit"].includes(d.status)
  );
  const completedDeliveries = myDeliveries.filter(
    (d) => d.status === "completed"
  );

  return (
    <div className="space-y-6">
      {/* Partner Header & Online/Offline Switch */}
      <Card className="border-orange-200 bg-gradient-to-r from-white to-orange-50/60 p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Badge variant={partner?.is_online ? "green" : "default"}>
                {partner?.is_online ? "ONLINE • Receiving Requests" : "OFFLINE"}
              </Badge>
              {partner?.is_verified && (
                <Badge variant="blue">Verified Student Runner</Badge>
              )}
              {partner && (
                <Badge variant="orange" className="uppercase">
                  {partner.level} Tier
                </Badge>
              )}
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-slate-900">
              {user.full_name} — Delivery Dashboard
            </h1>
            <p className="text-xs text-slate-500">
              Atomic single-winner claim protection + automatic hostel batching.
            </p>
          </div>

          {partner && (
            <Button
              size="lg"
              variant={partner.is_online ? "outline" : "primary"}
              onClick={handleToggleOnline}
            >
              <Power
                className={`h-4 w-4 ${
                  partner.is_online ? "text-emerald-600" : "text-white"
                }`}
              />
              {partner.is_online ? "Go Offline" : "Go Online"}
            </Button>
          )}
        </div>
      </Card>

      {/* Earnings & Gamification KPI Strip */}
      {partner && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <IndianRupee className="h-4 w-4 text-emerald-600" />
              Verified Earnings
            </div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">
              {formatINR(partner.total_earnings)}
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <Package className="h-4 w-4 text-[#FF6B00]" />
              Completed Trips
            </div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">
              {partner.total_deliveries}
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <Trophy className="h-4 w-4 text-amber-500" />
              Reward Points
            </div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">
              {partner.points} pts
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <Flame className="h-4 w-4 text-red-500" />
              Daily Streak &amp; Badges
            </div>
            <div className="mt-1 text-lg font-extrabold text-slate-900">
              {partner.streak_days} Days • {partner.badges.length} Badges
            </div>
          </Card>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Batch Opportunities + Open Requests + Active Trips */}
        <div className="space-y-5 lg:col-span-8">
          {/* Batch Delivery Opportunities */}
          {openBatches.length > 0 && (
            <Card className="border-emerald-300 bg-gradient-to-br from-emerald-50/70 to-white p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="h-5 w-5 text-emerald-600" />
                  <h2 className="text-base font-extrabold text-slate-900">
                    Batch Delivery Opportunities (Higher Earnings!)
                  </h2>
                </div>
                <Badge variant="green">1 Trip • Multiple Orders</Badge>
              </div>
              <div className="mt-3 space-y-3">
                {openBatches.map((batch) => (
                  <div
                    key={batch.id}
                    className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {batch.route_summary}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        {batch.order_count} compatible orders ready for combined
                        pickup • Drops: {batch.drop_places.join(", ")}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="text-xs text-slate-500">
                          Combined Reward
                        </div>
                        <div className="text-lg font-extrabold text-emerald-600">
                          {formatINR(batch.combined_reward)}
                        </div>
                      </div>
                      <Button
                        disabled={busyId === batch.id}
                        onClick={() => handleClaimBatch(batch.id)}
                      >
                        {busyId === batch.id ? "Claiming..." : "Accept Batch"}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Active Deliveries */}
          {activeDeliveries.length > 0 && (
            <Card className="border-orange-300 p-5">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                <Navigation className="h-5 w-5 text-[#FF6B00]" />
                Your Active Deliveries
              </h2>
              <div className="mt-3 space-y-3">
                {activeDeliveries.map((dr) => (
                  <div
                    key={dr.id}
                    className="rounded-2xl border border-orange-200 bg-orange-50/40 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-sm font-extrabold text-slate-900">
                          Order {dr.order_number}
                        </span>
                        <span className="ml-2 text-xs text-slate-600">
                          Reward: <strong>{formatINR(dr.total_reward)}</strong>
                        </span>
                      </div>
                      <Badge variant="orange">
                        {dr.status.replace("_", " ").toUpperCase()}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-slate-700">
                      <MapPin className="h-4 w-4 text-[#FF6B00]" />
                      <span>
                        <strong>{dr.pickup_place_name}</strong> →{" "}
                        <strong>{dr.drop_place_name}</strong> ({dr.distance_meters}
                        m)
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {dr.status === "accepted" && (
                        <Button
                          size="sm"
                          disabled={busyId === dr.id}
                          onClick={() => handleUpdateStatus(dr.id, "picked_up")}
                        >
                          1. Mark Picked Up
                        </Button>
                      )}
                      {dr.status === "picked_up" && (
                        <Button
                          size="sm"
                          disabled={busyId === dr.id}
                          onClick={() => handleUpdateStatus(dr.id, "in_transit")}
                        >
                          2. Start Walking (In Transit)
                        </Button>
                      )}
                      {["accepted", "picked_up", "in_transit"].includes(
                        dr.status
                      ) && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleSendGpsPing(dr.id)}
                          >
                            <Navigation className="h-3.5 w-3.5" />
                            Share Live GPS
                          </Button>
                          <Link href={`/map?orderId=${dr.order_id}`}>
                            <Button size="sm" variant="outline">
                              Navigate on Map
                            </Button>
                          </Link>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busyId === dr.id}
                            onClick={() =>
                              handleUpdateStatus(dr.id, "completed")
                            }
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Mark Delivered
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Open Individual Delivery Requests */}
          <Card className="p-5">
            <h2 className="text-base font-extrabold text-slate-900">
              Available Campus Delivery Requests
            </h2>
            <p className="text-xs text-slate-500">
              See full pickup, destination, distance, and payout before
              accepting. First partner to accept claims the order atomically.
            </p>

            <div className="mt-4 space-y-3">
              {!partner?.is_online ? (
                <div className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                  Toggle <strong>Go Online</strong> above to receive live
                  campus delivery requests.
                </div>
              ) : openRequests.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                  No open requests right now. New student orders appear here in
                  real time!
                </div>
              ) : (
                openRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col gap-3 rounded-2xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {req.order_number}
                        </span>
                        <Badge variant="blue">{req.distance_meters}m walk</Badge>
                        {req.batch_bonus > 0 && (
                          <Badge variant="green">Batch Eligible</Badge>
                        )}
                      </div>
                      <div className="text-xs text-slate-700">
                        Pickup: <strong>{req.pickup_place_name}</strong> → Drop:{" "}
                        <strong>{req.drop_place_name}</strong>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Base {formatINR(req.base_reward)} + Peak{" "}
                        {formatINR(req.peak_bonus)} + Batch{" "}
                        {formatINR(req.batch_bonus)}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="text-[11px] text-slate-500">Payout</div>
                        <div className="text-lg font-extrabold text-[#FF6B00]">
                          {formatINR(req.total_reward)}
                        </div>
                      </div>
                      <Button
                        disabled={busyId === req.id}
                        onClick={() => handleClaimRequest(req.id)}
                      >
                        {busyId === req.id ? "Claiming..." : "Accept"}
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

        {/* Right: Badges, Weekly Leaderboard & History */}
        <div className="space-y-5 lg:col-span-4">
          {partner && (
            <Card className="p-5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Award className="h-4 w-4 text-[#FF6B00]" />
                Earned Badges
              </h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {partner.badges.map((b) => (
                  <Badge key={b} variant="orange">
                    {b}
                  </Badge>
                ))}
              </div>
            </Card>
          )}

          <Card className="p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Trophy className="h-4 w-4 text-amber-500" />
              Weekly Campus Leaderboard
            </h3>
            <div className="mt-3 space-y-2">
              {leaderboard.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 p-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-100 font-extrabold text-[#FF6B00]">
                      #{entry.rank}
                    </span>
                    <div>
                      <div className="font-bold text-slate-900">
                        {entry.full_name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {entry.total_deliveries} trips • {entry.level}
                      </div>
                    </div>
                  </div>
                  <span className="font-extrabold text-slate-900">
                    {entry.points} pts
                  </span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="text-sm font-bold text-slate-900">
              Completed Delivery History
            </h3>
            <div className="mt-3 space-y-2">
              {completedDeliveries.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Complete your first delivery to view verified payout history.
                </p>
              ) : (
                completedDeliveries.slice(0, 6).map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-800">
                        {d.order_number}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        → {d.drop_place_name}
                      </div>
                    </div>
                    <Badge variant="green">+{formatINR(d.total_reward)}</Badge>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
