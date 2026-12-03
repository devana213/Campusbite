import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import {
  assertValidOrderTransition,
  signQrToken,
} from "@/lib/domain/order-state-machine";
import { logEvent } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { emitRealtimeEvent } from "@/lib/realtime-bus";
import { getDemoState, withStoreLock } from "@/lib/store";
import { haversineMeters } from "@/lib/utils";
import { DeliveryBatch, DeliveryRequest, Order, OrderItem } from "@/types/database";

const createOrderSchema = z.object({
  canteen_id: z.string().min(1),
  ordering_mode: z.enum(["schedule_collect", "order_eat", "order_deliver"]),
  idempotency_key: z.string().max(128).optional(),
  items: z
    .array(
      z.object({
        food_item_id: z.string().min(1),
        quantity: z.number().int().min(1).max(20),
      })
    )
    .min(1),
  pickup_slot_id: z.string().nullable().optional(),
  table_id: z.string().nullable().optional(),
  table_slot_label: z.string().nullable().optional(),
  party_size: z.number().int().min(1).max(12).optional(),
  delivery_place_id: z.string().nullable().optional(),
  delivery_address_note: z.string().max(240).nullable().optional(),
  payment_method: z.enum(["upi", "cash_on_pickup", "cash_on_delivery"]),
  redeem_points: z.number().int().min(0).max(500).optional().default(0),
});

const patchOrderSchema = z.object({
  order_id: z.string().min(1),
  action: z.enum(["update_status", "cancel"]),
  status: z
    .enum([
      "pending",
      "accepted",
      "preparing",
      "ready",
      "picked_up",
      "out_for_delivery",
      "delivered",
      "cancelled",
    ])
    .optional(),
});

export async function GET() {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse || !user) {
    return NextResponse.json(
      { error: errorResponse?.error || "Unauthorized" },
      { status: errorResponse?.status || 401 }
    );
  }

  const state = await getDemoState();
  const isStaff =
    user.role === "canteen_admin" || user.role === "super_admin";

  const orders = isStaff
    ? state.orders
    : state.orders.filter((o) => o.student_id === user.id);

  const sellerOrders =
    user.role === "super_admin"
      ? state.seller_orders
      : state.seller_orders.filter((so) => so.student_id === user.id);

  const deliveryRequestsByOrder: Record<string, DeliveryRequest> = {};
  for (const dr of state.delivery_requests) {
    deliveryRequestsByOrder[dr.order_id] = dr;
  }

  // Hostel Privacy Rule: exact pickup spot revealed ONLY after seller accepts
  const sellerOrdersWithVisibility = sellerOrders.map((so) => {
    const seller = state.sellers.find((s) => s.id === so.seller_id);
    const revealedSpot =
      seller &&
      ["accepted", "preparing", "ready", "delivered"].includes(so.status)
        ? seller.exact_pickup_spot || seller.campus_place_name
        : null;
    return {
      ...so,
      revealed_pickup_spot: revealedSpot,
    };
  });

  return NextResponse.json({
    orders: orders.sort((a, b) => b.created_at.localeCompare(a.created_at)),
    seller_orders: sellerOrdersWithVisibility.sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    ),
    delivery_requests: deliveryRequestsByOrder,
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

  const rl = checkRateLimit(`order:${user.id}`, 25, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Retry in ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid order data" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const idempotencyKey =
      input.idempotency_key || req.headers.get("x-idempotency-key") || undefined;

    const result = await withStoreLock(async (state) => {
      if (idempotencyKey) {
        const existingOrder = state.orders.find(
          (o) =>
            o.student_id === user.id && o.idempotency_key === idempotencyKey
        );
        if (existingOrder) {
          const existingDr =
            state.delivery_requests.find(
              (dr) => dr.order_id === existingOrder.id
            ) || null;
          return {
            order: existingOrder,
            deliveryRequest: existingDr,
            deduplicated: true as const,
          };
        }
      }

      const flagEnabled = (key: string) =>
        state.feature_flags.find((f) => f.key === key)?.enabled ?? true;

      if (input.ordering_mode === "schedule_collect" && !flagEnabled("canteen_pickup")) {
        throw new Error("Canteen QuickBite pickup is currently disabled by admin");
      }
      if (input.ordering_mode === "order_eat" && !flagEnabled("canteen_dine_in")) {
        throw new Error("Canteen dine-in ordering is currently disabled by admin");
      }
      if (input.ordering_mode === "order_deliver" && !flagEnabled("student_delivery")) {
        throw new Error("Student delivery module is currently disabled pending approval");
      }

      const canteen = state.canteens.find((c) => c.id === input.canteen_id);
      if (!canteen || !canteen.is_open) {
        throw new Error("Canteen is currently closed");
      }

      if (input.ordering_mode === "schedule_collect") {
        if (!input.pickup_slot_id) {
          throw new Error("Please select a QuickBite pickup time slot");
        }
        const slot = state.pickup_slots.find(
          (s) => s.id === input.pickup_slot_id && s.canteen_id === canteen.id
        );
        if (!slot || !slot.is_active) {
          throw new Error("Selected QuickBite slot is unavailable");
        }
        if (slot.booked_count >= slot.max_capacity) {
          throw new Error(`QuickBite slot ${slot.label} is full`);
        }
      }

      if (input.ordering_mode === "order_deliver" && !input.delivery_place_id) {
        throw new Error("Please select a campus delivery destination");
      }

      // Validate stock & calculate server-side totals
      let foodSubtotal = 0;
      let parcelTotal = 0;
      const orderItems: OrderItem[] = [];
      const orderId = crypto.randomUUID();

      // First pass: check all items before mutating stock
      for (const reqItem of input.items) {
        const food = state.food_items.find(
          (f) => f.id === reqItem.food_item_id && f.canteen_id === canteen.id
        );
        if (!food) throw new Error("One or more food items no longer exist");
        if (!food.is_available || food.stock_qty < reqItem.quantity) {
          throw new Error(
            `${food.name} is sold out or has only ${food.stock_qty} left`
          );
        }
      }

      // Second pass: deduct stock atomically
      for (const reqItem of input.items) {
        const food = state.food_items.find(
          (f) => f.id === reqItem.food_item_id
        )!;
        food.stock_qty -= reqItem.quantity;
        if (food.stock_qty <= 0) {
          food.stock_qty = 0;
          food.is_available = false;
        }
        food.updated_at = new Date().toISOString();

        const perParcel =
          input.ordering_mode === "order_eat" ? 0 : food.parcel_charge;
        const lineTotal = (food.price + perParcel) * reqItem.quantity;
        foodSubtotal += food.price * reqItem.quantity;
        parcelTotal += perParcel * reqItem.quantity;

        orderItems.push({
          id: crypto.randomUUID(),
          order_id: orderId,
          food_item_id: food.id,
          item_name: food.name,
          quantity: reqItem.quantity,
          unit_price: food.price,
          parcel_charge: perParcel,
          line_total: lineTotal,
        });
      }

      // Reserve QuickBite slot if schedule_collect
      let pickupSlotLabel: string | null = null;
      if (input.ordering_mode === "schedule_collect" && input.pickup_slot_id) {
        const slot = state.pickup_slots.find(
          (s) => s.id === input.pickup_slot_id
        )!;
        slot.booked_count += 1;
        pickupSlotLabel = slot.label;
      }

      // Optional inline table reservation for order_eat
      let tableReservationId: string | null = null;
      if (
        input.ordering_mode === "order_eat" &&
        input.table_id &&
        input.table_slot_label
      ) {
        const today = new Date().toISOString().slice(0, 10);
        const table = state.tables.find((t) => t.id === input.table_id);
        if (!table || table.status === "maintenance") {
          throw new Error("Selected table is unavailable");
        }
        const conflict = state.reservations.some(
          (r) =>
            r.table_id === table.id &&
            r.slot_date === today &&
            r.slot_label === input.table_slot_label &&
            r.status === "confirmed"
        );
        if (conflict) {
          throw new Error("Selected table is already booked for that slot");
        }
        tableReservationId = crypto.randomUUID();
        state.reservations.push({
          id: tableReservationId,
          table_id: table.id,
          table_code: table.table_code,
          table_zone: table.zone,
          student_id: user.id,
          student_name: user.full_name,
          slot_date: today,
          slot_label: input.table_slot_label,
          party_size: input.party_size || 2,
          status: "confirmed",
          booking_code: `TBL-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
          created_at: new Date().toISOString(),
        });
      }

      const settings = state.platform_settings;
      const convenienceFee = settings.convenience_fee;

      let deliveryFee = 0;
      let deliveryPlaceName: string | null = null;
      let distanceMeters = 350;

      if (input.ordering_mode === "order_deliver" && input.delivery_place_id) {
        const dropPlace = state.campus_places.find(
          (p) => p.id === input.delivery_place_id
        );
        const pickupPlace = state.campus_places.find(
          (p) => p.id === canteen.location_id
        );
        if (!dropPlace) throw new Error("Selected delivery destination not found");
        deliveryPlaceName = dropPlace.name;
        if (pickupPlace) {
          distanceMeters = Math.max(
            120,
            haversineMeters(
              pickupPlace.latitude,
              pickupPlace.longitude,
              dropPlace.latitude,
              dropPlace.longitude
            )
          );
        }
        deliveryFee =
          distanceMeters > 450
            ? settings.base_delivery_fee + 5
            : settings.base_delivery_fee;
      }

      // Server-side points discount (10 points = ₹1, up to 20% of food subtotal)
      const profile = state.profiles.find((p) => p.id === user.id);
      let discountAmount = 0;
      if (profile && input.redeem_points > 0) {
        const usablePoints = Math.min(input.redeem_points, profile.reward_points);
        discountAmount = Math.min(
          Math.floor(usablePoints / 10),
          Math.floor(foodSubtotal * 0.2)
        );
        const deductedPoints = discountAmount * 10;
        if (deductedPoints > 0) {
          profile.reward_points -= deductedPoints;
          state.reward_transactions.unshift({
            id: crypto.randomUUID(),
            user_id: user.id,
            points_delta: -deductedPoints,
            reason: "Redeemed on Canteen Order",
            reference_id: orderId,
            created_at: new Date().toISOString(),
          });
        }
      }

      const totalAmount = Math.max(
        0,
        foodSubtotal + parcelTotal + deliveryFee + convenienceFee - discountAmount
      );

      const now = new Date().toISOString();
      const randCode = Math.random().toString(36).slice(2, 6).toUpperCase();
      const orderNumber = `CB-${new Date().getHours().toString().padStart(2, "0")}${new Date().getMinutes().toString().padStart(2, "0")}-${randCode}`;
      const qrToken = signQrToken(orderNumber);

      const order: Order = {
        id: orderId,
        order_number: orderNumber,
        student_id: user.id,
        student_name: user.full_name,
        canteen_id: canteen.id,
        canteen_name: canteen.name,
        ordering_mode: input.ordering_mode,
        status: "pending",
        pickup_slot_id: input.pickup_slot_id || null,
        pickup_slot_label: pickupSlotLabel,
        table_reservation_id: tableReservationId,
        delivery_place_id: input.delivery_place_id || null,
        delivery_place_name: deliveryPlaceName,
        delivery_address_note: input.delivery_address_note || null,
        qr_token: qrToken,
        idempotency_key: idempotencyKey || null,
        payment_method: input.payment_method,
        payment_status:
          input.payment_method === "upi" ? "demo_paid" : "pending_cod",
        food_subtotal: foodSubtotal,
        parcel_total: parcelTotal,
        delivery_fee: deliveryFee,
        convenience_fee: convenienceFee,
        discount_amount: discountAmount,
        total_amount: totalAmount,
        items: orderItems,
        is_demo: true,
        created_at: now,
        updated_at: now,
      };

      state.orders.unshift(order);
      state.order_events.push({
        id: crypto.randomUUID(),
        order_id: order.id,
        from_status: null,
        to_status: "pending",
        actor_id: user.id,
        note: `Order created via ${input.ordering_mode}`,
        created_at: now,
      });

      // Award student points
      const earnedPoints = Math.max(
        2,
        Math.floor((foodSubtotal / 100) * settings.student_points_per_100)
      );
      if (profile) {
        profile.reward_points += earnedPoints;
        state.reward_transactions.unshift({
          id: crypto.randomUUID(),
          user_id: user.id,
          points_delta: earnedPoints,
          reason: `Order ${orderNumber} reward points`,
          reference_id: order.id,
          created_at: now,
        });
      }

      // Notify student & canteen admin
      state.notifications.unshift({
        id: crypto.randomUUID(),
        user_id: user.id,
        event_type: "order_confirmed",
        title: `Order Confirmed: ${orderNumber}`,
        message:
          input.ordering_mode === "schedule_collect"
            ? `QuickBite pickup booked for ${pickupSlotLabel}. QR Token: ${qrToken}`
            : `Your order of ₹${totalAmount} has been sent to ${canteen.name}.`,
        link: "/orders",
        is_read: false,
        created_at: now,
      });

      if (canteen.admin_id) {
        state.notifications.unshift({
          id: crypto.randomUUID(),
          user_id: canteen.admin_id,
          event_type: "new_canteen_order",
          title: `New Order ${orderNumber}`,
          message: `${user.full_name} placed a ${input.ordering_mode.replace("_", " ")} order (₹${totalAmount}).`,
          link: "/seller",
          is_read: false,
          created_at: now,
        });
      }

      // Create Delivery Request + Check for compatible Batch Delivery
      let createdDeliveryRequest: DeliveryRequest | null = null;
      if (input.ordering_mode === "order_deliver" && input.delivery_place_id) {
        const dropPlace = state.campus_places.find(
          (p) => p.id === input.delivery_place_id
        );
        const peakBonus = settings.peak_hour_bonus;
        const reqId = crypto.randomUUID();
        createdDeliveryRequest = {
          id: reqId,
          order_id: order.id,
          order_number: order.order_number,
          batch_id: null,
          partner_id: null,
          pickup_place_id: canteen.location_id,
          pickup_place_name:
            state.campus_places.find((p) => p.id === canteen.location_id)?.name ||
            "Amritha Main Canteen",
          drop_place_id: input.delivery_place_id,
          drop_place_name: dropPlace?.name || "Campus Drop",
          distance_meters: distanceMeters,
          base_reward: deliveryFee,
          peak_bonus: peakBonus,
          batch_bonus: 0,
          total_reward: deliveryFee + peakBonus,
          status: "open",
          created_at: now,
        };
        state.delivery_requests.unshift(createdDeliveryRequest);

        // Check for compatible open orders to same/nearby destination (within 180m)
        const compatibleOpen = state.delivery_requests.filter(
          (dr) =>
            dr.id !== reqId &&
            dr.status === "open" &&
            !dr.partner_id &&
            dr.pickup_place_id === canteen.location_id &&
            (() => {
              if (dr.drop_place_id === input.delivery_place_id) return true;
              const p1 = state.campus_places.find((p) => p.id === dr.drop_place_id);
              if (!p1 || !dropPlace) return false;
              return (
                haversineMeters(
                  p1.latitude,
                  p1.longitude,
                  dropPlace.latitude,
                  dropPlace.longitude
                ) <= 180
              );
            })()
        );

        if (compatibleOpen.length > 0) {
          const allBatchReqs = [createdDeliveryRequest, ...compatibleOpen];
          const existingBatchId = compatibleOpen.find((c) => c.batch_id)?.batch_id;
          let batch: DeliveryBatch | undefined = existingBatchId
            ? state.delivery_batches.find(
                (b) => b.id === existingBatchId && b.status === "open"
              )
            : undefined;

          if (!batch) {
            const newBatchId = crypto.randomUUID();
            batch = {
              id: newBatchId,
              canteen_id: canteen.id,
              partner_id: null,
              status: "open",
              combined_reward: 0,
              route_summary: "",
              request_ids: [],
              drop_places: [],
              order_count: 0,
              created_at: now,
            };
            state.delivery_batches.unshift(batch);
          }

          for (const dr of allBatchReqs) {
            dr.batch_id = batch.id;
            dr.batch_bonus = settings.batch_bonus_per_order;
            dr.total_reward = dr.base_reward + dr.peak_bonus + dr.batch_bonus;
          }

          batch.request_ids = Array.from(
            new Set(
              state.delivery_requests
                .filter((d) => d.batch_id === batch!.id && d.status === "open")
                .map((d) => d.id)
            )
          );
          const batchOrders = state.delivery_requests.filter((d) =>
            batch!.request_ids.includes(d.id)
          );
          batch.order_count = batchOrders.length;
          batch.combined_reward = batchOrders.reduce(
            (sum, d) => sum + d.total_reward,
            0
          );
          batch.drop_places = Array.from(
            new Set(batchOrders.map((d) => d.drop_place_name || "Campus"))
          );
          batch.route_summary = `${createdDeliveryRequest.pickup_place_name} → ${batch.drop_places.join(" + ")} (${batch.order_count} orders batched)`;
        }

        // Notify all online eligible delivery partners
        for (const dp of state.delivery_partners) {
          if (dp.is_online && dp.is_verified) {
            state.notifications.unshift({
              id: crypto.randomUUID(),
              user_id: dp.profile_id,
              event_type: "delivery_request",
              title: `New Delivery Request: ₹${createdDeliveryRequest.total_reward}`,
              message: `${createdDeliveryRequest.pickup_place_name} → ${createdDeliveryRequest.drop_place_name} (${distanceMeters}m)`,
              link: "/delivery",
              is_read: false,
              created_at: now,
            });
          }
        }
      }

      return { order, deliveryRequest: createdDeliveryRequest, deduplicated: false as const };
    });

    if (result.deduplicated) {
      logEvent("info", "order_idempotent_replay", {
        orderNumber: result.order.order_number,
        studentId: user.id,
      });
      return NextResponse.json(
        { order: result.order, deliveryRequest: result.deliveryRequest, deduplicated: true },
        { status: 200 }
      );
    }

    logEvent("info", "order_created", {
      orderNumber: result.order.order_number,
      mode: input.ordering_mode,
      total: result.order.total_amount,
    });

    emitRealtimeEvent("food_items", "update");
    emitRealtimeEvent("orders", "insert", result.order);
    if (input.ordering_mode === "schedule_collect") {
      emitRealtimeEvent("pickup_slots", "update");
    }
    if (result.deliveryRequest) {
      emitRealtimeEvent("delivery_requests", "insert", result.deliveryRequest);
    }
    emitRealtimeEvent("notifications", "insert");

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Order failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse || !user) {
    return NextResponse.json(
      { error: errorResponse?.error || "Unauthorized" },
      { status: errorResponse?.status || 401 }
    );
  }

  try {
    const body = await req.json();
    const parsed = patchOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update" },
        { status: 400 }
      );
    }

    const { order_id, action, status } = parsed.data;

    const updatedOrder = await withStoreLock(async (state) => {
      const order = state.orders.find((o) => o.id === order_id);
      if (!order) throw new Error("Order not found");

      const isStaff =
        user.role === "canteen_admin" || user.role === "super_admin";

      if (action === "cancel") {
        if (!isStaff && order.student_id !== user.id) {
          throw new Error("You cannot cancel someone else's order");
        }
        if (["ready", "picked_up", "out_for_delivery", "delivered"].includes(order.status)) {
          throw new Error(
            "Cancellation window closed once food is ready or picked up"
          );
        }
        assertValidOrderTransition(order.status, "cancelled");
        const prevStatus = order.status;
        order.status = "cancelled";
        order.payment_status =
          order.payment_status === "demo_paid" ? "refunded" : order.payment_status;
        order.updated_at = new Date().toISOString();
        state.order_events.push({
          id: crypto.randomUUID(),
          order_id: order.id,
          from_status: prevStatus,
          to_status: "cancelled",
          actor_id: user.id,
          note: "Cancelled by user/staff",
          created_at: order.updated_at,
        });

        // Restore stock & slot capacity
        for (const item of order.items) {
          const food = state.food_items.find((f) => f.id === item.food_item_id);
          if (food) {
            food.stock_qty += item.quantity;
            food.is_available = true;
          }
        }
        if (order.pickup_slot_id) {
          const slot = state.pickup_slots.find(
            (s) => s.id === order.pickup_slot_id
          );
          if (slot && slot.booked_count > 0) slot.booked_count -= 1;
        }
        const dr = state.delivery_requests.find((d) => d.order_id === order.id);
        if (dr && dr.status === "open") {
          dr.status = "cancelled";
        }
        return order;
      }

      if (!isStaff) {
        throw new Error("Only canteen staff or admin can update preparation status");
      }
      if (!status) throw new Error("New status required");

      assertValidOrderTransition(order.status, status);
      const prevStatus = order.status;
      order.status = status;
      order.updated_at = new Date().toISOString();
      state.order_events.push({
        id: crypto.randomUUID(),
        order_id: order.id,
        from_status: prevStatus,
        to_status: status,
        actor_id: user.id,
        created_at: order.updated_at,
      });

      const eventMap: Record<string, { type: string; title: string; msg: string }> = {
        accepted: {
          type: "order_accepted",
          title: `Order Accepted: ${order.order_number}`,
          msg: "Amritha Canteen has accepted your order.",
        },
        preparing: {
          type: "food_preparing",
          title: `Preparing: ${order.order_number}`,
          msg: "Your food is now being freshly prepared.",
        },
        ready: {
          type: "food_ready",
          title: `Food Ready! (${order.order_number})`,
          msg:
            order.ordering_mode === "schedule_collect"
              ? `Collect at QuickBite Express Counter using QR ${order.qr_token}.`
              : "Your food is packed and ready!",
        },
        delivered: {
          type: "order_delivered",
          title: `Order Completed: ${order.order_number}`,
          msg: "Thank you for ordering with CampusBite!",
        },
      };

      if (eventMap[status]) {
        state.notifications.unshift({
          id: crypto.randomUUID(),
          user_id: order.student_id,
          event_type: eventMap[status].type,
          title: eventMap[status].title,
          message: eventMap[status].msg,
          link: "/orders",
          is_read: false,
          created_at: new Date().toISOString(),
        });
      }

      return order;
    });

    emitRealtimeEvent("orders", "update", updatedOrder);
    emitRealtimeEvent("food_items", "update");
    emitRealtimeEvent("pickup_slots", "update");
    emitRealtimeEvent("notifications", "insert");

    return NextResponse.json({ order: updatedOrder });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Update failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
