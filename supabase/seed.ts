/**
 * Supabase Seed Script for CampusBite
 * Usage: npx tsx supabase/seed.ts
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local
 */
import { createClient } from "@supabase/supabase-js";
import { createInitialDemoState } from "../src/lib/demo-data";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    console.error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Copy .env.example to .env.local first."
    );
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const demo = createInitialDemoState();

  console.log("Seeding platform settings...");
  await supabase.from("platform_settings").upsert(demo.platform_settings);

  console.log("Seeding campus_places (marked unverified demo locations)...");
  await supabase.from("campus_places").upsert(demo.campus_places);

  console.log("Seeding demo auth users and profiles...");
  for (const profile of demo.profiles) {
    const { data: created } = await supabase.auth.admin.createUser({
      email: profile.email,
      password: demo.passwords[profile.email] || "CampusBite@2026",
      email_confirm: true,
      user_metadata: { full_name: profile.full_name, role: profile.role },
    });

    await supabase.from("profiles").upsert({
      ...profile,
      auth_user_id: created?.user?.id || null,
    });
  }

  console.log("Seeding canteens, categories, menu items, slots, tables...");
  await supabase.from("canteens").upsert(demo.canteens);
  await supabase.from("food_categories").upsert(demo.food_categories);
  await supabase.from("food_items").upsert(
    demo.food_items.map((item) => {
      const { category_name, ...rest } = item;
      void category_name;
      return rest;
    })
  );
  await supabase.from("pickup_slots").upsert(demo.pickup_slots);
  await supabase.from("tables").upsert(demo.tables);

  console.log("Seeding delivery partners, sellers, products, festivals...");
  await supabase.from("delivery_partners").upsert(
    demo.delivery_partners.map((dp) => {
      const { full_name, ...rest } = dp;
      void full_name;
      return rest;
    })
  );
  await supabase.from("sellers").upsert(
    demo.sellers.map((s) => {
      const { campus_place_name, ...rest } = s;
      void campus_place_name;
      return rest;
    })
  );
  await supabase.from("seller_products").upsert(demo.seller_products);
  await supabase.from("festivals").upsert(demo.festivals);
  await supabase.from("festival_stalls").upsert(demo.festival_stalls);

  console.log("CampusBite Supabase seed complete!");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
