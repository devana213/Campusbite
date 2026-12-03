import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { verifyQrToken } from "@/lib/domain/order-state-machine";
import { emitRealtimeEvent } from "@/lib/realtime-bus";
import { getDemoState, withStoreLock } from "@/lib/store";
import { todayISODate } from "@/lib/utils";

const canteenActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_stock"),
    food_item_id: z.string().min(1),
    stock_qty: z.number().int().min(0),
    is_available: z.boolean().optional(),
    price: z.number().min(0).optional(),
    parcel_charge: z.number().min(0).optional(),
  }),
  z.object({
    action: z.literal("add_item"),
    canteen_id: z.string().min(1),
    category_id: z.string().min(1),
    name: z.string().min(2),
    description: z.string().default(""),
    image_url: z.string().default(""),
    price: z.number().min(1),
    parcel_charge: z.number().min(0).default(5),
    is_veg: z.boolean().default(true),
    stock_qty: z.number().int().min(0).default(20),
    prep_minutes: z.number().int().min(1).default(10),
  }),
  z.object({
    action: z.literal("upsert_slot"),
    slot_id: z.string().optional(),
    canteen_id: z.string().min(1),
    label: z.string().min(3),
    start_time: z.string().min(4),
    end_time: z.string().min(4),
    max_capacity: z.number().int().min(1).max(200),
    is_active: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("update_canteen_settings"),
    canteen_id: z.string().min(1),
    is_open: z.boolean().optional(),
    operating_hours: z.string().optional(),
    express_pickup_point: z.string().optional(),
  }),
  z.object({
    action: z.literal("verify_qr"),
    qr_or_order: z.string().min(3),
  }),
  z.object({
    action: z.literal("import_menu"),
    canteen_id: z.string().min(1),
    items: z
      .array(
        z.object({
          name: z.string().min(2),
          category: z.string().min(2),
          price: z.number().min(1),
          parcel_charge: z.number().min(0).default(5),
          is_veg: z.boolean().default(true),
          stock_qty: z.number().int().min(0).default(20),
          prep_minutes: z.number().int().min(1).default(10),
          description: z.string().default(""),
        })
      )
      .min(1),
  }),
]);

export async function GET() {
  const state = await getDemoState();
  return NextResponse.json({
    canteens: state.canteens,
    categories: state.food_categories,
    food_items: state.food_items,
    pickup_slots: state.pickup_slots,
    tables: state.tables,
    reservations: state.reservations,
    reviews: state.reviews.filter((r) => r.target_type === "canteen"),
    settings: state.platform_settings,
  });
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAuth([
    "canteen_admin",
    "super_admin",
  ]);
  if (errorResponse || !user) {
    return NextResponse.json(
      { error: errorResponse?.error || "Forbidden" },
      { status: errorResponse?.status || 403 }
    );
  }

  try {
    const body = await req.json();
    const parsed = canteenActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request" },
        { status: 400 }
      );
    }

    const payload = parsed.data;

    if (payload.action === "update_stock") {
      const updated = await withStoreLock(async (state) => {
        const item = state.food_items.find((f) => f.id === payload.food_item_id);
        if (!item) throw new Error("Food item not found");

        const wasAvailable = item.is_available && item.stock_qty > 0;
        item.stock_qty = payload.stock_qty;
        item.is_available =
          payload.is_available !== undefined
            ? payload.is_available && payload.stock_qty > 0
            : payload.stock_qty > 0;
        if (payload.price !== undefined) item.price = payload.price;
        if (payload.parcel_charge !== undefined)
          item.parcel_charge = payload.parcel_charge;
        item.updated_at = new Date().toISOString();

        // Notify students with pending orders if an item became unavailable
        if (wasAvailable && !item.is_available) {
          const affectedOrders = state.orders.filter(
            (o) =>
              o.status === "pending" &&
              o.items.some((oi) => oi.food_item_id === item.id)
          );
          for (const ord of affectedOrders) {
            state.notifications.unshift({
              id: crypto.randomUUID(),
              user_id: ord.student_id,
              event_type: "item_unavailable",
              title: `${item.name} Stock Alert`,
              message: `${item.name} was marked sold out after stock update. Canteen staff will confirm your order ${ord.order_number}.`,
              link: "/orders",
              is_read: false,
              created_at: new Date().toISOString(),
            });
          }
        }

        return item;
      });

      emitRealtimeEvent("food_items", "update", updated);
      emitRealtimeEvent("notifications", "insert");
      return NextResponse.json({ item: updated });
    }

    if (payload.action === "add_item") {
      const created = await withStoreLock(async (state) => {
        const cat = state.food_categories.find(
          (c) => c.id === payload.category_id
        );
        if (!cat) throw new Error("Category not found");

        const item = {
          id: crypto.randomUUID(),
          canteen_id: payload.canteen_id,
          category_id: payload.category_id,
          category_name: cat.name,
          name: payload.name,
          description: payload.description || `${payload.name} (Demo Item)`,
          image_url:
            payload.image_url ||
            "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80",
          price: payload.price,
          parcel_charge: payload.parcel_charge,
          is_veg: payload.is_veg,
          stock_qty: payload.stock_qty,
          is_available: payload.stock_qty > 0,
          prep_minutes: payload.prep_minutes,
          is_featured: false,
          is_popular: false,
          is_demo: false,
          updated_at: new Date().toISOString(),
        };
        state.food_items.unshift(item);
        return item;
      });

      emitRealtimeEvent("food_items", "insert", created);
      return NextResponse.json({ item: created }, { status: 201 });
    }

    if (payload.action === "upsert_slot") {
      const slot = await withStoreLock(async (state) => {
        if (payload.slot_id) {
          const existing = state.pickup_slots.find(
            (s) => s.id === payload.slot_id
          );
          if (!existing) throw new Error("Slot not found");
          if (payload.max_capacity < existing.booked_count) {
            throw new Error(
              `Capacity cannot be less than current booked count (${existing.booked_count})`
            );
          }
          existing.label = payload.label;
          existing.start_time = payload.start_time;
          existing.end_time = payload.end_time;
          existing.max_capacity = payload.max_capacity;
          existing.is_active = payload.is_active;
          return existing;
        }
        const created = {
          id: crypto.randomUUID(),
          canteen_id: payload.canteen_id,
          slot_date: todayISODate(),
          label: payload.label,
          start_time: payload.start_time,
          end_time: payload.end_time,
          max_capacity: payload.max_capacity,
          booked_count: 0,
          is_active: payload.is_active,
        };
        state.pickup_slots.push(created);
        return created;
      });

      emitRealtimeEvent("pickup_slots", "update", slot);
      return NextResponse.json({ slot });
    }

    if (payload.action === "update_canteen_settings") {
      const canteen = await withStoreLock(async (state) => {
        const target = state.canteens.find((c) => c.id === payload.canteen_id);
        if (!target) throw new Error("Canteen not found");
        if (payload.is_open !== undefined) target.is_open = payload.is_open;
        if (payload.operating_hours)
          target.operating_hours = payload.operating_hours;
        if (payload.express_pickup_point)
          target.express_pickup_point = payload.express_pickup_point;
        return target;
      });
      return NextResponse.json({ canteen });
    }

    if (payload.action === "verify_qr") {
      const result = await withStoreLock(async (state) => {
        const query = payload.qr_or_order.trim().toUpperCase();
        const verifiedSigned = query.startsWith("CBQR-")
          ? verifyQrToken(query)
          : { valid: false };
        const order = state.orders.find(
          (o) =>
            o.qr_token.toUpperCase() === query ||
            o.order_number.toUpperCase() === query ||
            (verifiedSigned.valid &&
              o.order_number.toUpperCase() === verifiedSigned.orderNumber)
        );
        if (!order) {
          throw new Error("No matching order found for that QR token or order number");
        }
        if (order.status === "cancelled") {
          throw new Error("Order was cancelled and cannot be collected");
        }
        order.qr_verified_at = new Date().toISOString();
        order.status = "delivered";
        order.updated_at = order.qr_verified_at;
        state.audit_log.unshift({
          id: crypto.randomUUID(),
          actor_id: user.id,
          actor_email: user.email,
          action: "qr_pickup_verified",
          target_type: "order",
          target_id: order.id,
          details: { order_number: order.order_number, signed: verifiedSigned.valid },
          created_at: order.qr_verified_at,
        });

        state.notifications.unshift({
          id: crypto.randomUUID(),
          user_id: order.student_id,
          event_type: "order_delivered",
          title: `Pickup Verified: ${order.order_number}`,
          message: "Your QuickBite / Canteen pickup has been verified at the counter.",
          link: "/orders",
          is_read: false,
          created_at: new Date().toISOString(),
        });

        return order;
      });
      emitRealtimeEvent("orders", "update", result);
      emitRealtimeEvent("notifications", "insert");
      return NextResponse.json({ order: result });
    }

    if (payload.action === "import_menu") {
      const report = await withStoreLock(async (state) => {
        let imported = 0;
        const skipped: string[] = [];
        const now = new Date().toISOString();
        for (const row of payload.items) {
          const cat =
            state.food_categories.find(
              (c) => c.name.toLowerCase() === row.category.toLowerCase()
            ) || state.food_categories[state.food_categories.length - 1];
          if (!cat) {
            skipped.push(`${row.name}: unknown category`);
            continue;
          }
          state.food_items.unshift({
            id: crypto.randomUUID(),
            canteen_id: payload.canteen_id,
            category_id: cat.id,
            category_name: cat.name,
            name: row.name,
            description: row.description || `${row.name} (Imported Menu Item)`,
            image_url: "",
            price: row.price,
            parcel_charge: row.parcel_charge,
            is_veg: row.is_veg,
            stock_qty: row.stock_qty,
            is_available: row.stock_qty > 0,
            prep_minutes: row.prep_minutes,
            is_featured: false,
            is_popular: false,
            is_demo: false,
            updated_at: now,
          });
          imported += 1;
        }
        state.audit_log.unshift({
          id: crypto.randomUUID(),
          actor_id: user.id,
          actor_email: user.email,
          action: "import_menu_json",
          target_type: "canteen",
          target_id: payload.canteen_id,
          details: { imported, skippedCount: skipped.length },
          created_at: now,
        });
        return { imported, skipped };
      });
      emitRealtimeEvent("food_items", "insert");
      return NextResponse.json(report, { status: 201 });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Operation failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
