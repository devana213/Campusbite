import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, requireAuth } from "@/lib/auth";
import { emitRealtimeEvent } from "@/lib/realtime-bus";
import { getDemoState, withStoreLock } from "@/lib/store";
import { SellerOrder } from "@/types/database";

const sellerActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("register_seller"),
    shop_name: z.string().min(3),
    seller_type: z.enum(["hostel", "night", "festival"]),
    campus_place_id: z.string().min(1),
    description: z.string().min(5),
    operating_hours: z.string().min(3),
    food_safety_pledge: z.boolean().refine((v) => v === true, {
      message: "You must accept the Campus Food Safety & Hygiene Pledge",
    }),
    stall_number: z.string().optional(),
  }),
  z.object({
    action: z.literal("toggle_accepting"),
    seller_id: z.string().min(1),
    is_open: z.boolean(),
    is_accepting_orders: z.boolean(),
    operating_hours: z.string().optional(),
  }),
  z.object({
    action: z.literal("add_product"),
    seller_id: z.string().min(1),
    name: z.string().min(2),
    category: z.string().min(2),
    description: z.string().default(""),
    image_url: z.string().default(""),
    price: z.number().min(1),
    parcel_charge: z.number().min(0).default(5),
    is_veg: z.boolean().default(true),
    stock_qty: z.number().int().min(0).default(15),
    prep_minutes: z.number().int().min(1).default(15),
  }),
  z.object({
    action: z.literal("update_product"),
    product_id: z.string().min(1),
    stock_qty: z.number().int().min(0),
    is_available: z.boolean().optional(),
    price: z.number().min(1).optional(),
  }),
  z.object({
    action: z.literal("place_seller_order"),
    seller_id: z.string().min(1),
    fulfillment_mode: z.enum(["pickup", "delivery"]),
    delivery_place_id: z.string().nullable().optional(),
    delivery_address_note: z.string().nullable().optional(),
    payment_method: z.enum(["upi", "cash_on_pickup", "cash_on_delivery"]),
    items: z
      .array(
        z.object({
          product_id: z.string().min(1),
          quantity: z.number().int().min(1).max(20),
        })
      )
      .min(1),
  }),
  z.object({
    action: z.literal("update_seller_order_status"),
    order_id: z.string().min(1),
    status: z.enum(["accepted", "preparing", "ready", "delivered", "cancelled"]),
  }),
]);

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  const state = await getDemoState();
  const includeAll = req.nextUrl.searchParams.get("includeAll") === "true";

  // Night & hostel sellers who disabled ordering or closed are hidden from active marketplace browsing
  const activeFestivals = state.festivals.filter((f) => f.is_active);
  const activeFestivalIds = new Set(activeFestivals.map((f) => f.id));

  const visibleSellers = includeAll
    ? state.sellers
    : state.sellers.filter((s) => {
        if (s.seller_type === "festival") {
          const stall = state.festival_stalls.find((fs) => fs.seller_id === s.id);
          if (!stall || !activeFestivalIds.has(stall.festival_id)) return false;
        }
        return s.is_verified && s.is_open && s.is_accepting_orders;
      });

  const mySeller = user
    ? state.sellers.find((s) => s.profile_id === user.id) || null
    : null;

  const mySellerOrders = mySeller
    ? state.seller_orders
        .filter((o) => o.seller_id === mySeller.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
    : [];

  const sanitizePublicSeller = (s: (typeof state.sellers)[number]) => {
    const { exact_pickup_spot, ...publicFields } = s;
    void exact_pickup_spot;
    return publicFields;
  };

  return NextResponse.json({
    sellers: visibleSellers.map(sanitizePublicSeller),
    all_sellers:
      user?.role === "super_admin" || user?.role === "seller"
        ? state.sellers
        : visibleSellers.map(sanitizePublicSeller),
    products: state.seller_products,
    festivals: state.festivals,
    festival_stalls: state.festival_stalls,
    my_seller: mySeller,
    my_seller_orders: mySellerOrders,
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
    const parsed = sellerActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid seller payload" },
        { status: 400 }
      );
    }

    const payload = parsed.data;

    if (payload.action === "register_seller") {
      const created = await withStoreLock(async (state) => {
        const place = state.campus_places.find(
          (p) => p.id === payload.campus_place_id
        );
        if (!place) throw new Error("Selected campus location not found");

        const existing = state.sellers.find((s) => s.profile_id === user.id);
        if (existing) throw new Error("You already have a registered seller shop");

        const seller = {
          id: crypto.randomUUID(),
          profile_id: user.id,
          shop_name: payload.shop_name,
          seller_type: payload.seller_type,
          campus_place_id: place.id,
          campus_place_name: place.name,
          description: payload.description,
          operating_hours: payload.operating_hours,
          is_open: true,
          is_accepting_orders: true,
          is_verified: true, // Verified immediately in demo; super admin can toggle verification
          food_safety_pledge: payload.food_safety_pledge,
          rating_avg: 5.0,
          rating_count: 0,
          is_demo: false,
          created_at: new Date().toISOString(),
        };
        state.sellers.unshift(seller);

        // Elevate profile role to seller if currently student so seller dashboard works seamlessly
        const prof = state.profiles.find((p) => p.id === user.id);
        if (prof && prof.role === "student") {
          prof.role = "seller";
        }

        if (payload.seller_type === "festival") {
          const activeFest = state.festivals.find((f) => f.is_active);
          if (activeFest) {
            state.festival_stalls.push({
              id: crypto.randomUUID(),
              festival_id: activeFest.id,
              seller_id: seller.id,
              stall_number:
                payload.stall_number ||
                `F-${Math.floor(10 + Math.random() * 89)}`,
              category: "Student Festival Stall",
              location_id: place.id,
              is_approved: true,
            });
          }
        }

        return seller;
      });

      emitRealtimeEvent("sellers", "insert", created);
      return NextResponse.json({ seller: created }, { status: 201 });
    }

    if (payload.action === "toggle_accepting") {
      const updated = await withStoreLock(async (state) => {
        const seller = state.sellers.find((s) => s.id === payload.seller_id);
        if (!seller) throw new Error("Seller not found");
        if (
          seller.profile_id !== user.id &&
          user.role !== "super_admin"
        ) {
          throw new Error("Unauthorized");
        }
        seller.is_open = payload.is_open;
        seller.is_accepting_orders = payload.is_accepting_orders;
        if (payload.operating_hours)
          seller.operating_hours = payload.operating_hours;
        return seller;
      });
      emitRealtimeEvent("sellers", "update", updated);
      return NextResponse.json({ seller: updated });
    }

    if (payload.action === "add_product") {
      const product = await withStoreLock(async (state) => {
        const seller = state.sellers.find((s) => s.id === payload.seller_id);
        if (!seller) throw new Error("Seller not found");
        if (seller.profile_id !== user.id && user.role !== "super_admin") {
          throw new Error("Unauthorized");
        }
        const created = {
          id: crypto.randomUUID(),
          seller_id: seller.id,
          name: payload.name,
          category: payload.category,
          description: payload.description || `${payload.name} by ${seller.shop_name}`,
          image_url:
            payload.image_url ||
            "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80",
          price: payload.price,
          parcel_charge: payload.parcel_charge,
          is_veg: payload.is_veg,
          stock_qty: payload.stock_qty,
          is_available: payload.stock_qty > 0,
          prep_minutes: payload.prep_minutes,
          is_demo: false,
        };
        state.seller_products.unshift(created);
        return created;
      });
      emitRealtimeEvent("sellers", "update", product);
      return NextResponse.json({ product }, { status: 201 });
    }

    if (payload.action === "update_product") {
      const product = await withStoreLock(async (state) => {
        const p = state.seller_products.find(
          (sp) => sp.id === payload.product_id
        );
        if (!p) throw new Error("Product not found");
        const seller = state.sellers.find((s) => s.id === p.seller_id);
        if (
          seller?.profile_id !== user.id &&
          user.role !== "super_admin"
        ) {
          throw new Error("Unauthorized");
        }
        p.stock_qty = payload.stock_qty;
        p.is_available =
          payload.is_available !== undefined
            ? payload.is_available && payload.stock_qty > 0
            : payload.stock_qty > 0;
        if (payload.price !== undefined) p.price = payload.price;
        return p;
      });
      emitRealtimeEvent("sellers", "update", product);
      return NextResponse.json({ product });
    }

    if (payload.action === "place_seller_order") {
      const order = await withStoreLock(async (state) => {
        const seller = state.sellers.find((s) => s.id === payload.seller_id);
        if (!seller) throw new Error("Seller not found");
        const flagKey =
          seller.seller_type === "hostel"
            ? "hostel_marketplace"
            : seller.seller_type === "night"
            ? "night_marketplace"
            : "festival_marketplace";
        const flag = state.feature_flags.find((f) => f.key === flagKey);
        if (flag && !flag.enabled) {
          throw new Error(`${seller.seller_type} marketplace is currently disabled`);
        }

        // Playbook Engineering Rule 8: Hostel sellers are strictly pickup-only
        if (
          seller.seller_type === "hostel" &&
          payload.fulfillment_mode === "delivery"
        ) {
          throw new Error(
            "Hostel sellers are pickup-only. Delivery orders for hostel vendors are rejected."
          );
        }

        if (!seller.is_open || !seller.is_accepting_orders || !seller.is_verified) {
          throw new Error("This seller is currently closed or not accepting orders");
        }

        let foodSubtotal = 0;
        let parcelTotal = 0;
        const orderId = crypto.randomUUID();
        const items: SellerOrder["items"] = [];

        for (const reqItem of payload.items) {
          const prod = state.seller_products.find(
            (sp) => sp.id === reqItem.product_id && sp.seller_id === seller.id
          );
          if (!prod || !prod.is_available || prod.stock_qty < reqItem.quantity) {
            throw new Error(
              `${prod?.name || "Item"} is unavailable or insufficient stock`
            );
          }
        }

        for (const reqItem of payload.items) {
          const prod = state.seller_products.find(
            (sp) => sp.id === reqItem.product_id
          )!;
          prod.stock_qty -= reqItem.quantity;
          if (prod.stock_qty <= 0) {
            prod.stock_qty = 0;
            prod.is_available = false;
          }
          const lineTotal = (prod.price + prod.parcel_charge) * reqItem.quantity;
          foodSubtotal += prod.price * reqItem.quantity;
          parcelTotal += prod.parcel_charge * reqItem.quantity;
          items.push({
            id: crypto.randomUUID(),
            product_id: prod.id,
            product_name: prod.name,
            quantity: reqItem.quantity,
            unit_price: prod.price,
            parcel_charge: prod.parcel_charge,
            line_total: lineTotal,
          });
        }

        const deliveryFee =
          payload.fulfillment_mode === "delivery"
            ? state.platform_settings.base_delivery_fee
            : 0;
        const totalAmount = foodSubtotal + parcelTotal + deliveryFee;
        const randCode = Math.random().toString(36).slice(2, 6).toUpperCase();
        const orderNumber = `SL-${randCode}`;
        const now = new Date().toISOString();

        const dropPlace = payload.delivery_place_id
          ? state.campus_places.find((p) => p.id === payload.delivery_place_id)
          : null;

        const createdOrder: SellerOrder = {
          id: orderId,
          order_number: orderNumber,
          student_id: user.id,
          student_name: user.full_name,
          seller_id: seller.id,
          seller_name: seller.shop_name,
          fulfillment_mode: payload.fulfillment_mode,
          delivery_place_id: payload.delivery_place_id || null,
          delivery_place_name: dropPlace?.name || null,
          delivery_address_note: payload.delivery_address_note || null,
          status: "pending",
          payment_method: payload.payment_method,
          food_subtotal: foodSubtotal,
          parcel_total: parcelTotal,
          delivery_fee: deliveryFee,
          total_amount: totalAmount,
          qr_token: `QR-SL-${randCode}`,
          items,
          is_demo: true,
          created_at: now,
        };

        state.seller_orders.unshift(createdOrder);

        // Notify seller and student
        state.notifications.unshift({
          id: crypto.randomUUID(),
          user_id: seller.profile_id,
          event_type: "seller_order_received",
          title: `New Shop Order: ${orderNumber}`,
          message: `${user.full_name} ordered from ${seller.shop_name} (₹${totalAmount}).`,
          link: "/seller",
          is_read: false,
          created_at: now,
        });
        state.notifications.unshift({
          id: crypto.randomUUID(),
          user_id: user.id,
          event_type: "order_confirmed",
          title: `Seller Order Placed: ${orderNumber}`,
          message: `Your order with ${seller.shop_name} has been submitted.`,
          link: "/orders",
          is_read: false,
          created_at: now,
        });

        return createdOrder;
      });

      emitRealtimeEvent("seller_orders", "insert", order);
      emitRealtimeEvent("notifications", "insert");
      return NextResponse.json({ order }, { status: 201 });
    }

    if (payload.action === "update_seller_order_status") {
      const order = await withStoreLock(async (state) => {
        const so = state.seller_orders.find((o) => o.id === payload.order_id);
        if (!so) throw new Error("Seller order not found");
        const seller = state.sellers.find((s) => s.id === so.seller_id);
        if (seller?.profile_id !== user.id && user.role !== "super_admin") {
          throw new Error("Unauthorized");
        }
        so.status = payload.status;
        state.notifications.unshift({
          id: crypto.randomUUID(),
          user_id: so.student_id,
          event_type: "seller_order_update",
          title: `${so.seller_name}: Order ${payload.status.toUpperCase()}`,
          message: `Order ${so.order_number} is now ${payload.status}.`,
          link: "/orders",
          is_read: false,
          created_at: new Date().toISOString(),
        });
        return so;
      });

      emitRealtimeEvent("seller_orders", "update", order);
      emitRealtimeEvent("notifications", "insert");
      return NextResponse.json({ order });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Seller operation failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
