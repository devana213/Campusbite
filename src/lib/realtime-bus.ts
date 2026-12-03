import { EventEmitter } from "events";

export interface RealtimeEvent {
  channel:
    | "food_items"
    | "orders"
    | "delivery_requests"
    | "delivery_locations"
    | "notifications"
    | "pickup_slots"
    | "reservations"
    | "seller_orders"
    | "sellers"
    | "tables";
  action: "insert" | "update" | "delete";
  payload?: unknown;
  timestamp: string;
}

const globalForBus = globalThis as unknown as {
  __campusbiteRealtimeBus?: EventEmitter;
};

export const realtimeBus: EventEmitter =
  globalForBus.__campusbiteRealtimeBus || new EventEmitter();

realtimeBus.setMaxListeners(100);

if (!globalForBus.__campusbiteRealtimeBus) {
  globalForBus.__campusbiteRealtimeBus = realtimeBus;
}

export function emitRealtimeEvent(
  channel: RealtimeEvent["channel"],
  action: RealtimeEvent["action"],
  payload?: unknown
) {
  const event: RealtimeEvent = {
    channel,
    action,
    payload,
    timestamp: new Date().toISOString(),
  };
  realtimeBus.emit("change", event);
}
