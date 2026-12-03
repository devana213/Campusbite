"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Compass,
  ShoppingBag,
  MapPin,
  User,
  Bell,
  ShoppingCart,
  Flame,
  Bike,
  Store,
  Shield,
  Presentation,
  LogIn,
  CheckCheck,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { AuthModal } from "@/components/auth/AuthModal";
import { Badge, Button } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    user,
    notifications,
    cart,
    mode,
    setAuthModalOpen,
    markNotificationsRead,
  } = useApp();
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const cartCount = cart.reduce((sum, c) => sum + c.quantity, 0);

  const desktopNav = [
    { href: "/", label: "Home" },
    { href: "/canteen", label: "Canteen & QuickBite" },
    { href: "/explore", label: "Marketplace" },
    { href: "/map", label: "Satellite Map" },
    { href: "/orders", label: "Orders" },
    { href: "/presentation", label: "Survey & Pitch" },
  ];

  const bottomNav = [
    { href: "/", label: "Home", icon: Home },
    { href: "/explore", label: "Explore", icon: Compass },
    { href: "/orders", label: "Orders", icon: ShoppingBag },
    { href: "/map", label: "Campus Map", icon: MapPin },
    { href: "/profile", label: "Profile", icon: User },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-20 text-slate-900 md:pb-8">
      {/* Top Demo / Mode Transparency Bar */}
      {mode === "demo" && (
        <div className="border-b border-orange-200 bg-orange-50 px-4 py-1.5 text-center text-xs font-medium text-orange-900">
          <span className="font-bold">DEMO MODE</span> — Running with local
          sample data &amp; real-time simulation (Amrita Coimbatore, Ettimadai).
          Sample prices &amp; demo map markers are not official canteen data.
        </div>
      )}

      {/* Main Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FF6B00] text-white shadow-sm">
                <Flame className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-lg font-extrabold tracking-tight text-slate-900">
                    Campus<span className="text-[#FF6B00]">Bite</span>
                  </span>
                  <Badge variant="orange" className="hidden sm:inline-flex">
                    Ettimadai
                  </Badge>
                </div>
                <p className="hidden text-[11px] font-medium text-slate-500 sm:block">
                  Your Campus. Your Food. Your Earnings.
                </p>
              </div>
            </Link>
          </div>

          {/* Desktop Primary Nav */}
          <nav className="hidden items-center gap-1 lg:flex">
            {desktopNav.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-xl px-3 py-2 text-sm font-semibold transition",
                    active
                      ? "bg-orange-50 text-[#FF6B00]"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2">
            {/* Role Dashboards Quick Links */}
            <div className="hidden items-center gap-1.5 xl:flex">
              <Link href="/delivery">
                <Button variant="outline" size="sm">
                  <Bike className="h-3.5 w-3.5 text-[#FF6B00]" />
                  Delivery Hub
                </Button>
              </Link>
              <Link href="/seller">
                <Button variant="outline" size="sm">
                  <Store className="h-3.5 w-3.5 text-emerald-600" />
                  Seller / Canteen
                </Button>
              </Link>
              <Link href="/admin">
                <Button variant="outline" size="sm">
                  <Shield className="h-3.5 w-3.5 text-violet-600" />
                  Admin
                </Button>
              </Link>
            </div>

            <Link
              href="/presentation"
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              title="Hackathon Survey & Presentation"
            >
              <Presentation className="h-5 w-5" />
            </Link>

            {/* Cart Indicator */}
            <Link
              href="/canteen#cart"
              className="relative flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:border-orange-300"
            >
              <ShoppingCart className="h-4 w-4 text-[#FF6B00]" />
              <span className="hidden sm:inline">Cart</span>
              {cartCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#FF6B00] px-1 text-[11px] font-bold text-white">
                  {cartCount}
                </span>
              )}
            </Link>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:border-orange-300 cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-sm font-bold text-slate-900">
                      Live Notifications
                    </span>
                    {unreadCount > 0 && (
                      <button
                        onClick={markNotificationsRead}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF6B00] hover:underline cursor-pointer"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark read
                      </button>
                    )}
                  </div>
                  <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-400">
                        No notifications yet. Sign in to receive live updates.
                      </p>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <Link
                          key={n.id}
                          href={n.link || "/orders"}
                          onClick={() => setNotifOpen(false)}
                          className={cn(
                            "block rounded-xl border p-2.5 text-xs transition hover:bg-slate-50",
                            n.is_read
                              ? "border-slate-100 bg-white"
                              : "border-orange-200 bg-orange-50/50"
                          )}
                        >
                          <div className="font-semibold text-slate-900">
                            {n.title}
                          </div>
                          <div className="mt-0.5 text-slate-600">
                            {n.message}
                          </div>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Auth / Role Switcher Button */}
            <Button
              variant={user ? "secondary" : "primary"}
              size="sm"
              onClick={() => setAuthModalOpen(true)}
            >
              {user ? (
                <span className="flex items-center gap-1.5">
                  <span className="max-w-24 truncate">{user.full_name.split(" ")[0]}</span>
                  <span className="hidden rounded-md bg-white/80 px-1.5 py-0.5 text-[10px] uppercase text-orange-700 sm:inline">
                    {user.role.replace("_", " ")}
                  </span>
                </span>
              ) : (
                <>
                  <LogIn className="h-3.5 w-3.5" />
                  Sign In
                </>
              )}
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-5">{children}</main>

      {/* Mobile Bottom Navigation (5 Required Tabs) */}
      <nav className="fixed right-0 bottom-0 left-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden">
        <div className="grid grid-cols-5">
          {bottomNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold transition",
                  active ? "text-[#FF6B00]" : "text-slate-500"
                )}
              >
                <Icon className={cn("h-5 w-5", active && "stroke-[2.5px]")} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <AuthModal />
    </div>
  );
}
