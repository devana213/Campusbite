import crypto from "crypto";
import { cookies } from "next/headers";
import { getSessionSecret, isSupabaseConfigured } from "@/lib/env";
import { getDemoState } from "@/lib/store";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Profile, UserRole } from "@/types/database";

export const SESSION_COOKIE_NAME = "campusbite_session";

interface TokenPayload {
  profileId: string;
  role: UserRole;
  exp: number;
}

export function signSessionToken(profileId: string, role: UserRole): string {
  const payload: TokenPayload = {
    profileId,
    role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  try {
    const [data, sig] = token.split(".");
    if (!data || !sig) return null;
    const expectedSig = crypto
      .createHmac("sha256", getSessionSecret())
      .update(data)
      .digest("base64url");
    if (sig !== expectedSig) return null;
    const decoded = JSON.parse(
      Buffer.from(data, "base64url").toString("utf-8")
    ) as TokenPayload;
    if (decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<Profile | null> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return null;
      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
        .eq("auth_user_id", user.id)
        .single();
      if (!profile || profile.is_suspended) return null;
      return profile as Profile;
    } catch {
      return null;
    }
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const state = await getDemoState();
  const profile = state.profiles.find((p) => p.id === payload.profileId);
  if (!profile || profile.is_suspended) return null;
  return profile;
}

export async function requireAuth(allowedRoles?: UserRole[]): Promise<{
  user: Profile | null;
  errorResponse?: { error: string; status: number };
}> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      user: null,
      errorResponse: { error: "Authentication required", status: 401 },
    };
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      user: null,
      errorResponse: {
        error: `Forbidden: requires role ${allowedRoles.join(" or ")}`,
        status: 403,
      },
    };
  }
  return { user };
}
