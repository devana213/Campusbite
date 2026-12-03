# CampusBite — Amrita Coimbatore Food Ordering, Delivery & Local Marketplace

**Tagline:** *Your Campus. Your Food. Your Earnings.*

CampusBite is a full-stack web application built for **Amrita Vishwa Vidyapeetham, Coimbatore (Ettimadai campus)**. It unifies smart canteen ordering, QuickBite advance time-slot booking, canteen table reservations, student-powered campus delivery with eco-batching, Google Maps satellite campus navigation, and hostel/night/festival marketplaces.

---

## Key Modules Implemented

1. **Student Application (`/`, `/canteen`, `/explore`, `/orders`, `/map`, `/profile`)**
   - Mobile-first UI with 5-tab bottom navigation (`Home`, `Explore`, `Orders`, `Campus Map`, `Profile`).
   - Real-time stock & availability updates without page refresh.
   - Three ordering modes: **Schedule & Collect (QuickBite)**, **Order & Eat (Dine-In)**, and **Order & Deliver**.
   - Scannable QR tickets for Express Pickup & transparent price breakdown.
2. **QuickBite & Table Booking (`/canteen`)**
   - Capped pickup slots (`12:00 PM – 12:15 PM`, etc.) with atomic capacity enforcement.
   - Canteen table reservation system with atomic double-booking prevention.
3. **Student Delivery Partner Hub (`/delivery`)**
   - Online/Offline toggle, atomic single-winner claim (prevents race conditions), automatic **Batch Delivery** bundling, live GPS sharing, earnings, streaks, levels, badges, and weekly leaderboard.
4. **Seller & Canteen Admin Portal (`/seller`)**
   - Canteen staff: real-time stock control, add items, configure QuickBite slots, verify QR pickup codes, update order & table statuses.
   - Hostel / Night / Festival sellers: registration with Campus Food Safety Pledge, open/pause toggle, product management, order management.
5. **Super Admin Console (`/admin`)**
   - Verify sellers & delivery partners, suspend/unsuspend users, manage & verify campus map coordinates, toggle active festivals, resolve complaints, and configure delivery/reward economics.
6. **Satellite Campus Map (`/map`)**
   - Google Maps JavaScript API integration (Satellite & Road Map views, Walking Directions, Browser Geolocation, and privacy-scoped live delivery tracking).
   - Includes a clearly labelled Demo Coordinate Explorer fallback when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is not configured.
7. **Hackathon Survey & Presentation Dashboard (`/presentation`)**
   - Features the 135-student survey validation dataset with sample-size disclosures and architecture overview.

---

## Tech Stack

- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS, Lucide Icons, `qrcode`
- **Backend:** Next.js Route Handlers, Zod validation, server-side pricing & atomic transaction locks
- **Database / Auth / Realtime / Storage:** Supabase PostgreSQL (`supabase/migrations/`), Supabase Auth, Supabase Realtime, Supabase Storage (plus an automatic local persistent demo store + SSE realtime bus when Supabase keys are not yet supplied)
- **Maps:** Google Maps JavaScript API (`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`)

---

## Getting Started (Local Development)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

| Variable | Required for | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase DB/Auth/Realtime | Optional for local demo mode |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Client | Optional for local demo mode |
| `SUPABASE_SERVICE_ROLE_KEY` | Server seed & admin RPCs | Server-only, never expose to client |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Google Satellite Map & Directions | Optional; shows Demo Coordinate Fallback if omitted |
| `CAMPUSBITE_SESSION_SECRET` | Local demo signed cookies | Set any random 32+ char string |

> **Demo Mode Fallback:** If Supabase credentials are not configured in `.env.local`, CampusBite automatically runs in **Demo Mode** backed by a mutex-locked persistent store (`data/demo-store.json`) and Server-Sent Events (`/api/realtime`) so all 10 end-to-end workflows work immediately out of the box.

### 3. Supabase Database Migration & Seed (When Using Hosted Supabase)

1. Create a new Supabase project.
2. Run the SQL migrations in order in the Supabase SQL Editor (or via Supabase CLI):
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_and_rpcs.sql`
3. Populate sample demo data:

```bash
npx tsx supabase/seed.ts
```

### 4. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Demo Accounts (Password: `CampusBite@2026`)

You can also use the 1-click **Demo Switch** inside the Sign In modal:

- **Student:** `arjun.student@cb.amrita.edu`
- **Delivery Partner #1:** `karthik.delivery@cb.amrita.edu`
- **Delivery Partner #2:** `rohan.delivery@cb.amrita.edu`
- **Canteen Admin:** `canteen.admin@cb.amrita.edu`
- **Hostel Seller:** `priya.seller@cb.amrita.edu`
- **Super Admin:** `super.admin@cb.amrita.edu`

---

## Automated End-to-End Verification

With the server running (`npm run dev` or `npm run start`), run all 10 required E2E tests:

```bash
npx tsx tests/e2e-workflows.ts
```

---

## Deployment (Vercel + Supabase)

1. Push repository to GitHub.
2. Import project in **Vercel**.
3. Add all variables from `.env.example` into Vercel Project Environment Variables.
4. Ensure Google Maps API key restricts HTTP referrers to your Vercel domain.
5. Deploy.
