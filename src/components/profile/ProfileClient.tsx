"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  User,
  Gift,
  MapPin,
  LogOut,
  Bike,
  Store,
  Shield,
  Presentation,
  MessageSquareWarning,
  Plus,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { CampusPlace, RewardTransaction } from "@/types/database";

export function ProfileClient() {
  const {
    user,
    addresses,
    setAuthModalOpen,
    logout,
    refreshSession,
    toast,
  } = useApp();

  const [places, setPlaces] = useState<CampusPlace[]>([]);
  const [rewardTxns, setRewardTxns] = useState<RewardTransaction[]>([]);
  const [addrLabel, setAddrLabel] = useState("");
  const [addrPlaceId, setAddrPlaceId] = useState("");
  const [addrRoom, setAddrRoom] = useState("");
  const [compSubject, setCompSubject] = useState("");
  const [compDesc, setCompDesc] = useState("");

  const loadExtras = useCallback(async () => {
    const mapRes = await fetch("/api/map", { cache: "no-store" });
    if (mapRes.ok) {
      const mData = await mapRes.json();
      setPlaces(mData.places || []);
      if (!addrPlaceId && mData.places?.length) {
        setAddrPlaceId(mData.places[0].id);
      }
    }
    if (user) {
      const res = await fetch("/api/student/extras", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRewardTxns(data.reward_transactions || []);
      }
    }
  }, [user, addrPlaceId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadExtras());
  }, [loadExtras]);

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/student/extras", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_address",
        label: addrLabel,
        campus_place_id: addrPlaceId,
        room_details: addrRoom,
      }),
    });
    if (res.ok) {
      toast.success("Campus address saved!");
      setAddrLabel("");
      setAddrRoom("");
      await refreshSession();
    }
  };

  const handleComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/student/extras", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "submit_complaint",
        subject: compSubject,
        description: compDesc,
      }),
    });
    if (res.ok) {
      toast.success("Feedback / complaint submitted to CampusBite Admin.");
      setCompSubject("");
      setCompDesc("");
    }
  };

  if (!user) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <User className="mx-auto h-12 w-12 text-[#FF6B00]" />
        <h1 className="mt-3 text-xl font-extrabold text-slate-900">
          CampusBite Profile &amp; Role Hub
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Sign in or use Demo Switch to explore Student, Delivery Partner,
          Canteen Admin, Seller &amp; Super Admin dashboards.
        </p>
        <Button className="mt-5" onClick={() => setAuthModalOpen(true)}>
          Sign In / Demo Switch
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FF6B00] text-2xl font-extrabold text-white">
            {user.full_name.charAt(0)}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold text-slate-900">
                {user.full_name}
              </h1>
              <Badge variant="orange">{user.role.replace("_", " ")}</Badge>
            </div>
            <div className="text-xs text-slate-500">
              {user.email} {user.roll_number ? `• ${user.roll_number}` : ""}
            </div>
            {user.hostel_block && (
              <div className="text-xs text-slate-600">{user.hostel_block}</div>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setAuthModalOpen(true)}>
            Switch Role
          </Button>
          <Button variant="danger" onClick={logout}>
            <LogOut className="h-4 w-4" /> Sign Out
          </Button>
        </div>
      </Card>

      {/* Role Dashboards Navigation (Mobile & Desktop friendly) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link href="/delivery">
          <Card className="p-4 hover:border-orange-300">
            <Bike className="h-5 w-5 text-[#FF6B00]" />
            <div className="mt-2 text-sm font-bold text-slate-900">
              Delivery Partner Hub
            </div>
            <div className="text-xs text-slate-500">
              Earn &amp; batch deliveries
            </div>
          </Card>
        </Link>
        <Link href="/seller">
          <Card className="p-4 hover:border-orange-300">
            <Store className="h-5 w-5 text-emerald-600" />
            <div className="mt-2 text-sm font-bold text-slate-900">
              Seller / Canteen Portal
            </div>
            <div className="text-xs text-slate-500">Stock, slots &amp; QR</div>
          </Card>
        </Link>
        <Link href="/admin">
          <Card className="p-4 hover:border-orange-300">
            <Shield className="h-5 w-5 text-violet-600" />
            <div className="mt-2 text-sm font-bold text-slate-900">
              Super Admin Console
            </div>
            <div className="text-xs text-slate-500">Verify &amp; govern</div>
          </Card>
        </Link>
        <Link href="/presentation">
          <Card className="p-4 hover:border-orange-300">
            <Presentation className="h-5 w-5 text-blue-600" />
            <div className="mt-2 text-sm font-bold text-slate-900">
              Survey &amp; Pitch Deck
            </div>
            <div className="text-xs text-slate-500">135-student research</div>
          </Card>
        </Link>
        <Link href="/legal">
          <Card className="p-4 hover:border-orange-300">
            <Shield className="h-5 w-5 text-slate-600" />
            <div className="mt-2 text-sm font-bold text-slate-900">
              Legal &amp; Privacy
            </div>
            <div className="text-xs text-slate-500">Terms &amp; data deletion</div>
          </Card>
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Saved Campus Addresses */}
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <MapPin className="h-4 w-4 text-[#FF6B00]" />
            Saved Campus Delivery Locations
          </h2>
          <div className="mt-3 space-y-2">
            {addresses.map((a) => (
              <div
                key={a.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
              >
                <div className="font-bold text-slate-900">{a.label}</div>
                <div className="text-slate-600">{a.room_details}</div>
              </div>
            ))}
          </div>
          <form onSubmit={handleAddAddress} className="mt-4 space-y-2">
            <input
              required
              value={addrLabel}
              onChange={(e) => setAddrLabel(e.target.value)}
              placeholder="Label (e.g., AB-2 Study Room)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={addrPlaceId}
                onChange={(e) => setAddrPlaceId(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                {places.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                value={addrRoom}
                onChange={(e) => setAddrRoom(e.target.value)}
                placeholder="Room / Gate note"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <Button type="submit" size="sm">
              <Plus className="h-3.5 w-3.5" /> Save Location
            </Button>
          </form>
        </Card>

        {/* Reward Points Ledger & Support */}
        <div className="space-y-6">
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Gift className="h-4 w-4 text-emerald-600" />
                Reward Points History
              </h2>
              <Badge variant="green">{user.reward_points} pts</Badge>
            </div>
            <div className="mt-3 space-y-2 max-h-40 overflow-y-auto">
              {rewardTxns.map((rt) => (
                <div
                  key={rt.id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                >
                  <span className="text-slate-700">{rt.reason}</span>
                  <span
                    className={`font-bold ${
                      rt.points_delta >= 0 ? "text-emerald-600" : "text-red-600"
                    }`}
                  >
                    {rt.points_delta >= 0 ? `+${rt.points_delta}` : rt.points_delta}
                  </span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <MessageSquareWarning className="h-4 w-4 text-amber-600" />
              Submit Feedback or Complaint
            </h2>
            <form onSubmit={handleComplaint} className="mt-3 space-y-2">
              <input
                required
                value={compSubject}
                onChange={(e) => setCompSubject(e.target.value)}
                placeholder="Subject"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <textarea
                required
                value={compDesc}
                onChange={(e) => setCompDesc(e.target.value)}
                placeholder="Describe your issue or suggestion..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <Button type="submit" size="sm" variant="secondary">
                Send to Admin
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
