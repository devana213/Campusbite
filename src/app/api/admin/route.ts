import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { getDemoState, withStoreLock } from "@/lib/store";

const adminActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("toggle_suspend_user"),
    profile_id: z.string().min(1),
    is_suspended: z.boolean(),
  }),
  z.object({
    action: z.literal("verify_seller"),
    seller_id: z.string().min(1),
    is_verified: z.boolean(),
  }),
  z.object({
    action: z.literal("verify_partner"),
    partner_id: z.string().min(1),
    is_verified: z.boolean(),
  }),
  z.object({
    action: z.literal("toggle_festival"),
    festival_id: z.string().min(1),
    is_active: z.boolean(),
  }),
  z.object({
    action: z.literal("resolve_complaint"),
    complaint_id: z.string().min(1),
    status: z.enum(["open", "investigating", "resolved"]),
    resolution_note: z.string().optional(),
  }),
  z.object({
    action: z.literal("toggle_feature_flag"),
    key: z.string().min(1),
    enabled: z.boolean(),
  }),
  z.object({
    action: z.literal("review_incident"),
    incident_id: z.string().min(1),
    status: z.enum(["open", "reviewing", "resolved", "forwarded_to_college"]),
    admin_notes: z.string().optional(),
    unsuspend_partner: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("update_settings"),
    base_delivery_fee: z.number().min(0),
    peak_hour_bonus: z.number().min(0),
    batch_bonus_per_order: z.number().min(0),
    convenience_fee: z.number().min(0),
    delivery_points_per_order: z.number().int().min(0),
    student_points_per_100: z.number().int().min(0),
    peak_hours_label: z.string().min(3),
  }),
]);

export async function GET() {
  const { errorResponse } = await requireAuth(["super_admin"]);
  if (errorResponse) {
    return NextResponse.json(
      { error: errorResponse.error },
      { status: errorResponse.status }
    );
  }

  const state = await getDemoState();
  const totalRevenue = state.orders
    .filter((o) => o.status !== "cancelled")
    .reduce((sum, o) => sum + o.total_amount, 0);

  return NextResponse.json({
    profiles: state.profiles,
    canteens: state.canteens,
    sellers: state.sellers,
    delivery_partners: state.delivery_partners,
    orders: state.orders,
    seller_orders: state.seller_orders,
    festivals: state.festivals,
    festival_stalls: state.festival_stalls,
    campus_places: state.campus_places,
    complaints: state.complaints,
    platform_settings: state.platform_settings,
    feature_flags: state.feature_flags,
    audit_log: state.audit_log.slice(0, 50),
    incidents: state.incidents,
    analytics: {
      total_students: state.profiles.filter((p) => p.role === "student").length,
      total_orders: state.orders.length + state.seller_orders.length,
      total_revenue: totalRevenue,
      active_deliveries: state.delivery_requests.filter((d) =>
        ["open", "accepted", "picked_up", "in_transit"].includes(d.status)
      ).length,
      verified_places: state.campus_places.filter((p) => p.verified).length,
    },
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
    const parsed = adminActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid admin request" },
        { status: 400 }
      );
    }

    const payload = parsed.data;
    const updated = await withStoreLock(async (state) => {
      if (payload.action === "toggle_suspend_user") {
        const profile = state.profiles.find((p) => p.id === payload.profile_id);
        if (!profile) throw new Error("User profile not found");
        if (profile.role === "super_admin") {
          throw new Error("Cannot suspend super admin");
        }
        profile.is_suspended = payload.is_suspended;
        return profile;
      }

      if (payload.action === "verify_seller") {
        const seller = state.sellers.find((s) => s.id === payload.seller_id);
        if (!seller) throw new Error("Seller not found");
        seller.is_verified = payload.is_verified;
        return seller;
      }

      if (payload.action === "verify_partner") {
        const partner = state.delivery_partners.find(
          (dp) => dp.id === payload.partner_id
        );
        if (!partner) throw new Error("Delivery partner not found");
        partner.is_verified = payload.is_verified;
        return partner;
      }

      if (payload.action === "toggle_festival") {
        const fest = state.festivals.find((f) => f.id === payload.festival_id);
        if (!fest) throw new Error("Festival not found");
        fest.is_active = payload.is_active;
        return fest;
      }

      if (payload.action === "resolve_complaint") {
        const c = state.complaints.find((cp) => cp.id === payload.complaint_id);
        if (!c) throw new Error("Complaint not found");
        c.status = payload.status;
        if (payload.resolution_note !== undefined) {
          c.resolution_note = payload.resolution_note;
        }
        return c;
      }

      if (payload.action === "toggle_feature_flag") {
        const flag = state.feature_flags.find((f) => f.key === payload.key);
        if (!flag) throw new Error("Feature flag not found");
        flag.enabled = payload.enabled;
        flag.updated_at = new Date().toISOString();
        state.audit_log.unshift({
          id: crypto.randomUUID(),
          actor_id: user.id,
          actor_email: user.email,
          action: "toggle_feature_flag",
          target_type: "feature_flag",
          target_id: flag.key,
          details: { enabled: payload.enabled },
          created_at: flag.updated_at,
        });
        return flag;
      }

      if (payload.action === "review_incident") {
        const inc = state.incidents.find((i) => i.id === payload.incident_id);
        if (!inc) throw new Error("Incident not found");
        inc.status = payload.status;
        if (payload.admin_notes !== undefined) inc.admin_notes = payload.admin_notes;
        if (payload.unsuspend_partner && inc.partner_id) {
          const dp = state.delivery_partners.find((p) => p.id === inc.partner_id);
          if (dp) {
            dp.is_verified = true;
            const prof = state.profiles.find((pr) => pr.id === dp.profile_id);
            if (prof) prof.is_suspended = false;
          }
        }
        state.audit_log.unshift({
          id: crypto.randomUUID(),
          actor_id: user.id,
          actor_email: user.email,
          action: "review_incident",
          target_type: "incident",
          target_id: inc.id,
          details: { status: payload.status, unsuspend: Boolean(payload.unsuspend_partner) },
          created_at: new Date().toISOString(),
        });
        return inc;
      }

      if (payload.action === "update_settings") {
        state.platform_settings = {
          ...state.platform_settings,
          base_delivery_fee: payload.base_delivery_fee,
          peak_hour_bonus: payload.peak_hour_bonus,
          batch_bonus_per_order: payload.batch_bonus_per_order,
          convenience_fee: payload.convenience_fee,
          delivery_points_per_order: payload.delivery_points_per_order,
          student_points_per_100: payload.student_points_per_100,
          peak_hours_label: payload.peak_hours_label,
        };
        return state.platform_settings;
      }

      return null;
    });

    return NextResponse.json({ updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Admin action failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
