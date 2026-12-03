-- CampusBite Playbook Hardening Migration
-- Adds: feature_flags, audit_log, order_events, incidents, hostels, drop_points,
-- idempotency keys, state machine transition guards, and btree_gist table no-overlap.

CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- 1. FEATURE FLAGS (Rule 5: every module behind a super-admin toggle)
CREATE TABLE IF NOT EXISTS public.feature_flags (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. AUDIT LOG (Session 2: track all admin/canteen/flag actions)
CREATE TABLE IF NOT EXISTS public.audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email TEXT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_log_created ON public.audit_log(created_at DESC);

-- 3. HOSTELS & DROP POINTS (Session 1)
CREATE TABLE IF NOT EXISTS public.hostels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  gender_category TEXT CHECK (gender_category IN ('men', 'women', 'mixed')) DEFAULT 'mixed',
  place_id UUID REFERENCES public.campus_places(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.drop_points (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hostel_id UUID REFERENCES public.hostels(id) ON DELETE CASCADE,
  place_id UUID REFERENCES public.campus_places(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  instructions TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 4. ORDER IDEMPOTENCY & ORDER EVENTS STATE LOG
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS expired_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.order_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_order_events_order ON public.order_events(order_id, created_at);

-- 5. DELIVERY SEALING, HANDOVER OTP & TAMPER INCIDENTS (Session 9)
ALTER TABLE public.delivery_requests
  ADD COLUMN IF NOT EXISTS seal_number TEXT,
  ADD COLUMN IF NOT EXISTS handover_otp TEXT,
  ADD COLUMN IF NOT EXISTS seal_intact_confirmed BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  delivery_request_id UUID REFERENCES public.delivery_requests(id) ON DELETE SET NULL,
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'reviewing', 'resolved', 'forwarded_to_college')) DEFAULT 'open',
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. HOSTEL SELLER PRIVACY (Rule 8: no phone numbers, pickup-only, secret spot hidden until accepted)
ALTER TABLE public.sellers
  ADD COLUMN IF NOT EXISTS display_name TEXT,
  ADD COLUMN IF NOT EXISTS exact_pickup_spot TEXT;

-- 7. MAP VERIFICATION METADATA (Session 6)
ALTER TABLE public.campus_places
  ADD COLUMN IF NOT EXISTS accuracy_m DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS collected_by TEXT,
  ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- 8. ORDER STATE MACHINE TRIGGER (Rule 6: reject illegal transitions at DB level)
CREATE OR REPLACE FUNCTION public.enforce_order_status_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status = NEW.status THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'pending' AND NEW.status IN ('accepted', 'cancelled', 'expired') THEN
    RETURN NEW;
  ELSIF OLD.status = 'accepted' AND NEW.status IN ('preparing', 'ready', 'cancelled', 'expired') THEN
    RETURN NEW;
  ELSIF OLD.status = 'preparing' AND NEW.status IN ('ready', 'cancelled') THEN
    RETURN NEW;
  ELSIF OLD.status = 'ready' AND NEW.status IN ('picked_up', 'delivered', 'expired') THEN
    RETURN NEW;
  ELSIF OLD.status = 'picked_up' AND NEW.status IN ('out_for_delivery', 'delivered') THEN
    RETURN NEW;
  ELSIF OLD.status = 'out_for_delivery' AND NEW.status IN ('delivered') THEN
    RETURN NEW;
  ELSE
    RAISE EXCEPTION 'Illegal order status transition from % to %', OLD.status, NEW.status;
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_order_status ON public.orders;
CREATE TRIGGER trg_enforce_order_status
  BEFORE UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_order_status_transition();

-- 9. RLS FOR NEW TABLES
ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hostels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drop_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read feature flags" ON public.feature_flags FOR SELECT USING (TRUE);
CREATE POLICY "Admin manage feature flags" ON public.feature_flags FOR ALL USING (public.current_user_role() = 'super_admin');
CREATE POLICY "Admin read audit log" ON public.audit_log FOR SELECT USING (public.current_user_role() = 'super_admin');
CREATE POLICY "Public read hostels" ON public.hostels FOR SELECT USING (TRUE);
CREATE POLICY "Public read drop points" ON public.drop_points FOR SELECT USING (TRUE);
CREATE POLICY "Student or admin read incidents" ON public.incidents
  FOR SELECT USING (reporter_id = public.current_profile_id() OR public.current_user_role() = 'super_admin');
