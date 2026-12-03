import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { emitRealtimeEvent } from "@/lib/realtime-bus";
import { getDemoState, withStoreLock } from "@/lib/store";
import { computePartnerLevel } from "@/lib/utils";

const deliveryActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("toggle_online"),
    is_online: z.boolean(),
  }),
  z.object({
    action: z.literal("claim"),
    request_id: z.string().min(1),
  }),
  z.object({
    action: z.literal("claim_batch"),
    batch_id: z.string().min(1),
  }),
  z.object({
    action: z.literal("update_status"),
    request_id: z.string().min(1),
    status: z.enum(["picked_up", "in_transit", "completed"]),
    seal_number: z.string().optional(),
    handover_otp: z.string().optional(),
  }),
  z.object({
    action: z.literal("update_location"),
    request_id: z.string().min(1),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  }),
  z.object({
    action: z.literal("confirm_seal"),
    order_id: z.string().min(1),
  }),
  z.object({
    action: z.literal("report_tampering"),
    order_id: z.string().min(1),
    reason: z.string().min(5),
  }),
]);

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse || !user) {
    return NextResponse.json(
      { error: errorResponse?.error || "Unauthorized" },
      { status: errorResponse?.status || 401 }
    );
  }

  const orderIdParam = req.nextUrl.searchParams.get("orderId");
  const state = await getDemoState();

  // Privacy-protected live location lookup for a specific order
  if (orderIdParam) {
    const order = state.orders.find((o) => o.id === orderIdParam);
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    const dr = state.delivery_requests.find((d) => d.order_id === order.id);
    const partner = dr?.partner_id
      ? state.delivery_partners.find((p) => p.id === dr.partner_id)
      : null;

    const isAllowed =
      user.role === "super_admin" ||
      order.student_id === user.id ||
      (partner && partner.profile_id === user.id);

    if (!isAllowed) {
      return NextResponse.json(
        { error: "Location access restricted to associated student and admin" },
        { status: 403 }
      );
    }

    if (!dr || !["accepted", "picked_up", "in_transit"].includes(dr.status)) {
      return NextResponse.json({
        trackingActive: false,
        deliveryRequest: dr || null,
        location: null,
        pickupPlace: state.campus_places.find((p) => p.id === dr?.pickup_place_id) || null,
        dropPlace: state.campus_places.find((p) => p.id === dr?.drop_place_id) || null,
      });
    }

    const loc = state.delivery_locations[dr.id] || {
      delivery_request_id: dr.id,
      partner_id: partner?.id || "",
      latitude: partner?.current_lat || 10.9027,
      longitude: partner?.current_lng || 76.9006,
      updated_at: new Date().toISOString(),
    };

    return NextResponse.json({
      trackingActive: true,
      deliveryRequest: dr,
      partnerName: partner?.full_name || "Student Partner",
      location: loc,
      pickupPlace: state.campus_places.find((p) => p.id === dr.pickup_place_id) || null,
      dropPlace: state.campus_places.find((p) => p.id === dr.drop_place_id) || null,
    });
  }

  const partner = state.delivery_partners.find(
    (dp) => dp.profile_id === user.id
  );
  const openRequests =
    partner?.is_online && partner?.is_verified
      ? state.delivery_requests.filter((dr) => dr.status === "open")
      : user.role === "super_admin"
      ? state.delivery_requests.filter((dr) => dr.status === "open")
      : [];

  const openBatches =
    partner?.is_online && partner?.is_verified
      ? state.delivery_batches.filter(
          (b) => b.status === "open" && b.order_count >= 2
        )
      : [];

  const myDeliveries = partner
    ? state.delivery_requests
        .filter((dr) => dr.partner_id === partner.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
    : [];

  const leaderboard = [...state.delivery_partners]
    .sort((a, b) => b.points - a.points)
    .map((p, idx) => ({
      rank: idx + 1,
      id: p.id,
      full_name: p.full_name || "Runner",
      points: p.points,
      total_deliveries: p.total_deliveries,
      total_earnings: p.total_earnings,
      level: p.level,
      streak_days: p.streak_days,
    }));

  return NextResponse.json({
    partner: partner || null,
    openRequests,
    openBatches,
    myDeliveries,
    leaderboard,
    places: state.campus_places,
  });
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse || !user) {
    return NextResponse.json(
      { error: errorResponse?.error || "Authentication required" },
      { status: errorResponse?.status || 401 }
    );
  }

  try {
    const body = await req.json();
    const parsed = deliveryActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid delivery action" },
        { status: 400 }
      );
    }

    const payload = parsed.data;

    if (
      payload.action !== "confirm_seal" &&
      payload.action !== "report_tampering" &&
      user.role !== "delivery_partner" &&
      user.role !== "super_admin"
    ) {
      return NextResponse.json(
        { error: "Delivery partner account required" },
        { status: 403 }
      );
    }

    if (payload.action === "confirm_seal") {
      const dr = await withStoreLock(async (state) => {
        const order = state.orders.find((o) => o.id === payload.order_id);
        if (!order || order.student_id !== user.id) {
          throw new Error("Order not found");
        }
        const reqEntry = state.delivery_requests.find(
          (d) => d.order_id === order.id
        );
        if (!reqEntry) throw new Error("Delivery request not found");
        reqEntry.seal_intact_confirmed = true;
        return reqEntry;
      });
      return NextResponse.json({ deliveryRequest: dr });
    }

    if (payload.action === "report_tampering") {
      const incident = await withStoreLock(async (state) => {
        const order = state.orders.find((o) => o.id === payload.order_id);
        if (!order || order.student_id !== user.id) {
          throw new Error("Order not found");
        }
        const dr = state.delivery_requests.find((d) => d.order_id === order.id);
        const partner = dr?.partner_id
          ? state.delivery_partners.find((p) => p.id === dr.partner_id)
          : null;

        if (partner) {
          partner.is_verified = false;
          partner.is_online = false;
          const prof = state.profiles.find((p) => p.id === partner.profile_id);
          if (prof) prof.is_suspended = true;
        }

        const now = new Date().toISOString();
        const inc = {
          id: crypto.randomUUID(),
          order_id: order.id,
          delivery_request_id: dr?.id || null,
          reporter_id: user.id,
          reporter_name: user.full_name,
          partner_id: partner?.id || null,
          partner_name: partner?.full_name || "Unassigned",
          reason: payload.reason,
          status: "open" as const,
          created_at: now,
        };
        state.incidents.unshift(inc);
        state.audit_log.unshift({
          id: crypto.randomUUID(),
          actor_id: user.id,
          actor_email: user.email,
          action: "tamper_report_auto_suspend",
          target_type: "delivery_partner",
          target_id: partner?.id || null,
          details: { order_number: order.order_number, reason: payload.reason },
          created_at: now,
        });
        return inc;
      });
      return NextResponse.json({ incident }, { status: 201 });
    }

    if (payload.action === "toggle_online") {
      const partner = await withStoreLock(async (state) => {
        const dp = state.delivery_partners.find((p) => p.profile_id === user.id);
        if (!dp) throw new Error("Delivery partner profile not found");
        if (!dp.is_verified) {
          throw new Error("Your delivery partner account is awaiting admin verification");
        }
        dp.is_online = payload.is_online;
        return dp;
      });
      return NextResponse.json({ partner });
    }

    if (payload.action === "claim") {
      const outcome = await withStoreLock(async (state) => {
        const dp = state.delivery_partners.find((p) => p.profile_id === user.id);
        if (!dp) throw new Error("Delivery partner profile not found");
        if (!dp.is_verified || !dp.is_online) {
          throw new Error("You must be verified and online to accept deliveries");
        }
        const dr = state.delivery_requests.find(
          (r) => r.id === payload.request_id
        );
        if (!dr) throw new Error("Delivery request not found");

        // Atomic single-winner guard
        if (dr.status !== "open" || dr.partner_id !== null) {
          return { conflict: true as const, dr };
        }

        const now = new Date().toISOString();
        dr.partner_id = dp.id;
        dr.partner_name = dp.full_name || user.full_name;
        dr.status = "accepted";
        dr.accepted_at = now;

        const order = state.orders.find((o) => o.id === dr.order_id);
        if (order) {
          state.notifications.unshift({
            id: crypto.randomUUID(),
            user_id: order.student_id,
            event_type: "delivery_accepted",
            title: `Delivery Partner Assigned (${order.order_number})`,
            message: `${user.full_name} accepted your delivery request and is heading to pickup.`,
            link: "/orders",
            is_read: false,
            created_at: now,
          });
        }

        return { conflict: false as const, dr };
      });

      if (outcome.conflict) {
        return NextResponse.json(
          {
            error:
              "Already claimed! Another student delivery partner accepted this request first.",
          },
          { status: 409 }
        );
      }

      emitRealtimeEvent("delivery_requests", "update", outcome.dr);
      emitRealtimeEvent("notifications", "insert");
      return NextResponse.json({ deliveryRequest: outcome.dr });
    }

    if (payload.action === "claim_batch") {
      const outcome = await withStoreLock(async (state) => {
        const dp = state.delivery_partners.find((p) => p.profile_id === user.id);
        if (!dp || !dp.is_verified || !dp.is_online) {
          throw new Error("You must be verified and online to accept a batch");
        }
        const batch = state.delivery_batches.find(
          (b) => b.id === payload.batch_id
        );
        if (!batch) throw new Error("Batch not found");
        if (batch.status !== "open" || batch.partner_id !== null) {
          return { conflict: true as const };
        }

        const now = new Date().toISOString();
        const openReqs = state.delivery_requests.filter(
          (dr) => dr.batch_id === batch.id && dr.status === "open" && !dr.partner_id
        );
        if (openReqs.length === 0) return { conflict: true as const };

        batch.status = "accepted";
        batch.partner_id = dp.id;

        for (const dr of openReqs) {
          dr.partner_id = dp.id;
          dr.partner_name = dp.full_name || user.full_name;
          dr.status = "accepted";
          dr.accepted_at = now;

          const order = state.orders.find((o) => o.id === dr.order_id);
          if (order) {
            state.notifications.unshift({
              id: crypto.randomUUID(),
              user_id: order.student_id,
              event_type: "delivery_accepted",
              title: `Batch Delivery Assigned (${order.order_number})`,
              message: `${user.full_name} is delivering your order as part of an eco-batch trip.`,
              link: "/orders",
              is_read: false,
              created_at: now,
            });
          }
        }

        return { conflict: false as const, batch, requests: openReqs };
      });

      if (outcome.conflict) {
        return NextResponse.json(
          { error: "Batch was already claimed by another partner." },
          { status: 409 }
        );
      }

      emitRealtimeEvent("delivery_requests", "update");
      emitRealtimeEvent("notifications", "insert");
      return NextResponse.json({
        batch: outcome.batch,
        requests: outcome.requests,
      });
    }

    if (payload.action === "update_status") {
      const updated = await withStoreLock(async (state) => {
        const dp = state.delivery_partners.find((p) => p.profile_id === user.id);
        if (!dp) throw new Error("Partner profile not found");
        const dr = state.delivery_requests.find(
          (r) => r.id === payload.request_id && r.partner_id === dp.id
        );
        if (!dr) throw new Error("Assigned delivery request not found");

        const now = new Date().toISOString();
        dr.status = payload.status;
        const order = state.orders.find((o) => o.id === dr.order_id);

        if (payload.status === "picked_up") {
          dr.picked_up_at = now;
          dr.seal_number =
            payload.seal_number ||
            `SEAL-${Math.floor(1000 + Math.random() * 9000)}`;
          dr.handover_otp =
            dr.handover_otp ||
            String(Math.floor(1000 + Math.random() * 9000));
          if (order) {
            order.status = "picked_up";
            order.updated_at = now;
            state.notifications.unshift({
              id: crypto.randomUUID(),
              user_id: order.student_id,
              event_type: "delivery_picked_up",
              title: `Order Picked Up (${order.order_number})`,
              message: `${dp.full_name} sealed bag (${dr.seal_number}) & is heading to ${dr.drop_place_name}. Handover OTP: ${dr.handover_otp}`,
              link: "/orders",
              is_read: false,
              created_at: now,
            });
          }
          // Seed initial live GPS point at pickup
          const pickupPlace = state.campus_places.find(
            (p) => p.id === dr.pickup_place_id
          );
          if (pickupPlace) {
            state.delivery_locations[dr.id] = {
              delivery_request_id: dr.id,
              partner_id: dp.id,
              latitude: pickupPlace.latitude,
              longitude: pickupPlace.longitude,
              updated_at: now,
            };
          }
        } else if (payload.status === "in_transit") {
          if (order) {
            order.status = "out_for_delivery";
            order.updated_at = now;
            state.notifications.unshift({
              id: crypto.randomUUID(),
              user_id: order.student_id,
              event_type: "delivery_approaching",
              title: `Partner Approaching (${order.order_number})`,
              message: `${dp.full_name} is nearing ${dr.drop_place_name}.`,
              link: "/orders",
              is_read: false,
              created_at: now,
            });
          }
          // Move midpoint towards destination for live demo tracking
          const pickup = state.campus_places.find((p) => p.id === dr.pickup_place_id);
          const drop = state.campus_places.find((p) => p.id === dr.drop_place_id);
          if (pickup && drop) {
            state.delivery_locations[dr.id] = {
              delivery_request_id: dr.id,
              partner_id: dp.id,
              latitude: (pickup.latitude + drop.latitude) / 2,
              longitude: (pickup.longitude + drop.longitude) / 2,
              updated_at: now,
            };
          }
        } else if (payload.status === "completed") {
          dr.completed_at = now;
          if (order) {
            order.status = "delivered";
            order.updated_at = now;
            state.notifications.unshift({
              id: crypto.randomUUID(),
              user_id: order.student_id,
              event_type: "order_delivered",
              title: `Order Delivered! (${order.order_number})`,
              message: `Delivered to ${dr.drop_place_name} by ${dp.full_name}. Enjoy your meal!`,
              link: "/orders",
              is_read: false,
              created_at: now,
            });
          }

          // Stop live location sharing upon completion
          delete state.delivery_locations[dr.id];

          // Credit verified earnings & gamification points ONLY on verified completion
          const settings = state.platform_settings;
          const pts =
            settings.delivery_points_per_order + (dr.batch_bonus > 0 ? 10 : 0);
          dp.total_earnings += dr.total_reward;
          dp.total_deliveries += 1;
          dp.points += pts;
          dp.level = computePartnerLevel(dp.points);
          if (dp.total_deliveries >= 5 && !dp.badges.includes("Campus Reliable")) {
            dp.badges.push("Campus Reliable");
          }
          if (dr.batch_bonus > 0 && !dp.badges.includes("Batch Hero")) {
            dp.badges.push("Batch Hero");
          }

          const profile = state.profiles.find((p) => p.id === dp.profile_id);
          if (profile) profile.reward_points += pts;

          state.reward_transactions.unshift({
            id: crypto.randomUUID(),
            user_id: dp.profile_id,
            points_delta: pts,
            reason: `Completed Delivery ${dr.order_number} (+₹${dr.total_reward})`,
            reference_id: dr.id,
            created_at: now,
          });
        }

        return { dr, dp, order };
      });

      emitRealtimeEvent("delivery_requests", "update", updated.dr);
      emitRealtimeEvent("orders", "update", updated.order);
      emitRealtimeEvent("delivery_locations", "update");
      emitRealtimeEvent("notifications", "insert");
      return NextResponse.json({
        deliveryRequest: updated.dr,
        partner: updated.dp,
      });
    }

    if (payload.action === "update_location") {
      const loc = await withStoreLock(async (state) => {
        const dp = state.delivery_partners.find((p) => p.profile_id === user.id);
        if (!dp) throw new Error("Partner profile not found");
        const dr = state.delivery_requests.find(
          (r) =>
            r.id === payload.request_id &&
            r.partner_id === dp.id &&
            ["accepted", "picked_up", "in_transit"].includes(r.status)
        );
        if (!dr) {
          throw new Error(
            "Location sharing is only active during an ongoing delivery"
          );
        }
        const now = new Date().toISOString();
        dp.current_lat = payload.latitude;
        dp.current_lng = payload.longitude;
        const entry = {
          delivery_request_id: dr.id,
          partner_id: dp.id,
          latitude: payload.latitude,
          longitude: payload.longitude,
          updated_at: now,
        };
        state.delivery_locations[dr.id] = entry;
        return entry;
      });
      emitRealtimeEvent("delivery_locations", "update", loc);
      return NextResponse.json({ location: loc });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Delivery action failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
