"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AppNotification,
  DeliveryPartner,
  FoodItem,
  Profile,
  Seller,
  UserAddress,
  UserRole,
} from "@/types/database";
import { RealtimeEvent } from "@/lib/realtime-bus";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

export interface CartItem {
  foodItem: FoodItem;
  quantity: number;
}

interface DemoAccountSummary {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  hostel_block?: string;
}

interface ToastMessage {
  id: string;
  type: "success" | "error" | "info";
  text: string;
}

interface AppContextValue {
  user: Profile | null;
  deliveryPartner: DeliveryPartner | null;
  sellerProfile: Seller | null;
  notifications: AppNotification[];
  addresses: UserAddress[];
  demoAccounts: DemoAccountSummary[];
  mode: "demo" | "supabase";
  loadingSession: boolean;
  cart: CartItem[];
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  refreshSession: () => Promise<void>;
  demoSwitch: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  addToCart: (item: FoodItem) => void;
  updateCartQty: (foodItemId: string, qty: number) => void;
  clearCart: () => void;
  markNotificationsRead: () => Promise<void>;
  toast: {
    success: (text: string) => void;
    error: (text: string) => void;
    info: (text: string) => void;
  };
  subscribeRealtime: (
    listener: (event: RealtimeEvent) => void
  ) => () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [deliveryPartner, setDeliveryPartner] =
    useState<DeliveryPartner | null>(null);
  const [sellerProfile, setSellerProfile] = useState<Seller | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccountSummary[]>([]);
  const [mode, setMode] = useState<"demo" | "supabase">("demo");
  const [loadingSession, setLoadingSession] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const listenersRef = useRef<Set<(event: RealtimeEvent) => void>>(new Set());

  const pushToast = useCallback(
    (type: ToastMessage["type"], text: string) => {
      const id = Math.random().toString(36).slice(2);
      setToasts((prev) => [...prev, { id, type, text }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const toast = {
    success: (text: string) => pushToast("success", text),
    error: (text: string) => pushToast("error", text),
    info: (text: string) => pushToast("info", text),
  };

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setUser(data.user || null);
      setDeliveryPartner(data.deliveryPartner || null);
      setSellerProfile(data.sellerProfile || null);
      setNotifications(data.notifications || []);
      setAddresses(data.addresses || []);
      setDemoAccounts(data.demoAccounts || []);
      setMode(data.mode || "demo");
    } finally {
      setLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  // Connect to live SSE realtime stream
  useEffect(() => {
    const es = new EventSource("/api/realtime");
    es.onmessage = (msg) => {
      try {
        const event = JSON.parse(msg.data) as RealtimeEvent;
        if (event.channel === "notifications") {
          refreshSession();
        }
        listenersRef.current.forEach((fn) => fn(event));
      } catch {
        // ignore keepalive parse
      }
    };
    return () => {
      es.close();
    };
  }, [refreshSession]);

  const subscribeRealtime = useCallback(
    (listener: (event: RealtimeEvent) => void) => {
      listenersRef.current.add(listener);
      return () => {
        listenersRef.current.delete(listener);
      };
    },
    []
  );

  const demoSwitch = async (email: string) => {
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "demo_switch", email }),
    });
    const data = await res.json();
    if (!res.ok) {
      pushToast("error", data.error || "Could not switch account");
      return;
    }
    await refreshSession();
    setAuthModalOpen(false);
    pushToast("success", `Signed in as ${data.user.full_name} (${data.user.role})`);
  };

  const logout = async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    setUser(null);
    setDeliveryPartner(null);
    setSellerProfile(null);
    setNotifications([]);
    pushToast("info", "Signed out of CampusBite");
  };

  const addToCart = (foodItem: FoodItem) => {
    if (!foodItem.is_available || foodItem.stock_qty <= 0) {
      pushToast("error", `${foodItem.name} is currently sold out`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.foodItem.id === foodItem.id);
      if (existing) {
        if (existing.quantity >= foodItem.stock_qty) {
          pushToast("error", `Only ${foodItem.stock_qty} available in stock`);
          return prev;
        }
        return prev.map((c) =>
          c.foodItem.id === foodItem.id
            ? { ...c, foodItem, quantity: c.quantity + 1 }
            : c
        );
      }
      return [...prev, { foodItem, quantity: 1 }];
    });
    pushToast("success", `Added ${foodItem.name} to cart`);
  };

  const updateCartQty = (foodItemId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((c) => c.foodItem.id !== foodItemId));
      return;
    }
    setCart((prev) =>
      prev.map((c) =>
        c.foodItem.id === foodItemId
          ? { ...c, quantity: Math.min(qty, c.foodItem.stock_qty) }
          : c
      )
    );
  };

  const clearCart = () => setCart([]);

  const markNotificationsRead = async () => {
    await fetch("/api/student/extras", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark_notifications_read" }),
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  return (
    <AppContext.Provider
      value={{
        user,
        deliveryPartner,
        sellerProfile,
        notifications,
        addresses,
        demoAccounts,
        mode,
        loadingSession,
        cart,
        authModalOpen,
        setAuthModalOpen,
        refreshSession,
        demoSwitch,
        logout,
        addToCart,
        updateCartQty,
        clearCart,
        markNotificationsRead,
        toast,
        subscribeRealtime,
      }}
    >
      {children}

      {/* Toast Stack */}
      <div className="fixed right-4 bottom-20 z-50 flex max-w-sm flex-col gap-2 md:bottom-6">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-lg backdrop-blur-md transition-all ${
              t.type === "success"
                ? "border-emerald-200 bg-emerald-50/95 text-emerald-900"
                : t.type === "error"
                ? "border-red-200 bg-red-50/95 text-red-900"
                : "border-slate-200 bg-white/95 text-slate-800"
            }`}
          >
            {t.type === "success" && (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            )}
            {t.type === "error" && (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            )}
            {t.type === "info" && (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6B00]" />
            )}
            <span className="flex-1">{t.text}</span>
            <button
              onClick={() =>
                setToasts((prev) => prev.filter((item) => item.id !== t.id))
              }
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
