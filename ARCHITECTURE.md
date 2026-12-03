# CampusBite Architecture (`ARCHITECTURE.md`)

**Target Campus:** Amrita Vishwa Vidyapeetham, Coimbatore (Ettimadai Campus)  
**Tagline:** *Your Campus. Your Food. Your Earnings.*

---

## 1. Repository Structure

```text
campusbite/
├── .github/workflows/ci.yml        # GitHub Actions CI: lint, typecheck, unit tests, build
├── public/icon.svg                 # PWA installable vector icon
├── supabase/
│   ├── migrations/
│   │   ├── 001_initial_schema.sql          # Core tables, UUID PKs, FKs, indexes, table uq index
│   │   ├── 002_rls_and_rpcs.sql            # RLS policies, Realtime pub, atomic PL/pgSQL RPCs
│   │   └── 003_playbook_hardening.sql      # feature_flags, audit_log, order_events, incidents, state machine trigger
│   └── seed.ts                     # Idempotent Supabase demo data seeder (npx tsx supabase/seed.ts)
├── src/
│   ├── app/
│   │   ├── page.tsx                # Student Home (greeting, search, QuickBite slots, featured, markets)
│   │   ├── canteen/page.tsx        # Smart Amritha Canteen, 3 ordering modes, QuickBite & Table Booking
│   │   ├── explore/page.tsx        # Hostel (pickup-only), Night & Festival marketplaces
│   │   ├── orders/page.tsx         # Orders, HMAC-signed QR tickets, live GPS, seal confirm & tamper report
│   │   ├── map/page.tsx            # Google Maps Satellite (with Demo Coordinate Explorer fallback)
│   │   ├── delivery/page.tsx       # Delivery Partner Hub, batching, atomic claims, leaderboard
│   │   ├── seller/page.tsx         # Canteen Admin & Hostel/Night/Festival Seller Portal
│   │   ├── admin/page.tsx          # Super Admin: Feature Flags, Verifications, Map Verify, Incidents, Audit Log
│   │   ├── presentation/page.tsx   # Hackathon Research (n=135 survey) & Pitch Deck
│   │   ├── profile/page.tsx        # Role Hub, addresses, reward ledger, complaints, Legal link
│   │   ├── legal/page.tsx          # Pilot Terms, Privacy Policy, Partner Terms, Data Deletion Request
│   │   ├── manifest.ts             # PWA Web Manifest
│   │   └── api/                    # Server-side validated Route Handlers
│   │       ├── admin/route.ts
│   │       ├── auth/session/route.ts
│   │       ├── canteen/route.ts
│   │       ├── delivery/route.ts
│   │       ├── health/route.ts
│   │       ├── map/route.ts
│   │       ├── orders/route.ts
│   │       ├── payments/webhook/route.ts
│   │       ├── realtime/route.ts
│   │       ├── sellers/route.ts
│   │       ├── student/extras/route.ts
│   │       └── tables/route.ts
│   ├── components/                 # Modular client UI components + AppProvider (SSE + Toast + Cart)
│   ├── lib/
│   │   ├── constants.ts            # n=135 survey stats, campus center, table slots
│   │   ├── demo-data.ts            # Seeded demo profiles, sample menu, demo coordinates (is_demo=true)
│   │   ├── domain/
│   │   │   └── order-state-machine.ts  # Order status transition validator + HMAC-SHA256 QR signer
│   │   ├── env.ts                  # Zod-validated env config & institutional domain helper
│   │   ├── logger.ts               # Structured JSON logger with secret redaction
│   │   ├── payments/provider.ts    # PaymentProvider interface (DemoMock + Razorpay stub)
│   │   ├── rate-limit.ts           # Sliding-window rate limiter
│   │   ├── realtime-bus.ts         # Global EventEmitter for SSE live updates
│   │   ├── store.ts                # Mutex-locked local persistent store (data/demo-store.json)
│   │   ├── supabase/               # browser, server & service-role admin clients
│   │   └── utils.ts                # cn, formatINR, haversineMeters, computePartnerLevel
│   └── types/database.ts           # Shared TypeScript interfaces matching PostgreSQL schema
└── tests/
    ├── unit/playbook-rules.test.ts # Vitest unit tests (state machine, signed QR, rate limit, Haversine)
    └── e2e-workflows.ts            # 10 end-to-end API workflow & concurrency race tests
```

---

## 2. Database Schema Summary

- **Identity & Governance:** `profiles`, `user_addresses`, `feature_flags`, `audit_log`, `complaints`, `platform_settings`
- **Campus Mapping:** `campus_places` (`verified`, `accuracy_m`, `collected_by`, `verified_by`, `is_demo`), `hostels`, `drop_points`
- **Canteen & QuickBite:** `canteens`, `food_categories`, `food_items`, `pickup_slots`, `orders` (`idempotency_key` UNIQUE), `order_items`, `order_events`, `tables`, `reservations` (`uq_active_table_reservation`)
- **Delivery & Safety:** `delivery_partners`, `delivery_batches`, `delivery_requests` (`seal_number`, `handover_otp`, `seal_intact_confirmed`), `delivery_locations`, `incidents`
- **Marketplaces & Engagement:** `sellers` (`display_name`, `exact_pickup_spot`, no phone numbers for hostel sellers), `seller_products`, `seller_orders`, `seller_order_items`, `festivals`, `festival_stalls`, `notifications`, `reviews`, `reward_transactions`

---

## 3. Core Engineering Conventions

1. **Dual-Mode Execution:** Automatically uses hosted Supabase when `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are configured; falls back transparently to a mutex-serialized persistent store (`data/demo-store.json`) + SSE (`/api/realtime`) with a visible **DEMO MODE** banner when keys are absent.
2. **Server-Side Authority:** Prices, parcel charges, delivery rewards, point discounts, and roles are always computed/verified on the server.
3. **Atomic Concurrency:** Stock deductions, slot capacity, single-winner delivery claims (`409` on race), and table reservations (`409` on overlap) run atomically under PostgreSQL RPCs / mutex lock.
4. **Order State Machine & Idempotency:** `enforce_order_status_transition()` in SQL and `assertValidOrderTransition()` in TypeScript reject illegal status jumps; `idempotency_key` deduplicates double-tap submissions.
5. **Hostel Privacy & Delivery Safety:** Hostel sellers are strictly pickup-only (delivery rejected on server with `400`), store no public phone numbers, and reveal `exact_pickup_spot` only to buyers with an `accepted`/`preparing`/`ready`/`delivered` order.
6. **QR Verification:** QuickBite QR tokens are HMAC-SHA256 signed (`CBQR-<ORDER>-<SIG8>`).
