"use client";

import React, { useState } from "react";
import { X, ShieldCheck, Bike, Store, GraduationCap, UserCog } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Badge, Button } from "@/components/ui/primitives";

export function AuthModal() {
  const {
    authModalOpen,
    setAuthModalOpen,
    demoAccounts,
    demoSwitch,
    refreshSession,
    toast,
  } = useApp();

  const [tab, setTab] = useState<"demo" | "login" | "register">("demo");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"student" | "delivery_partner" | "seller">(
    "student"
  );
  const [rollNumber, setRollNumber] = useState("");
  const [hostelBlock, setHostelBlock] = useState("Agasthya Bhavanam");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          tab === "login"
            ? { action: "login", email, password }
            : {
                action: "register",
                email,
                password,
                full_name: fullName,
                role,
                roll_number: rollNumber,
                hostel_block: hostelBlock,
                phone,
              }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Authentication failed");
        return;
      }
      await refreshSession();
      setAuthModalOpen(false);
      toast.success(
        tab === "login"
          ? `Welcome back, ${data.user.full_name}!`
          : `Account created for ${data.user.full_name}!`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const roleIcon = (r: string) => {
    if (r === "delivery_partner") return <Bike className="h-4 w-4 text-orange-600" />;
    if (r === "canteen_admin" || r === "seller")
      return <Store className="h-4 w-4 text-emerald-600" />;
    if (r === "super_admin")
      return <ShieldCheck className="h-4 w-4 text-violet-600" />;
    return <GraduationCap className="h-4 w-4 text-blue-600" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Sign in to CampusBite
            </h2>
            <p className="text-xs text-slate-500">
              Amrita Vishwa Vidyapeetham, Coimbatore • Ettimadai
            </p>
          </div>
          <button
            onClick={() => setAuthModalOpen(false)}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab("demo")}
            className={`rounded-xl py-2 text-xs font-semibold transition ${
              tab === "demo"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600"
            }`}
          >
            Demo Switch
          </button>
          <button
            type="button"
            onClick={() => setTab("login")}
            className={`rounded-xl py-2 text-xs font-semibold transition ${
              tab === "login"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600"
            }`}
          >
            Email Login
          </button>
          <button
            type="button"
            onClick={() => setTab("register")}
            className={`rounded-xl py-2 text-xs font-semibold transition ${
              tab === "register"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600"
            }`}
          >
            Register
          </button>
        </div>

        {tab === "demo" && (
          <div className="mt-4 space-y-2.5">
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <strong>Demo Role Switcher:</strong> Switch between Student, Delivery
              Partners, Canteen Admin, Sellers &amp; Super Admin to test every
              workflow. Password for email login:{" "}
              <code className="font-mono font-semibold">CampusBite@2026</code>
            </div>
            <div className="grid gap-2">
              {demoAccounts.map((acc) => (
                <button
                  key={acc.id}
                  onClick={() => demoSwitch(acc.email)}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 p-3 text-left transition hover:border-orange-300 hover:bg-orange-50/50 cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100">
                      {roleIcon(acc.role)}
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {acc.full_name}
                      </div>
                      <div className="text-xs text-slate-500">{acc.email}</div>
                    </div>
                  </div>
                  <Badge variant="orange">{acc.role.replace("_", " ")}</Badge>
                </button>
              ))}
            </div>
          </div>
        )}

        {(tab === "login" || tab === "register") && (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            {tab === "register" && (
              <>
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Full Name
                  </label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Divya Sharma"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-orange-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700">
                      Account Role
                    </label>
                    <select
                      value={role}
                      onChange={(e) =>
                        setRole(
                          e.target.value as
                            | "student"
                            | "delivery_partner"
                            | "seller"
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-orange-500"
                    >
                      <option value="student">Student</option>
                      <option value="delivery_partner">
                        Student Delivery Partner
                      </option>
                      <option value="seller">Hostel / Night Seller</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700">
                      Hostel / Block
                    </label>
                    <input
                      value={hostelBlock}
                      onChange={(e) => setHostelBlock(e.target.value)}
                      placeholder="Agasthya Bhavanam"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-orange-500"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700">
                      Roll Number (Optional)
                    </label>
                    <input
                      value={rollNumber}
                      onChange={(e) => setRollNumber(e.target.value)}
                      placeholder="CB.EN.U4CSE..."
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-orange-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700">
                      Phone
                    </label>
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98..."
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-orange-500"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="text-xs font-semibold text-slate-700">
                Campus Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@cb.amrita.edu"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">
                Password
              </label>
              <input
                type="password"
                required
                minLength={4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 4 characters"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-orange-500"
              />
            </div>

            <Button
              type="submit"
              disabled={submitting}
              className="w-full"
              size="lg"
            >
              <UserCog className="h-4 w-4" />
              {submitting
                ? "Please wait..."
                : tab === "login"
                ? "Sign In"
                : "Create CampusBite Account"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
