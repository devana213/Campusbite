# CampusBite Handover Document (`HANDOFF.md`)

**Date:** 2026-12-04  
**Repository Path:** `D:\campusbite`  
**GitHub Profile Provided:** `https://github.com/devana213` (no `campusbite` remote repository exists under `devana213` yet; local git repo is ready on branch `master` to push once created)

---

## 1. What Was Built

All core software modules across **Sessions 0–14** of the CampusBite Build Playbook have been implemented in `D:\campusbite`:

- **Foundation & Tooling:** Next.js 16.5 (App Router, TypeScript, Tailwind CSS), Lucide icons, Zod env validation, ESLint, Prettier, Vitest unit tests, and GitHub Actions CI (`.github/workflows/ci.yml`).
- **Database Migrations & Security:** Three PostgreSQL migrations (`001_initial_schema.sql`, `002_rls_and_rpcs.sql`, `003_playbook_hardening.sql`) covering RLS, atomic RPCs, `feature_flags`, `audit_log`, `order_events`, `incidents`, `idempotency_key`, `enforce_order_status_transition()` trigger, and `supabase/seed.ts`.
- **Dual-Mode Local Persistence & Realtime:** Mutex-locked persistent store (`src/lib/store.ts`) + SSE (`/api/realtime`) with a visible **DEMO MODE** banner when hosted Supabase keys are absent.
- **Student Experience:** Home (`/`), Smart Canteen & Table Booking (`/canteen`), Marketplaces (`/explore`), Orders & QR Tickets (`/orders`), Satellite Map (`/map`), Profile & Legal (`/profile`, `/legal`), and Survey & Pitch Dashboard (`/presentation`).
- **Playbook Engineering Rules Enforced:**
  - HMAC-SHA256 signed QR tokens (`CBQR-...`) verified at counter.
  - Idempotent order creation (`idempotency_key`) deduplicating double-taps.
  - Server-side & DB-trigger Order State Machine rejecting illegal transitions.
  - Super Admin Feature-Flag Switchboard & Audit Log (`/admin`).
  - Hostel Seller Privacy: strictly pickup-only (delivery rejected on server with HTTP 400), no phone numbers exposed, `display_name` used, `exact_pickup_spot` hidden until order acceptance.
  - Delivery Safety: `seal_number`, `handover_otp`, `confirm_seal`, `report_tampering` (auto-suspends partner pending admin incident review), and privacy-scoped live GPS sharing.
  - Bulk imports: `menu.json` import (`POST /api/canteen`) and CSV campus coordinates import (`POST /api/map`).
  - Payment Provider abstraction (`DemoMockPaymentProvider`, `RazorpayStubProvider`) + idempotent webhook (`/api/payments/webhook`).

---

## 2. What Was Tested & Exact Results

All checks below ran **after the final code edit**:

| Check | Command | Result |
| --- | --- | --- |
| ESLint | `npm run lint` | **Passed** (0 errors, 0 warnings) |
| TypeScript Check | `npm run typecheck` | **Passed** (`tsc --noEmit`, 0 errors) |
| Unit Tests (Vitest) | `npm test` | **Passed** (`tests/unit/playbook-rules.test.ts`: 7/7 tests passed) |
| Production Build | `npm run build` | **Passed** (26 App Router pages & API routes built) |
| E2E Workflow Suite | `npx tsx tests/e2e-workflows.ts` | **Passed** (10/10 workflows passed against `http://localhost:3055`) |

E2E workflows verified:
1. Student registration (`201`), login (`200`), menu browse, dine-in order (`201`).
2. QuickBite advance booking with HMAC-signed `CBQR-...` token + `idempotency_key` replay deduplication (`200`).
3. Canteen admin stock update (`0` / unavailable) broadcast over `/api/realtime` SSE stream.
4. Delivery request visibility to online verified partners.
5. Concurrent delivery claim race between two partners — strictly one `200` and one `409 Conflict`.
6. Pickup → Delivered status transition, active tracking during trip, and automatic stop of live location sharing upon completion.
7. Hostel seller registration, product creation, pickup order (`201`), and server rejection (`400`) of hostel delivery order.
8. Campus map API verification & unverified `verified: false` demo location labelling.
9. Concurrent table reservation for the same slot — strictly one `201` and one `409` double-booking block.
10. Super Admin overview, QuickBite slot capacity update, seller verification, illegal status transition rejection (`400`), and feature-flag switchboard toggle.

---

## 3. What Is Incomplete / Placeholders Still in Use

- **Hosted Supabase Project:** Not connected yet (`NEXT_PUBLIC_SUPABASE_URL` / `ANON_KEY` / `SERVICE_ROLE_KEY` not provided). Running in **Demo Mode** (`data/demo-store.json` + SSE). Live PostgreSQL RLS test against Supabase cloud has not been run yet.
- **Google Maps Satellite Key:** `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is unset, so `/map` renders the clearly labelled **Demo Coordinate Explorer Fallback** instead of live Google Satellite tiles.
- **Verified Campus Coordinates & Canteen Menus:** All seeded coordinates (`verified: false`) and Amritha Canteen items/prices (`is_demo: true`) are placeholders until real surveyed coordinates and hand-verified canteen menus are imported.
- **Online Payments (Razorpay):** `online_payments` feature flag is **OFF** and `RazorpayStubProvider` requires `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`.
- **Browser Playwright Suite & `pg_cron` Expiry:** API-level E2E tests cover all 10 workflows, while headless browser Playwright specs and Supabase `pg_cron` auto-expiry remain to be wired once a staging Supabase project is attached.
- **GitHub Remote Push:** `https://github.com/devana213` currently has no `campusbite` repo (and local `gh` is logged in as `azares-ops`). Local git commit is created on `D:\campusbite`.

---

## 4. Environment Variables (`.env.example`)

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only)
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`
- `NEXT_PUBLIC_APP_URL`
- `CAMPUSBITE_SESSION_SECRET`
- `CAMPUSBITE_QR_SECRET`
- `CAMPUSBITE_INSTITUTIONAL_DOMAIN` (default: `amrita.edu`)
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (optional)

---

## 5. INPUTS NEEDED From You for the Next Session (Pilot Launch)

1. **GitHub Repository:** Create an empty `devana213/campusbite` repo (or confirm remote URL) and authenticate `gh` / git remote to push `D:\campusbite`.
2. **Supabase Project Credentials (`.env.local` only):** Put `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` into `.env.local`, then run migrations `001`–`003` in Supabase SQL Editor.
3. **Real Canteen Data:** Verified `menu.json` for your 3 canteens (prices, parcel charges, prep times, opening hours) + slot length & cancellation window minutes.
4. **Verified Campus Coordinates CSV:** Two-person verified `(name, category, latitude, longitude, description, verified)` CSV + Google Maps JS API key in `.env.local` (if using Google Satellite over fallback).
5. **College Permissions & Legal Review:** Written permission for student delivery (keep `student_delivery` flag OFF if not yet approved), reviewed Terms/Privacy/Partner Terms text, and Razorpay keys if enabling UPI capture.

---

## 6. Recommended First Ticket for the Next Session

> **Ticket S13/S14-1 (Staging & Real Data Cutover):** Connect `.env.local` to the staging Supabase project, push `supabase/migrations/001`–`003`, run `POST /api/canteen` (`import_menu`) with verified canteen menus and `POST /api/map` (`import_csv`) with verified Ettimadai coordinates, execute RLS verification tests against Postgres, and deploy to Vercel.
