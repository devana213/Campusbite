import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getCurrentUser,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { getDemoState, withStoreLock } from "@/lib/store";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Profile } from "@/types/database";

const loginSchema = z.object({
  action: z.enum(["login", "register", "demo_switch"]),
  email: z.string().email().optional(),
  password: z.string().min(4).optional(),
  full_name: z.string().min(2).optional(),
  role: z
    .enum(["student", "delivery_partner", "seller"])
    .optional()
    .default("student"),
  phone: z.string().optional(),
  roll_number: z.string().optional(),
  hostel_block: z.string().optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  const state = await getDemoState();

  const demoAccounts = state.profiles.map((p) => ({
    id: p.id,
    email: p.email,
    full_name: p.full_name,
    role: p.role,
    hostel_block: p.hostel_block,
  }));

  if (!user) {
    return NextResponse.json({
      user: null,
      demoAccounts,
      notifications: [],
      addresses: [],
      mode: isSupabaseConfigured() ? "supabase" : "demo",
    });
  }

  const notifications = state.notifications
    .filter((n) => n.user_id === user.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const addresses = state.user_addresses.filter((a) => a.user_id === user.id);
  const deliveryPartner = state.delivery_partners.find(
    (dp) => dp.profile_id === user.id
  );
  const sellerProfile = state.sellers.find((s) => s.profile_id === user.id);

  return NextResponse.json({
    user,
    deliveryPartner: deliveryPartner || null,
    sellerProfile: sellerProfile || null,
    notifications,
    addresses,
    demoAccounts,
    mode: isSupabaseConfigured() ? "supabase" : "demo",
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid auth payload" },
        { status: 400 }
      );
    }

    const { action, email, password, full_name, role, phone, roll_number, hostel_block } =
      parsed.data;

    if (isSupabaseConfigured() && action !== "demo_switch") {
      const supabase = await createSupabaseServerClient();
      if (action === "login" && email && password) {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) {
          return NextResponse.json({ error: error.message }, { status: 401 });
        }
        const user = await getCurrentUser();
        return NextResponse.json({ user });
      }
      if (action === "register" && email && password && full_name) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name, role } },
        });
        if (error) {
          return NextResponse.json({ error: error.message }, { status: 400 });
        }
        if (data.user) {
          await supabase.from("profiles").insert({
            auth_user_id: data.user.id,
            email,
            full_name,
            role,
            phone,
            roll_number,
            hostel_block,
            is_verified: role === "student",
            is_demo: false,
          });
        }
        const user = await getCurrentUser();
        return NextResponse.json({ user }, { status: 201 });
      }
    }

    // Demo / Local Mode Auth
    let profile: Profile | null = null;

    if (action === "demo_switch") {
      if (!email) {
        return NextResponse.json({ error: "Demo email required" }, { status: 400 });
      }
      const state = await getDemoState();
      profile = state.profiles.find((p) => p.email === email) || null;
      if (!profile) {
        return NextResponse.json({ error: "Demo account not found" }, { status: 404 });
      }
    } else if (action === "login") {
      if (!email || !password) {
        return NextResponse.json(
          { error: "Email and password are required" },
          { status: 400 }
        );
      }
      const state = await getDemoState();
      const found = state.profiles.find(
        (p) => p.email.toLowerCase() === email.toLowerCase()
      );
      if (!found || state.passwords[found.email] !== password) {
        return NextResponse.json(
          { error: "Invalid email or password" },
          { status: 401 }
        );
      }
      if (found.is_suspended) {
        return NextResponse.json(
          { error: "This account has been suspended by an administrator" },
          { status: 403 }
        );
      }
      profile = found;
    } else if (action === "register") {
      if (!email || !password || !full_name) {
        return NextResponse.json(
          { error: "Name, email, and password are required" },
          { status: 400 }
        );
      }

      profile = await withStoreLock(async (state) => {
        const exists = state.profiles.some(
          (p) => p.email.toLowerCase() === email.toLowerCase()
        );
        if (exists) {
          throw new Error("An account with this email already exists");
        }
        const newId = crypto.randomUUID();
        const created: Profile = {
          id: newId,
          email: email.toLowerCase(),
          full_name,
          role: role || "student",
          phone,
          roll_number,
          hostel_block,
          reward_points: 25,
          is_verified: role === "student",
          is_suspended: false,
          is_demo: false,
          created_at: new Date().toISOString(),
        };
        state.profiles.push(created);
        state.passwords[created.email] = password;

        if (created.role === "delivery_partner") {
          state.delivery_partners.push({
            id: crypto.randomUUID(),
            profile_id: newId,
            full_name,
            is_online: false,
            is_verified: true, // Auto-eligible in demo; admin can verify/unverify
            total_earnings: 0,
            total_deliveries: 0,
            points: 0,
            streak_days: 0,
            level: "bronze",
            badges: ["New Runner"],
          });
        }

        state.reward_transactions.push({
          id: crypto.randomUUID(),
          user_id: newId,
          points_delta: 25,
          reason: "Welcome CampusBite Signup Bonus",
          created_at: new Date().toISOString(),
        });

        return created;
      });
    }

    if (!profile) {
      return NextResponse.json({ error: "Authentication failed" }, { status: 401 });
    }

    const token = signSessionToken(profile.id, profile.role);
    const res = NextResponse.json(
      { user: profile },
      { status: action === "register" ? 201 : 200 }
    );
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Auth error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE() {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createSupabaseServerClient();
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}
