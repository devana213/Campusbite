/**
 * End-to-End Workflow Verification for CampusBite (Tests 1 through 10)
 * Run against a running server (default: http://localhost:3000)
 */
import assert from "node:assert/strict";

const BASE = process.env.CAMPUSBITE_TEST_URL || "http://localhost:3000";

class CookieClient {
  private cookie = "";

  async fetch(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    if (this.cookie) headers.set("cookie", this.cookie);
    if (init.body && !headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }
    const res = await fetch(`${BASE}${path}`, { ...init, headers });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) {
      const pair = setCookie.split(";")[0];
      if (pair) this.cookie = pair;
    }
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
  }
}

async function runTests() {
  console.log(`Running CampusBite E2E Tests against ${BASE}...\n`);

  const student = new CookieClient();
  const student2 = new CookieClient();
  const partner1 = new CookieClient();
  const partner2 = new CookieClient();
  const canteenAdmin = new CookieClient();
  const newSeller = new CookieClient();
  const superAdmin = new CookieClient();

  // TEST 1: Student registers, logs in, browses canteen menu and places an order
  const uniqueEmail = `test.student.${Date.now()}@cb.amrita.edu`;
  const regRes = await student.fetch("/api/auth/session", {
    method: "POST",
    body: JSON.stringify({
      action: "register",
      email: uniqueEmail,
      password: "Password123",
      full_name: "Test Student E2E",
      role: "student",
      hostel_block: "Agasthya Bhavanam",
    }),
  });
  assert.equal(regRes.status, 201, "Student registration failed");

  const loginRes = await student.fetch("/api/auth/session", {
    method: "POST",
    body: JSON.stringify({
      action: "login",
      email: uniqueEmail,
      password: "Password123",
    }),
  });
  assert.equal(loginRes.status, 200, "Student login failed");

  const menuRes = await student.fetch("/api/canteen");
  assert.equal(menuRes.status, 200);
  const canteen = menuRes.data.canteens[0];
  const availableItem = menuRes.data.food_items.find(
    (f: { is_available: boolean; stock_qty: number }) =>
      f.is_available && f.stock_qty >= 5
  );
  assert.ok(availableItem, "Expected available food item in menu");

  const dineInOrder = await student.fetch("/api/orders", {
    method: "POST",
    body: JSON.stringify({
      canteen_id: canteen.id,
      ordering_mode: "order_eat",
      items: [{ food_item_id: availableItem.id, quantity: 1 }],
      payment_method: "upi",
    }),
  });
  assert.equal(dineInOrder.status, 201, "TEST 1 order creation failed");
  console.log("✓ TEST 1 passed: Student registration, login, browse & dine-in order");

  // TEST 2: Student books food in advance (QuickBite), selects pickup slot, receives signed QR & tests idempotency
  const openSlot = menuRes.data.pickup_slots.find(
    (s: { is_active: boolean; booked_count: number; max_capacity: number }) =>
      s.is_active && s.booked_count < s.max_capacity
  );
  assert.ok(openSlot, "Expected open QuickBite slot");
  const idemKey = `idem-${Date.now()}`;
  const quickBiteOrder = await student.fetch("/api/orders", {
    method: "POST",
    body: JSON.stringify({
      canteen_id: canteen.id,
      ordering_mode: "schedule_collect",
      pickup_slot_id: openSlot.id,
      idempotency_key: idemKey,
      items: [{ food_item_id: availableItem.id, quantity: 1 }],
      payment_method: "upi",
    }),
  });
  assert.equal(quickBiteOrder.status, 201, "TEST 2 QuickBite order failed");
  assert.ok(
    quickBiteOrder.data.order.qr_token.startsWith("CBQR-"),
    "Expected HMAC signed CBQR- token on QuickBite order"
  );
  // Replay same idempotency_key (double-tap) -> returns same order with status 200
  const replayOrder = await student.fetch("/api/orders", {
    method: "POST",
    body: JSON.stringify({
      canteen_id: canteen.id,
      ordering_mode: "schedule_collect",
      pickup_slot_id: openSlot.id,
      idempotency_key: idemKey,
      items: [{ food_item_id: availableItem.id, quantity: 1 }],
      payment_method: "upi",
    }),
  });
  assert.equal(replayOrder.status, 200);
  assert.equal(replayOrder.data.order.id, quickBiteOrder.data.order.id);
  console.log(
    `✓ TEST 2 passed: QuickBite signed QR (${quickBiteOrder.data.order.qr_token}) + idempotency deduplication`
  );

  // TEST 3: Canteen administrator changes stock and student menu updates in real time
  await canteenAdmin.fetch("/api/auth/session", {
    method: "POST",
    body: JSON.stringify({
      action: "demo_switch",
      email: "canteen.admin@cb.amrita.edu",
    }),
  });

  // Open SSE stream briefly to verify real-time broadcast
  const sseAbort = new AbortController();
  const ssePromise = fetch(`${BASE}/api/realtime`, { signal: sseAbort.signal }).then(
    async (res) => {
      const reader = res.body?.getReader();
      if (!reader) return "";
      let text = "";
      for (let i = 0; i < 4; i++) {
        const chunk = await reader.read();
        if (chunk.done) break;
        text += new TextDecoder().decode(chunk.value);
        if (text.includes("food_items")) break;
      }
      return text;
    }
  ).catch(() => "");

  await new Promise((r) => setTimeout(r, 250));
  const stockUpdate = await canteenAdmin.fetch("/api/canteen", {
    method: "POST",
    body: JSON.stringify({
      action: "update_stock",
      food_item_id: availableItem.id,
      stock_qty: 0,
      is_available: false,
    }),
  });
  assert.equal(stockUpdate.status, 200, "Stock update failed");
  const sseLog = await Promise.race([
    ssePromise,
    new Promise<string>((r) => setTimeout(() => r(""), 1500)),
  ]);
  sseAbort.abort();
  assert.ok(
    sseLog.includes("food_items"),
    "Expected SSE realtime event for food_items stock update"
  );

  const afterMenu = await student.fetch("/api/canteen");
  const updatedItem = afterMenu.data.food_items.find(
    (f: { id: string }) => f.id === availableItem.id
  );
  assert.equal(updatedItem.is_available, false, "Item should be marked unavailable");

  // Restore stock for subsequent tests
  await canteenAdmin.fetch("/api/canteen", {
    method: "POST",
    body: JSON.stringify({
      action: "update_stock",
      food_item_id: availableItem.id,
      stock_qty: 25,
      is_available: true,
    }),
  });
  console.log("✓ TEST 3 passed: Real-time stock update & SSE broadcast verified");

  // TEST 4: Student places a delivery order and eligible partners receive the request
  const mapRes = await student.fetch("/api/map");
  const dropPlace = mapRes.data.places.find(
    (p: { category: string }) => p.category === "hostel"
  );
  const deliveryOrder = await student.fetch("/api/orders", {
    method: "POST",
    body: JSON.stringify({
      canteen_id: canteen.id,
      ordering_mode: "order_deliver",
      delivery_place_id: dropPlace.id,
      delivery_address_note: "E2E Test Gate",
      items: [{ food_item_id: availableItem.id, quantity: 1 }],
      payment_method: "upi",
    }),
  });
  assert.equal(deliveryOrder.status, 201, "Delivery order creation failed");
  const reqId = deliveryOrder.data.deliveryRequest.id;
  assert.ok(reqId, "Expected delivery request created");

  await partner1.fetch("/api/auth/session", {
    method: "POST",
    body: JSON.stringify({
      action: "demo_switch",
      email: "karthik.delivery@cb.amrita.edu",
    }),
  });
  await partner2.fetch("/api/auth/session", {
    method: "POST",
    body: JSON.stringify({
      action: "demo_switch",
      email: "rohan.delivery@cb.amrita.edu",
    }),
  });

  const partnerView = await partner1.fetch("/api/delivery");
  assert.ok(
    partnerView.data.openRequests.some((r: { id: string }) => r.id === reqId),
    "Partner should see newly created open delivery request"
  );
  console.log("✓ TEST 4 passed: Delivery order visible to online eligible partners");

  // TEST 5: Two delivery partners attempt to accept the same request simultaneously -> ONLY ONE succeeds
  const [claim1, claim2] = await Promise.all([
    partner1.fetch("/api/delivery", {
      method: "POST",
      body: JSON.stringify({ action: "claim", request_id: reqId }),
    }),
    partner2.fetch("/api/delivery", {
      method: "POST",
      body: JSON.stringify({ action: "claim", request_id: reqId }),
    }),
  ]);
  const statuses = [claim1.status, claim2.status].sort();
  assert.deepEqual(
    statuses,
    [200, 409],
    `Expected exactly one 200 and one 409 conflict, got ${statuses}`
  );
  const winner = claim1.status === 200 ? partner1 : partner2;
  console.log("✓ TEST 5 passed: Concurrent delivery claim race -> strictly 1 winner (200 vs 409)");

  // TEST 6: Partner completes pickup & delivery, student sees status update
  const pickRes = await winner.fetch("/api/delivery", {
    method: "POST",
    body: JSON.stringify({
      action: "update_status",
      request_id: reqId,
      status: "picked_up",
    }),
  });
  assert.equal(pickRes.status, 200);

  const locDuringRes = await student.fetch(
    `/api/delivery?orderId=${deliveryOrder.data.order.id}`
  );
  assert.equal(locDuringRes.data.trackingActive, true);

  const compRes = await winner.fetch("/api/delivery", {
    method: "POST",
    body: JSON.stringify({
      action: "update_status",
      request_id: reqId,
      status: "completed",
    }),
  });
  assert.equal(compRes.status, 200);

  const studentOrdersAfter = await student.fetch("/api/orders");
  const deliveredOrder = studentOrdersAfter.data.orders.find(
    (o: { id: string }) => o.id === deliveryOrder.data.order.id
  );
  assert.equal(deliveredOrder.status, "delivered");

  const locAfterRes = await student.fetch(
    `/api/delivery?orderId=${deliveryOrder.data.order.id}`
  );
  assert.equal(
    locAfterRes.data.trackingActive,
    false,
    "Location sharing must stop after delivery completion"
  );
  console.log("✓ TEST 6 passed: Pickup -> Delivered lifecycle & location privacy verified");

  // TEST 7: Hostel seller registers, adds products, and receives an order
  await newSeller.fetch("/api/auth/session", {
    method: "POST",
    body: JSON.stringify({
      action: "register",
      email: `hostel.seller.${Date.now()}@cb.amrita.edu`,
      password: "Password123",
      full_name: "Hostel Baker E2E",
      role: "seller",
    }),
  });
  const regSeller = await newSeller.fetch("/api/sellers", {
    method: "POST",
    body: JSON.stringify({
      action: "register_seller",
      shop_name: `E2E Hostel Bites ${Date.now()}`,
      seller_type: "hostel",
      campus_place_id: dropPlace.id,
      description: "Fresh campus baked treats",
      operating_hours: "06:00 PM – 10:00 PM",
      food_safety_pledge: true,
    }),
  });
  assert.equal(regSeller.status, 201, "Seller shop registration failed");

  const addProd = await newSeller.fetch("/api/sellers", {
    method: "POST",
    body: JSON.stringify({
      action: "add_product",
      seller_id: regSeller.data.seller.id,
      name: "Oreo Milkshake",
      category: "Drinks",
      price: 50,
      stock_qty: 10,
    }),
  });
  assert.equal(addProd.status, 201);

  const sellerOrderRes = await student.fetch("/api/sellers", {
    method: "POST",
    body: JSON.stringify({
      action: "place_seller_order",
      seller_id: regSeller.data.seller.id,
      fulfillment_mode: "pickup",
      payment_method: "upi",
      items: [{ product_id: addProd.data.product.id, quantity: 1 }],
    }),
  });
  assert.equal(sellerOrderRes.status, 201);

  // Playbook Rule 8: Delivery orders for hostel sellers MUST be rejected on server
  const blockedHostelDelivery = await student.fetch("/api/sellers", {
    method: "POST",
    body: JSON.stringify({
      action: "place_seller_order",
      seller_id: regSeller.data.seller.id,
      fulfillment_mode: "delivery",
      payment_method: "upi",
      items: [{ product_id: addProd.data.product.id, quantity: 1 }],
    }),
  });
  assert.equal(blockedHostelDelivery.status, 400, "Hostel delivery must be rejected");
  console.log("✓ TEST 7 passed: Hostel seller pickup-only enforced & order placed");

  // TEST 8: Campus map data, demo location labelling & verified flag check
  assert.ok(mapRes.data.places.length >= 8, "Expected campus places");
  assert.ok(
    mapRes.data.places.some((p: { verified: boolean }) => p.verified === false),
    "Unverified demo locations must be marked verified: false"
  );
  console.log("✓ TEST 8 passed: Campus map places & verification labelling");

  // TEST 9: Student reserves a table and same table cannot be booked twice for overlapping slot
  const table = menuRes.data.tables.find(
    (t: { status: string; capacity: number }) =>
      t.status === "available" && t.capacity >= 2
  );
  assert.ok(table, "Expected available table");

  await student2.fetch("/api/auth/session", {
    method: "POST",
    body: JSON.stringify({
      action: "demo_switch",
      email: "meera.student@cb.amrita.edu",
    }),
  });

  const uniqueSlot = `07:30 PM – 08:00 PM`;
  const [res1, res2] = await Promise.all([
    student.fetch("/api/tables", {
      method: "POST",
      body: JSON.stringify({
        table_id: table.id,
        slot_label: uniqueSlot,
        party_size: 2,
      }),
    }),
    student2.fetch("/api/tables", {
      method: "POST",
      body: JSON.stringify({
        table_id: table.id,
        slot_label: uniqueSlot,
        party_size: 2,
      }),
    }),
  ]);
  const tableStatuses = [res1.status, res2.status].sort();
  assert.deepEqual(
    tableStatuses,
    [201, 409],
    `Expected one 201 and one 409 double-booking block, got ${tableStatuses}`
  );
  console.log("✓ TEST 9 passed: Table reservation double-booking blocked (201 vs 409)");

  // TEST 10: Admin manages stock, pickup capacity, sellers & orders
  await superAdmin.fetch("/api/auth/session", {
    method: "POST",
    body: JSON.stringify({
      action: "demo_switch",
      email: "super.admin@cb.amrita.edu",
    }),
  });
  const adminOverview = await superAdmin.fetch("/api/admin");
  assert.equal(adminOverview.status, 200);
  assert.ok(adminOverview.data.orders.length > 0);

  const slotRes = await canteenAdmin.fetch("/api/canteen", {
    method: "POST",
    body: JSON.stringify({
      action: "upsert_slot",
      slot_id: openSlot.id,
      canteen_id: canteen.id,
      label: openSlot.label,
      start_time: openSlot.start_time,
      end_time: openSlot.end_time,
      max_capacity: openSlot.max_capacity + 5,
      is_active: true,
    }),
  });
  assert.equal(slotRes.status, 200);

  const verifySellerRes = await superAdmin.fetch("/api/admin", {
    method: "POST",
    body: JSON.stringify({
      action: "verify_seller",
      seller_id: regSeller.data.seller.id,
      is_verified: true,
    }),
  });
  assert.equal(verifySellerRes.status, 200);

  // Playbook State Machine: illegal backward status transition rejected
  const illegalJump = await canteenAdmin.fetch("/api/orders", {
    method: "PATCH",
    body: JSON.stringify({
      order_id: deliveryOrder.data.order.id,
      action: "update_status",
      status: "pending",
    }),
  });
  assert.equal(illegalJump.status, 400, "Illegal status transition must be rejected");

  // Playbook Feature Flag Switchboard check
  const flagOff = await superAdmin.fetch("/api/admin", {
    method: "POST",
    body: JSON.stringify({
      action: "toggle_feature_flag",
      key: "student_delivery",
      enabled: false,
    }),
  });
  assert.equal(flagOff.status, 200);
  const flagOn = await superAdmin.fetch("/api/admin", {
    method: "POST",
    body: JSON.stringify({
      action: "toggle_feature_flag",
      key: "student_delivery",
      enabled: true,
    }),
  });
  assert.equal(flagOn.status, 200);
  console.log("✓ TEST 10 passed: Admin, state machine guard & feature flags verified");

  console.log("\nALL 10 CAMPUSBITE E2E WORKFLOW TESTS PASSED!");
}

runTests().catch((err) => {
  console.error("\nE2E TEST FAILED:", err);
  process.exit(1);
});
