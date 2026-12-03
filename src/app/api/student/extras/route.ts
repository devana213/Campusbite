import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { getDemoState, withStoreLock } from "@/lib/store";

const extrasSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("mark_notifications_read"),
  }),
  z.object({
    action: z.literal("add_address"),
    label: z.string().min(2),
    campus_place_id: z.string().min(1),
    room_details: z.string().default(""),
  }),
  z.object({
    action: z.literal("submit_review"),
    target_type: z.enum(["canteen", "seller", "food_item"]),
    target_id: z.string().min(1),
    order_id: z.string().optional(),
    rating: z.number().int().min(1).max(5),
    comment: z.string().min(2),
  }),
  z.object({
    action: z.literal("submit_complaint"),
    order_id: z.string().nullable().optional(),
    subject: z.string().min(3),
    description: z.string().min(5),
  }),
]);

export async function GET() {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse || !user) {
    return NextResponse.json(
      { error: errorResponse?.error || "Unauthorized" },
      { status: errorResponse?.status || 401 }
    );
  }

  const state = await getDemoState();
  return NextResponse.json({
    notifications: state.notifications.filter((n) => n.user_id === user.id),
    addresses: state.user_addresses.filter((a) => a.user_id === user.id),
    reward_transactions: state.reward_transactions.filter(
      (rt) => rt.user_id === user.id
    ),
    reviews: state.reviews.filter((r) => r.student_id === user.id),
    complaints: state.complaints.filter((c) => c.reporter_id === user.id),
  });
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse || !user) {
    return NextResponse.json(
      { error: errorResponse?.error || "Unauthorized" },
      { status: errorResponse?.status || 401 }
    );
  }

  try {
    const body = await req.json();
    const parsed = extrasSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payload" },
        { status: 400 }
      );
    }

    const payload = parsed.data;
    const result = await withStoreLock(async (state) => {
      if (payload.action === "mark_notifications_read") {
        for (const n of state.notifications) {
          if (n.user_id === user.id) n.is_read = true;
        }
        return { ok: true };
      }

      if (payload.action === "add_address") {
        const addr = {
          id: crypto.randomUUID(),
          user_id: user.id,
          label: payload.label,
          campus_place_id: payload.campus_place_id,
          room_details: payload.room_details,
          is_default:
            state.user_addresses.filter((a) => a.user_id === user.id).length ===
            0,
        };
        state.user_addresses.push(addr);
        return { address: addr };
      }

      if (payload.action === "submit_review") {
        const rev = {
          id: crypto.randomUUID(),
          student_id: user.id,
          student_name: user.full_name,
          target_type: payload.target_type,
          target_id: payload.target_id,
          order_id: payload.order_id,
          rating: payload.rating,
          comment: payload.comment,
          created_at: new Date().toISOString(),
        };
        state.reviews.unshift(rev);

        if (payload.target_type === "seller") {
          const s = state.sellers.find((sl) => sl.id === payload.target_id);
          if (s) {
            const totalScore = s.rating_avg * s.rating_count + payload.rating;
            s.rating_count += 1;
            s.rating_avg = Number((totalScore / s.rating_count).toFixed(2));
          }
        }
        return { review: rev };
      }

      if (payload.action === "submit_complaint") {
        const comp = {
          id: crypto.randomUUID(),
          reporter_id: user.id,
          reporter_name: user.full_name,
          order_id: payload.order_id || null,
          subject: payload.subject,
          description: payload.description,
          status: "open" as const,
          created_at: new Date().toISOString(),
        };
        state.complaints.unshift(comp);
        return { complaint: comp };
      }

      return null;
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Request failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
