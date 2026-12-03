"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Shield,
  Users,
  Store,
  Bike,
  MapPin,
  PartyPopper,
  MessageSquareWarning,
  Settings,
  CheckCircle2,
  Ban,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { formatINR } from "@/lib/utils";
import {
  AuditLogEntry,
  CampusPlace,
  Complaint,
  DeliveryPartner,
  FeatureFlag,
  Festival,
  Incident,
  Order,
  PlatformSettings,
  Profile,
  Seller,
} from "@/types/database";

export function AdminClient() {
  const { user, demoSwitch, setAuthModalOpen, toast } = useApp();
  const [tab, setTab] = useState<
    "overview" | "flags" | "users" | "places" | "complaints" | "audit" | "settings"
  >("overview");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [partners, setPartners] = useState<DeliveryPartner[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [festivals, setFestivals] = useState<Festival[]>([]);
  const [places, setPlaces] = useState<CampusPlace[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [featureFlags, setFeatureFlags] = useState<FeatureFlag[]>([]);
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [analytics, setAnalytics] = useState<{
    total_students: number;
    total_orders: number;
    total_revenue: number;
    active_deliveries: number;
    verified_places: number;
  } | null>(null);

  // Add/Verify Place Form
  const [placeName, setPlaceName] = useState("");
  const [placeCat, setPlaceCat] = useState("pickup_point");
  const [placeLat, setPlaceLat] = useState("10.9030");
  const [placeLng, setPlaceLng] = useState("76.9008");
  const [placeVerified, setPlaceVerified] = useState(true);

  const loadAdmin = useCallback(async () => {
    if (!user || user.role !== "super_admin") return;
    const res = await fetch("/api/admin", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setProfiles(data.profiles || []);
      setSellers(data.sellers || []);
      setPartners(data.delivery_partners || []);
      setOrders(data.orders || []);
      setFestivals(data.festivals || []);
      setPlaces(data.campus_places || []);
      setComplaints(data.complaints || []);
      setFeatureFlags(data.feature_flags || []);
      setAuditLog(data.audit_log || []);
      setIncidents(data.incidents || []);
      setSettings(data.platform_settings || null);
      setAnalytics(data.analytics || null);
    }
  }, [user]);

  useEffect(() => {
    void Promise.resolve().then(() => loadAdmin());
  }, [loadAdmin]);

  const callAdmin = async (body: Record<string, unknown>) => {
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Admin action failed");
      return false;
    }
    toast.success("Platform state updated");
    loadAdmin();
    return true;
  };

  const handleSavePlace = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/map", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: placeName,
        category: placeCat,
        latitude: Number(placeLat),
        longitude: Number(placeLng),
        description: "Administrator added campus location",
        verified: placeVerified,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Could not save location");
      return;
    }
    toast.success(`Saved location ${data.place.name}`);
    setPlaceName("");
    loadAdmin();
  };

  const handleVerifyExistingPlace = async (place: CampusPlace) => {
    const res = await fetch("/api/map", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...place,
        verified: !place.verified,
      }),
    });
    if (res.ok) {
      toast.success(
        `${place.name} marked ${!place.verified ? "Admin Verified" : "Demo"}`
      );
      loadAdmin();
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    await callAdmin({
      action: "update_settings",
      base_delivery_fee: Number(settings.base_delivery_fee),
      peak_hour_bonus: Number(settings.peak_hour_bonus),
      batch_bonus_per_order: Number(settings.batch_bonus_per_order),
      convenience_fee: Number(settings.convenience_fee),
      delivery_points_per_order: Number(settings.delivery_points_per_order),
      student_points_per_100: Number(settings.student_points_per_100),
      peak_hours_label: settings.peak_hours_label,
    });
  };

  if (!user || user.role !== "super_admin") {
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <Shield className="mx-auto h-12 w-12 text-violet-600" />
        <h1 className="mt-3 text-xl font-extrabold text-slate-900">
          Super Admin Control Center
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Verify sellers &amp; delivery partners, activate campus festivals,
          verify satellite coordinates, resolve complaints, and configure
          rewards.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button onClick={() => demoSwitch("super.admin@cb.amrita.edu")}>
            Demo: Super Admin Login
          </Button>
          <Button variant="outline" onClick={() => setAuthModalOpen(true)}>
            Switch Account
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Badge variant="blue">Super Admin</Badge>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
            CampusBite Platform Governance
          </h1>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["overview", "Overview & Orders"],
              ["flags", "Feature Flags"],
              ["users", "Sellers, Partners & Users"],
              ["places", "Campus Locations"],
              ["complaints", "Complaints & Incidents"],
              ["audit", "Audit Log"],
              ["settings", "Rewards & Fees"],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              size="sm"
              variant={tab === key ? "primary" : "outline"}
              onClick={() => setTab(key)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      {analytics && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Card className="p-4">
            <div className="text-xs text-slate-500">Students</div>
            <div className="mt-1 text-2xl font-extrabold">
              {analytics.total_students}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Total Orders</div>
            <div className="mt-1 text-2xl font-extrabold">
              {analytics.total_orders}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Gross Volume (Demo)</div>
            <div className="mt-1 text-2xl font-extrabold text-[#FF6B00]">
              {formatINR(analytics.total_revenue)}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Active Deliveries</div>
            <div className="mt-1 text-2xl font-extrabold text-emerald-600">
              {analytics.active_deliveries}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Verified Places</div>
            <div className="mt-1 text-2xl font-extrabold">
              {analytics.verified_places}/{places.length}
            </div>
          </Card>
        </div>
      )}

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="p-5 lg:col-span-8">
            <h2 className="text-base font-extrabold text-slate-900">
              All Platform Canteen Orders ({orders.length})
            </h2>
            <div className="mt-3 space-y-2 max-h-[420px] overflow-y-auto">
              {orders.map((o) => (
                <div
                  key={o.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-900">
                      {o.order_number}
                    </span>{" "}
                    • {o.student_name} • {o.ordering_mode.replace("_", " ")}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{formatINR(o.total_amount)}</span>
                    <Badge variant="orange">{o.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 lg:col-span-4">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <PartyPopper className="h-4 w-4 text-violet-600" />
              Festival Marketplaces
            </h2>
            <div className="mt-3 space-y-3">
              {festivals.map((f) => (
                <div
                  key={f.id}
                  className="rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    <span>{f.name}</span>
                    <Badge variant={f.is_active ? "green" : "default"}>
                      {f.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-slate-500">{f.description}</p>
                  <Button
                    size="sm"
                    variant={f.is_active ? "outline" : "primary"}
                    className="mt-2 w-full"
                    onClick={() =>
                      callAdmin({
                        action: "toggle_festival",
                        festival_id: f.id,
                        is_active: !f.is_active,
                      })
                    }
                  >
                    {f.is_active ? "Deactivate Festival" : "Activate Festival"}
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "users" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <Store className="h-4 w-4 text-emerald-600" />
              Verify Hostel, Night &amp; Festival Sellers
            </h2>
            <div className="mt-3 space-y-2.5">
              {sellers.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900">{s.shop_name}</div>
                    <div className="text-slate-500">
                      {s.seller_type} • {s.campus_place_name}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant={s.is_verified ? "outline" : "primary"}
                    onClick={() =>
                      callAdmin({
                        action: "verify_seller",
                        seller_id: s.id,
                        is_verified: !s.is_verified,
                      })
                    }
                  >
                    {s.is_verified ? "Verified ✓" : "Verify Seller"}
                  </Button>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <Bike className="h-4 w-4 text-[#FF6B00]" />
              Verify Student Delivery Partners
            </h2>
            <div className="mt-3 space-y-2.5">
              {partners.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      {p.full_name}
                    </div>
                    <div className="text-slate-500">
                      {p.total_deliveries} trips • {p.points} pts •{" "}
                      {formatINR(p.total_earnings)}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant={p.is_verified ? "outline" : "primary"}
                    onClick={() =>
                      callAdmin({
                        action: "verify_partner",
                        partner_id: p.id,
                        is_verified: !p.is_verified,
                      })
                    }
                  >
                    {p.is_verified ? "Verified ✓" : "Verify Partner"}
                  </Button>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 lg:col-span-2">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <Users className="h-4 w-4 text-blue-600" />
              All User Accounts ({profiles.length})
            </h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {profiles.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      {u.full_name}
                    </div>
                    <div className="text-slate-500">
                      {u.email} • {u.role}
                    </div>
                  </div>
                  {u.role !== "super_admin" && (
                    <Button
                      size="sm"
                      variant={u.is_suspended ? "secondary" : "outline"}
                      onClick={() =>
                        callAdmin({
                          action: "toggle_suspend_user",
                          profile_id: u.id,
                          is_suspended: !u.is_suspended,
                        })
                      }
                    >
                      <Ban className="h-3.5 w-3.5" />
                      {u.is_suspended ? "Unsuspend" : "Suspend"}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "places" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="p-5 lg:col-span-7">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <MapPin className="h-4 w-4 text-[#FF6B00]" />
              Campus Locations Database
            </h2>
            <p className="text-xs text-slate-500">
              Demo coordinates remain labelled &ldquo;Demo Location&rdquo; until
              verified by an administrator.
            </p>
            <div className="mt-3 space-y-2">
              {places.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900">{p.name}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {p.category} • {p.latitude.toFixed(5)},{" "}
                      {p.longitude.toFixed(5)}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant={p.verified ? "secondary" : "outline"}
                    onClick={() => handleVerifyExistingPlace(p)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {p.verified ? "Verified" : "Mark Verified"}
                  </Button>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 lg:col-span-5">
            <h3 className="text-base font-bold text-slate-900">
              Add Verified Campus Coordinate
            </h3>
            <form onSubmit={handleSavePlace} className="mt-3 space-y-2.5">
              <input
                required
                value={placeName}
                onChange={(e) => setPlaceName(e.target.value)}
                placeholder="Building / Hostel / Pickup name"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <select
                value={placeCat}
                onChange={(e) => setPlaceCat(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="canteen">Canteen</option>
                <option value="hostel">Hostel</option>
                <option value="academic">Academic Building</option>
                <option value="shop">Shop</option>
                <option value="festival_stall">Festival Stall</option>
                <option value="pickup_point">Pickup Point</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.000001"
                  required
                  value={placeLat}
                  onChange={(e) => setPlaceLat(e.target.value)}
                  placeholder="Latitude"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  step="0.000001"
                  required
                  value={placeLng}
                  onChange={(e) => setPlaceLng(e.target.value)}
                  placeholder="Longitude"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={placeVerified}
                  onChange={(e) => setPlaceVerified(e.target.checked)}
                />
                Verified official Ettimadai campus coordinate
              </label>
              <Button type="submit" size="sm" className="w-full">
                Save Campus Location
              </Button>
            </form>
          </Card>
        </div>
      )}

      {tab === "flags" && (
        <Card className="p-5">
          <h2 className="text-base font-extrabold text-slate-900">
            Module Feature-Flag Switchboard
          </h2>
          <p className="text-xs text-slate-500">
            Super Admin can enable or disable any CampusBite module in real time.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {featureFlags.map((f) => (
              <div
                key={f.key}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3.5 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900">{f.label}</div>
                  <div className="text-slate-500">{f.description}</div>
                </div>
                <Button
                  size="sm"
                  variant={f.enabled ? "primary" : "outline"}
                  onClick={() =>
                    callAdmin({
                      action: "toggle_feature_flag",
                      key: f.key,
                      enabled: !f.enabled,
                    })
                  }
                >
                  {f.enabled ? "ON" : "OFF"}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === "audit" && (
        <Card className="p-5">
          <h2 className="text-base font-extrabold text-slate-900">
            Platform Audit Log ({auditLog.length})
          </h2>
          <div className="mt-3 space-y-2 max-h-[420px] overflow-y-auto">
            {auditLog.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-slate-900">
                    {entry.action}
                  </span>{" "}
                  • {entry.target_type} ({entry.actor_email || "system"})
                </div>
                <span className="text-[11px] text-slate-500">
                  {new Date(entry.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === "complaints" && (
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-base font-extrabold text-slate-900">
              Tampering &amp; Safety Incidents ({incidents.length})
            </h2>
            <div className="mt-3 space-y-2.5">
              {incidents.length === 0 ? (
                <p className="text-xs text-slate-400">No tampering incidents reported.</p>
              ) : (
                incidents.map((inc) => (
                  <div
                    key={inc.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/40 p-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-red-900">
                        Partner: {inc.partner_name} • Reported by {inc.reporter_name}
                      </div>
                      <div className="text-slate-700">{inc.reason}</div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="red">{inc.status}</Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          callAdmin({
                            action: "review_incident",
                            incident_id: inc.id,
                            status: "forwarded_to_college",
                          })
                        }
                      >
                        Forward to College
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          callAdmin({
                            action: "review_incident",
                            incident_id: inc.id,
                            status: "resolved",
                            unsuspend_partner: true,
                          })
                        }
                      >
                        Resolve &amp; Unsuspend
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
          <Card className="p-5">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
            <MessageSquareWarning className="h-4 w-4 text-red-600" />
            Student Complaints &amp; Support Tickets
          </h2>
          <div className="mt-3 space-y-2.5">
            {complaints.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900">
                    {c.subject} ({c.reporter_name})
                  </div>
                  <div className="text-slate-600">{c.description}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={c.status === "resolved" ? "green" : "amber"}>
                    {c.status}
                  </Badge>
                  {c.status !== "resolved" && (
                    <Button
                      size="sm"
                      onClick={() =>
                        callAdmin({
                          action: "resolve_complaint",
                          complaint_id: c.id,
                          status: "resolved",
                          resolution_note: "Resolved by CampusBite Admin",
                        })
                      }
                    >
                      Mark Resolved
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
        </div>
      )}

      {tab === "settings" && settings && (
        <Card className="max-w-xl p-5">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
            <Settings className="h-4 w-4 text-[#FF6B00]" />
            Reward &amp; Delivery Economics Settings
          </h2>
          <form onSubmit={handleSaveSettings} className="mt-4 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700">
                  Base Delivery Fee (₹)
                </label>
                <input
                  type="number"
                  value={settings.base_delivery_fee}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      base_delivery_fee: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">
                  Peak Hour Bonus (₹)
                </label>
                <input
                  type="number"
                  value={settings.peak_hour_bonus}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      peak_hour_bonus: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">
                  Batch Bonus / Order (₹)
                </label>
                <input
                  type="number"
                  value={settings.batch_bonus_per_order}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      batch_bonus_per_order: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">
                  Convenience Fee (₹)
                </label>
                <input
                  type="number"
                  value={settings.convenience_fee}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      convenience_fee: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
            </div>
            <div>
              <label className="font-semibold text-slate-700">
                Peak Hours Schedule Label
              </label>
              <input
                value={settings.peak_hours_label}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    peak_hours_label: e.target.value,
                  })
                }
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <Button type="submit">Save Economics Settings</Button>
          </form>
        </Card>
      )}
    </div>
  );
}
