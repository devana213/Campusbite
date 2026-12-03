# CampusBite Build Playbook Checklist (`CHECKLIST.md`)

Status legend: `[x]` Implemented & verified | `[~]` Built with Demo/Stub Fallback (awaiting external keys/data) | `[ ]` Pending manual pilot inputs

## Session 0: Foundation
- [x] Next.js (App Router), TypeScript, Tailwind CSS, Lucide Icons, ESLint, Prettier
- [x] Mobile-first layout shell with 5-tab bottom navigation (`Home`, `Explore`, `Orders`, `Campus Map`, `Profile`) + role dashboards
- [x] Zod-validated environment configuration (`src/lib/env.ts`) and `.env.example`
- [x] Vitest unit test runner + GitHub Actions CI workflow (`.github/workflows/ci.yml`)
- [x] `README.md`, `ARCHITECTURE.md`, `CHECKLIST.md`, `HANDOFF.md`

## Session 1: Database, Authentication & RLS
- [x] Full PostgreSQL schema (`001_initial_schema.sql`, `002_rls_and_rpcs.sql`, `003_playbook_hardening.sql`)
- [x] Row Level Security policies across all tables
- [x] Seed script (`supabase/seed.ts`) with clearly labelled demo accounts (`is_demo = true`)
- [~] Hosted Supabase Auth OTP restriction (`isAllowedCampusEmail` helper ready; requires live Supabase project credentials in `.env.local`)
- [ ] Live Postgres RLS execution test against a hosted/local Supabase instance

## Session 2: Admin Core & Real Data Loading
- [x] Super Admin shell & route guards (`/admin`)
- [x] Feature-flag switchboard (`feature_flags` table + `/admin` UI + API enforcement)
- [x] Bulk `menu.json` import endpoint with validation report (`POST /api/canteen` `import_menu`)
- [x] User management (assign/verify sellers & delivery partners, suspend/unsuspend)
- [x] Audit log (`audit_log` + `/admin` Audit Log viewer)
- [ ] Real hand-verified menus & dish photos for all 3 campus canteens

## Session 3: Live Canteen Menu (Student Side)
- [x] Student Home with greeting, search, QuickBite slots, featured & popular items
- [x] Digital menu by 7 categories with veg/non-veg indicator, parcel charge & sold-out states
- [x] Real-time stock sync via SSE (`/api/realtime`) & Supabase Realtime SQL publication
- [x] Staff stock editor with audit entries

## Session 4: Cart, Ordering & QuickBite
- [x] Cart & Checkout with 3 ordering modes + complete transparent price breakdown
- [x] Configurable QuickBite pickup slots with capacity caps
- [x] Idempotent order creation (`idempotency_key`) + atomic stock/slot decrement
- [x] HMAC-SHA256 signed QR tokens (`CBQR-...`) + staff QR verification screen
- [x] Concurrency & idempotency tests passing

## Session 5: Seller & Canteen Dashboards, Order Flow, Notifications
- [x] Live order queue + Order state machine (illegal transitions rejected)
- [x] Product management + accepting-orders toggle + sales analytics
- [x] In-app notifications for order lifecycle events
- [ ] Optional `pg_cron` auto-expiry job & VAPID Web Push keys (requires Supabase `pg_cron` + VAPID keys)

## Session 6: Campus Map & Verified Places
- [x] Google Maps JS API component (Satellite & Road views, Directions, Geolocation)
- [x] Category filters (`canteen`, `hostel`, `academic`, `shop`, `festival_stall`, `pickup_point`)
- [x] CSV import for campus coordinates (`POST /api/map` `import_csv`)
- [x] Unverified coordinates strictly labelled `Demo Location` (`verified: false`)
- [~] Demo Coordinate Explorer fallback active when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is unset

## Session 7: Hostel & Night Marketplaces
- [x] Seller registration with Food Safety Pledge & admin verification
- [x] Hostel sellers: pickup-only enforced on server (`400` on delivery), no phone numbers stored, `display_name` used, `exact_pickup_spot` hidden until accepted
- [x] Night section hides closed or paused vendors automatically

## Session 8: Table Booking
- [x] Table management for canteen staff (`available`, `occupied`, `maintenance`)
- [x] Atomic table reservation preventing double-booking (`409 Conflict` tested)

## Session 9: Student Delivery, Sealing & Live Tracking
- [x] Partner onboarding, online/offline toggle, atomic single-winner `claim` (`409` on race)
- [x] Sealing (`seal_number`), `handover_otp`, `confirm_seal`, and `report_tampering` (auto-suspends partner + creates `incidents` row + admin "Forward to College" / "Resolve & Unsuspend")
- [x] Privacy-scoped live location tracking (stops automatically upon completion/cancellation)

## Session 10 & 11: Batch Delivery, Gamification & Festivals
- [x] Automatic compatible batch delivery bundling + accept-batch workflow
- [x] Points, streaks, Bronze/Silver/Gold tiers, badges & weekly leaderboard
- [x] Festival activation/deactivation toggle + temporary festival stalls

## Session 12: Payments & Refunds
- [x] `PaymentProvider` interface (`DemoMockPaymentProvider` + `RazorpayStubProvider`)
- [x] Idempotent webhook handler (`/api/payments/webhook`)
- [~] `online_payments` feature flag defaulted OFF until Razorpay test/live keys are provided

## Session 13 & 14: Hardening, Legal, PWA & Deployment
- [x] Sliding-window rate limiting on ordering (`src/lib/rate-limit.ts`) & structured logger (`src/lib/logger.ts`)
- [x] PWA Web Manifest (`src/app/manifest.ts`) & SVG icon (`public/icon.svg`)
- [x] Legal drafts (`/legal`: Terms, Privacy, Partner Terms, Data Deletion ticket)
- [x] Hackathon / Information page (`/presentation`) with `n=135` survey sample disclosures
- [ ] Playwright browser test suite (API E2E suite implemented; browser Playwright specs & Vercel live deploy pending external Supabase/Maps keys)
