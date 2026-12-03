import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { emitRealtimeEvent } from "@/lib/realtime-bus";
import { getDemoState, withStoreLock } from "@/lib/store";
import { todayISODate } from "@/lib/utils";

const reserveSchema = z.object({
  table_id: z.string().min(1),
  slot_label: z.string().min(3),
  slot_date: z.string().optional(),
  party_size: z.number().int().min(1).max(12),
});

const patchTableSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("cancel_reservation"),
    reservation_id: z.string().min(1),
  }),
  z.object({
    action: z.literal("set_table_status"),
    table_id: z.string().min(1),
    status: z.enum(["available", "occupied", "maintenance"]),
  }),
  z.object({
    action: z.literal("add_table"),
    canteen_id: z.string().min(1),
    table_code: z.string().min(2),
    capacity: z.number().int().min(1).max(12),
    zone: z.string().min(2),
  }),
]);

export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date") || todayISODate();
  const state = await getDemoState();
  return NextResponse.json({
    tables: state.tables,
    reservations: state.reservations.filter((r) => r.slot_date === date),
  });
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse || !user) {
    return NextResponse.json(
      { error: errorResponse?.error || "Login required" },
      { status: errorResponse?.status || 401 }
    );
  }

  try {
    const body = await req.json();
    const parsed = reserveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid booking" },
        { status: 400 }
      );
    }

    const { table_id, slot_label, party_size } = parsed.data;
    const slotDate = parsed.data.slot_date || todayISODate();

    const result = await withStoreLock(async (state) => {
      const table = state.tables.find((t) => t.id === table_id);
      if (!table) throw new Error("Table not found");
      if (table.status === "maintenance") {
        throw new Error("This table is currently under maintenance");
      }
      if (party_size > table.capacity) {
        throw new Error(
          `Table ${table.table_code} seats at most ${table.capacity} people`
        );
      }

      // Atomic double-booking prevention
      const existing = state.reservations.find(
        (r) =>
          r.table_id === table_id &&
          r.slot_date === slotDate &&
          r.slot_label === slot_label &&
          r.status === "confirmed"
      );
      if (existing) {
        return { conflict: true as const };
      }

      const now = new Date().toISOString();
      const reservation = {
        id: crypto.randomUUID(),
        table_id: table.id,
        table_code: table.table_code,
        table_zone: table.zone,
        student_id: user.id,
        student_name: user.full_name,
        slot_date: slotDate,
        slot_label,
        party_size,
        status: "confirmed" as const,
        booking_code: `TBL-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
        created_at: now,
      };
      state.reservations.unshift(reservation);

      state.notifications.unshift({
        id: crypto.randomUUID(),
        user_id: user.id,
        event_type: "table_booking_confirmed",
        title: `Table ${table.table_code} Reserved!`,
        message: `Booking ${reservation.booking_code} confirmed for ${slot_label} (${party_size} guests).`,
        link: "/canteen",
        is_read: false,
        created_at: now,
      });

      return { conflict: false as const, reservation };
    });

    if (result.conflict) {
      return NextResponse.json(
        {
          error:
            "Double booking prevented: this table is already reserved for the selected slot.",
        },
        { status: 409 }
      );
    }

    emitRealtimeEvent("reservations", "insert", result.reservation);
    emitRealtimeEvent("notifications", "insert");
    return NextResponse.json({ reservation: result.reservation }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Reservation failed";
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
    const parsed = patchTableSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request" },
        { status: 400 }
      );
    }

    const payload = parsed.data;
    const isStaff =
      user.role === "canteen_admin" || user.role === "super_admin";

    if (payload.action === "cancel_reservation") {
      const updated = await withStoreLock(async (state) => {
        const res = state.reservations.find(
          (r) => r.id === payload.reservation_id
        );
        if (!res) throw new Error("Reservation not found");
        if (!isStaff && res.student_id !== user.id) {
          throw new Error("You can only cancel your own reservation");
        }
        res.status = "cancelled";
        return res;
      });
      emitRealtimeEvent("reservations", "update", updated);
      return NextResponse.json({ reservation: updated });
    }

    if (!isStaff) {
      return NextResponse.json(
        { error: "Canteen admin permissions required" },
        { status: 403 }
      );
    }

    if (payload.action === "set_table_status") {
      const table = await withStoreLock(async (state) => {
        const t = state.tables.find((tb) => tb.id === payload.table_id);
        if (!t) throw new Error("Table not found");
        t.status = payload.status;
        return t;
      });
      emitRealtimeEvent("tables", "update", table);
      return NextResponse.json({ table });
    }

    if (payload.action === "add_table") {
      const table = await withStoreLock(async (state) => {
        if (state.tables.some((t) => t.table_code === payload.table_code)) {
          throw new Error("Table code already exists");
        }
        const created = {
          id: crypto.randomUUID(),
          canteen_id: payload.canteen_id,
          table_code: payload.table_code,
          capacity: payload.capacity,
          zone: payload.zone,
          status: "available" as const,
        };
        state.tables.push(created);
        return created;
      });
      emitRealtimeEvent("tables", "insert", table);
      return NextResponse.json({ table }, { status: 201 });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Operation failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
