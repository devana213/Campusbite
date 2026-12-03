import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { isGoogleMapsConfigured } from "@/lib/env";
import { getDemoState, withStoreLock } from "@/lib/store";

const placeSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(2),
  category: z.enum([
    "canteen",
    "hostel",
    "academic",
    "shop",
    "festival_stall",
    "pickup_point",
  ]),
  latitude: z.number().min(8).max(15),
  longitude: z.number().min(74).max(82),
  description: z.string().default(""),
  verified: z.boolean().default(false),
  operating_status: z
    .enum(["open", "closed", "busy", "scheduled"])
    .default("open"),
});

export async function GET() {
  const state = await getDemoState();
  const activeSellers = state.sellers.filter(
    (s) => s.is_verified && s.is_open && s.is_accepting_orders
  );
  return NextResponse.json({
    places: state.campus_places,
    activeSellers,
    googleMapsConfigured: isGoogleMapsConfigured(),
  });
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAuth(["super_admin"]);
  if (errorResponse || !user) {
    return NextResponse.json(
      { error: errorResponse?.error || "Forbidden" },
      { status: errorResponse?.status || 403 }
    );
  }

  try {
    const body = await req.json();

    // CSV bulk import for campus coordinates: name,category,lat,lng,description,verified
    if (body?.action === "import_csv" && typeof body.csv === "string") {
      const lines = body.csv
        .split(/\r?\n/)
        .map((l: string) => l.trim())
        .filter(Boolean);
      const report = await withStoreLock(async (state) => {
        let imported = 0;
        const errors: string[] = [];
        for (const [idx, line] of lines.entries()) {
          if (idx === 0 && line.toLowerCase().startsWith("name,")) continue;
          const [name, category, latStr, lngStr, description = "", verifiedStr = "false"] =
            line.split(",").map((c: string) => c.trim());
          const parsedRow = placeSchema.safeParse({
            name,
            category,
            latitude: Number(latStr),
            longitude: Number(lngStr),
            description,
            verified: verifiedStr === "true",
          });
          if (!parsedRow.success) {
            errors.push(`Row ${idx + 1}: ${parsedRow.error.issues[0]?.message}`);
            continue;
          }
          state.campus_places.push({
            id: crypto.randomUUID(),
            ...parsedRow.data,
            is_demo: !parsedRow.data.verified,
          });
          imported += 1;
        }
        state.audit_log.unshift({
          id: crypto.randomUUID(),
          actor_id: user.id,
          actor_email: user.email,
          action: "import_campus_places_csv",
          target_type: "campus_places",
          details: { imported, errorCount: errors.length },
          created_at: new Date().toISOString(),
        });
        return { imported, errors };
      });
      return NextResponse.json(report, { status: 201 });
    }

    const parsed = placeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid location data" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const place = await withStoreLock(async (state) => {
      if (input.id) {
        const existing = state.campus_places.find((p) => p.id === input.id);
        if (!existing) throw new Error("Campus place not found");
        Object.assign(existing, {
          name: input.name,
          category: input.category,
          latitude: input.latitude,
          longitude: input.longitude,
          description: input.description,
          verified: input.verified,
          operating_status: input.operating_status,
          is_demo: !input.verified,
        });
        return existing;
      }

      const created = {
        id: crypto.randomUUID(),
        name: input.name,
        category: input.category,
        latitude: input.latitude,
        longitude: input.longitude,
        description: input.description,
        verified: input.verified,
        operating_status: input.operating_status,
        is_demo: !input.verified,
      };
      state.campus_places.push(created);
      return created;
    });

    return NextResponse.json({ place });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save place";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
