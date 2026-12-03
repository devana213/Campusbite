-- CampusBite Database Schema (PostgreSQL / Supabase)
-- Target Campus: Amrita Vishwa Vidyapeetham, Coimbatore, Ettimadai

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student', 'delivery_partner', 'seller', 'canteen_admin', 'super_admin')) DEFAULT 'student',
  phone TEXT,
  roll_number TEXT,
  hostel_block TEXT,
  avatar_url TEXT,
  reward_points INTEGER NOT NULL DEFAULT 0 CHECK (reward_points >= 0),
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

-- 2. CAMPUS PLACES (Satellite Map Locations)
CREATE TABLE IF NOT EXISTS public.campus_places (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('canteen', 'hostel', 'academic', 'shop', 'festival_stall', 'pickup_point')),
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  operating_status TEXT NOT NULL CHECK (operating_status IN ('open', 'closed', 'busy', 'scheduled')) DEFAULT 'open',
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_campus_places_category ON public.campus_places(category);

-- 3. CANTEENS
CREATE TABLE IF NOT EXISTS public.canteens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  location_id UUID REFERENCES public.campus_places(id) ON DELETE SET NULL,
  description TEXT NOT NULL DEFAULT '',
  operating_hours TEXT NOT NULL DEFAULT '07:30 AM - 08:30 PM',
  express_pickup_point TEXT NOT NULL DEFAULT 'Express Counter #1 (Demo)',
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  admin_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. FOOD CATEGORIES
CREATE TABLE IF NOT EXISTS public.food_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- 5. FOOD ITEMS
CREATE TABLE IF NOT EXISTS public.food_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  canteen_id UUID NOT NULL REFERENCES public.canteens(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.food_categories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  parcel_charge NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (parcel_charge >= 0),
  is_veg BOOLEAN NOT NULL DEFAULT TRUE,
  stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  prep_minutes INTEGER NOT NULL DEFAULT 10 CHECK (prep_minutes >= 1),
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_popular BOOLEAN NOT NULL DEFAULT FALSE,
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_food_items_canteen ON public.food_items(canteen_id);
CREATE INDEX IF NOT EXISTS idx_food_items_category ON public.food_items(category_id);

-- 6. PICKUP SLOTS (QuickBite)
CREATE TABLE IF NOT EXISTS public.pickup_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  canteen_id UUID NOT NULL REFERENCES public.canteens(id) ON DELETE CASCADE,
  slot_date DATE NOT NULL DEFAULT CURRENT_DATE,
  label TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  max_capacity INTEGER NOT NULL DEFAULT 25 CHECK (max_capacity >= 1),
  booked_count INTEGER NOT NULL DEFAULT 0 CHECK (booked_count >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_canteen_slot UNIQUE (canteen_id, slot_date, label),
  CONSTRAINT chk_slot_capacity CHECK (booked_count <= max_capacity)
);

CREATE INDEX IF NOT EXISTS idx_pickup_slots_canteen_date ON public.pickup_slots(canteen_id, slot_date);

-- 7. TABLES & RESERVATIONS (Canteen Table Booking)
CREATE TABLE IF NOT EXISTS public.tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  canteen_id UUID NOT NULL REFERENCES public.canteens(id) ON DELETE CASCADE,
  table_code TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity >= 1 AND capacity <= 20),
  zone TEXT NOT NULL DEFAULT 'Main Hall',
  status TEXT NOT NULL CHECK (status IN ('available', 'occupied', 'maintenance')) DEFAULT 'available',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_canteen_table_code UNIQUE (canteen_id, table_code)
);

CREATE TABLE IF NOT EXISTS public.reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_id UUID NOT NULL REFERENCES public.tables(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  slot_date DATE NOT NULL DEFAULT CURRENT_DATE,
  slot_label TEXT NOT NULL,
  party_size INTEGER NOT NULL CHECK (party_size >= 1),
  status TEXT NOT NULL CHECK (status IN ('confirmed', 'cancelled', 'completed', 'no_show')) DEFAULT 'confirmed',
  booking_code TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent double-booking a table for the same date and slot when confirmed
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_table_reservation
  ON public.reservations(table_id, slot_date, slot_label)
  WHERE status = 'confirmed';

-- 8. CANTEEN ORDERS
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  canteen_id UUID NOT NULL REFERENCES public.canteens(id) ON DELETE RESTRICT,
  ordering_mode TEXT NOT NULL CHECK (ordering_mode IN ('schedule_collect', 'order_eat', 'order_deliver')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'preparing', 'ready', 'picked_up', 'out_for_delivery', 'delivered', 'cancelled')) DEFAULT 'pending',
  pickup_slot_id UUID REFERENCES public.pickup_slots(id) ON DELETE SET NULL,
  table_reservation_id UUID REFERENCES public.reservations(id) ON DELETE SET NULL,
  delivery_place_id UUID REFERENCES public.campus_places(id) ON DELETE SET NULL,
  delivery_address_note TEXT,
  qr_token TEXT NOT NULL UNIQUE,
  qr_verified_at TIMESTAMPTZ,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('upi', 'cash_on_pickup', 'cash_on_delivery')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('demo_paid', 'pending_cod', 'refunded')) DEFAULT 'demo_paid',
  food_subtotal NUMERIC(10, 2) NOT NULL CHECK (food_subtotal >= 0),
  parcel_total NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (parcel_total >= 0),
  delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  convenience_fee NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (convenience_fee >= 0),
  discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total_amount NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_student ON public.orders(student_id);
CREATE INDEX IF NOT EXISTS idx_orders_canteen_status ON public.orders(canteen_id, status);

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  food_item_id UUID NOT NULL REFERENCES public.food_items(id) ON DELETE RESTRICT,
  item_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity >= 1),
  unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  parcel_charge NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (parcel_charge >= 0),
  line_total NUMERIC(10, 2) NOT NULL CHECK (line_total >= 0)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);

-- 9. DELIVERY PARTNERS, REQUESTS, BATCHES, LIVE LOCATIONS
CREATE TABLE IF NOT EXISTS public.delivery_partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_online BOOLEAN NOT NULL DEFAULT FALSE,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  current_place_id UUID REFERENCES public.campus_places(id) ON DELETE SET NULL,
  current_lat DOUBLE PRECISION,
  current_lng DOUBLE PRECISION,
  total_earnings NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_deliveries INTEGER NOT NULL DEFAULT 0,
  points INTEGER NOT NULL DEFAULT 0,
  streak_days INTEGER NOT NULL DEFAULT 0,
  level TEXT NOT NULL CHECK (level IN ('bronze', 'silver', 'gold')) DEFAULT 'bronze',
  badges JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.delivery_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  canteen_id UUID NOT NULL REFERENCES public.canteens(id) ON DELETE CASCADE,
  partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'accepted', 'in_progress', 'completed', 'cancelled')) DEFAULT 'open',
  combined_reward NUMERIC(10, 2) NOT NULL DEFAULT 0,
  route_summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.delivery_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  batch_id UUID REFERENCES public.delivery_batches(id) ON DELETE SET NULL,
  partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL,
  pickup_place_id UUID REFERENCES public.campus_places(id) ON DELETE SET NULL,
  drop_place_id UUID REFERENCES public.campus_places(id) ON DELETE SET NULL,
  distance_meters INTEGER NOT NULL DEFAULT 400,
  base_reward NUMERIC(10, 2) NOT NULL DEFAULT 10,
  peak_bonus NUMERIC(10, 2) NOT NULL DEFAULT 0,
  batch_bonus NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_reward NUMERIC(10, 2) NOT NULL DEFAULT 10,
  status TEXT NOT NULL CHECK (status IN ('open', 'accepted', 'picked_up', 'in_transit', 'completed', 'cancelled')) DEFAULT 'open',
  accepted_at TIMESTAMPTZ,
  picked_up_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_delivery_requests_status ON public.delivery_requests(status);

CREATE TABLE IF NOT EXISTS public.delivery_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_request_id UUID NOT NULL REFERENCES public.delivery_requests(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES public.delivery_partners(id) ON DELETE CASCADE,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_delivery_locations_req ON public.delivery_locations(delivery_request_id, updated_at DESC);

-- 10. HOSTEL / NIGHT / FESTIVAL SELLERS
CREATE TABLE IF NOT EXISTS public.sellers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  shop_name TEXT NOT NULL,
  seller_type TEXT NOT NULL CHECK (seller_type IN ('hostel', 'night', 'festival')),
  campus_place_id UUID REFERENCES public.campus_places(id) ON DELETE SET NULL,
  description TEXT NOT NULL DEFAULT '',
  operating_hours TEXT NOT NULL DEFAULT '06:00 PM - 11:30 PM',
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  is_accepting_orders BOOLEAN NOT NULL DEFAULT TRUE,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  food_safety_pledge BOOLEAN NOT NULL DEFAULT FALSE,
  rating_avg NUMERIC(3, 2) NOT NULL DEFAULT 4.5,
  rating_count INTEGER NOT NULL DEFAULT 0,
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sellers_type ON public.sellers(seller_type);

CREATE TABLE IF NOT EXISTS public.seller_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Snacks',
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  parcel_charge NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (parcel_charge >= 0),
  is_veg BOOLEAN NOT NULL DEFAULT TRUE,
  stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  prep_minutes INTEGER NOT NULL DEFAULT 15,
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.seller_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  fulfillment_mode TEXT NOT NULL CHECK (fulfillment_mode IN ('pickup', 'delivery')) DEFAULT 'pickup',
  delivery_place_id UUID REFERENCES public.campus_places(id) ON DELETE SET NULL,
  delivery_address_note TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'preparing', 'ready', 'delivered', 'cancelled')) DEFAULT 'pending',
  payment_method TEXT NOT NULL CHECK (payment_method IN ('upi', 'cash_on_pickup', 'cash_on_delivery')) DEFAULT 'upi',
  food_subtotal NUMERIC(10, 2) NOT NULL,
  parcel_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(10, 2) NOT NULL,
  qr_token TEXT NOT NULL UNIQUE,
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.seller_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_order_id UUID NOT NULL REFERENCES public.seller_orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.seller_products(id) ON DELETE RESTRICT,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity >= 1),
  unit_price NUMERIC(10, 2) NOT NULL,
  parcel_charge NUMERIC(10, 2) NOT NULL DEFAULT 0,
  line_total NUMERIC(10, 2) NOT NULL
);

-- 11. FESTIVALS & FESTIVAL STALLS
CREATE TABLE IF NOT EXISTS public.festivals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.festival_stalls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  festival_id UUID NOT NULL REFERENCES public.festivals(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  stall_number TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Street Food',
  location_id UUID REFERENCES public.campus_places(id) ON DELETE SET NULL,
  is_approved BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_festival_stall UNIQUE (festival_id, stall_number)
);

-- 12. NOTIFICATIONS, REVIEWS, REWARDS, ADDRESSES, COMPLAINTS, SETTINGS
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('canteen', 'seller', 'food_item')),
  target_id UUID NOT NULL,
  order_id UUID,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.reward_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  points_delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  reference_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  campus_place_id UUID REFERENCES public.campus_places(id) ON DELETE SET NULL,
  room_details TEXT NOT NULL DEFAULT '',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  order_id UUID,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'investigating', 'resolved')) DEFAULT 'open',
  resolution_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  base_delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 10,
  peak_hour_bonus NUMERIC(10, 2) NOT NULL DEFAULT 5,
  batch_bonus_per_order NUMERIC(10, 2) NOT NULL DEFAULT 2,
  convenience_fee NUMERIC(10, 2) NOT NULL DEFAULT 2,
  delivery_points_per_order INTEGER NOT NULL DEFAULT 20,
  student_points_per_100 INTEGER NOT NULL DEFAULT 5,
  peak_hours_label TEXT NOT NULL DEFAULT '12:15 PM - 01:30 PM & 07:30 PM - 09:30 PM',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
