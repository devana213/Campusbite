import { NextResponse } from "next/server";
import { isGoogleMapsConfigured, isSupabaseConfigured } from "@/lib/env";

export async function GET() {
  return NextResponse.json({
    ok: true,
    mode: isSupabaseConfigured() ? "supabase" : "demo",
    googleMapsConfigured: isGoogleMapsConfigured(),
    timestamp: new Date().toISOString(),
  });
}
