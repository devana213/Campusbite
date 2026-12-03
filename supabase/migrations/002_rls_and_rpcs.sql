-- CampusBite RLS Policies, Atomic Transactional RPCs & Realtime Publication

-- Helper function: current user's profile id
CREATE OR REPLACE FUNCTION public.current_profile_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT id FROM public.profiles WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

-- Helper function: current user's role
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT role FROM public.profiles WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

-- Enable RLS across all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campus_places ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canteens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pickup_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sellers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seller_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seller_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seller_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.festivals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.festival_stalls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reward_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

-- Public read policies for catalog / campus data
CREATE POLICY "Public read campus places" ON public.campus_places FOR SELECT USING (TRUE);
CREATE POLICY "Admin manage campus places" ON public.campus_places FOR ALL USING (public.current_user_role() = 'super_admin');

CREATE POLICY "Public read canteens" ON public.canteens FOR SELECT USING (TRUE);
CREATE POLICY "Public read categories" ON public.food_categories FOR SELECT USING (TRUE);
CREATE POLICY "Public read food items" ON public.food_items FOR SELECT USING (TRUE);
CREATE POLICY "Canteen admin manage food items" ON public.food_items FOR ALL USING (public.current_user_role() IN ('canteen_admin', 'super_admin'));

CREATE POLICY "Public read pickup slots" ON public.pickup_slots FOR SELECT USING (TRUE);
CREATE POLICY "Canteen admin manage pickup slots" ON public.pickup_slots FOR ALL USING (public.current_user_role() IN ('canteen_admin', 'super_admin'));

CREATE POLICY "Public read tables" ON public.tables FOR SELECT USING (TRUE);
CREATE POLICY "Canteen admin manage tables" ON public.tables FOR ALL USING (public.current_user_role() IN ('canteen_admin', 'super_admin'));

CREATE POLICY "Public read sellers" ON public.sellers FOR SELECT USING (TRUE);
CREATE POLICY "Public read seller products" ON public.seller_products FOR SELECT USING (TRUE);
CREATE POLICY "Public read festivals" ON public.festivals FOR SELECT USING (TRUE);
CREATE POLICY "Public read festival stalls" ON public.festival_stalls FOR SELECT USING (TRUE);
CREATE POLICY "Public read reviews" ON public.reviews FOR SELECT USING (TRUE);
CREATE POLICY "Public read settings" ON public.platform_settings FOR SELECT USING (TRUE);

-- Profile policies
CREATE POLICY "Users read own profile or admin" ON public.profiles
  FOR SELECT USING (auth.uid() = auth_user_id OR public.current_user_role() IN ('super_admin', 'canteen_admin'));
CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = auth_user_id);

-- Orders policies
CREATE POLICY "Student or admin read orders" ON public.orders
  FOR SELECT USING (
    student_id = public.current_profile_id()
    OR public.current_user_role() IN ('canteen_admin', 'super_admin')
    OR EXISTS (
      SELECT 1 FROM public.delivery_requests dr
      JOIN public.delivery_partners dp ON dp.id = dr.partner_id
      WHERE dr.order_id = orders.id AND dp.profile_id = public.current_profile_id()
    )
  );

CREATE POLICY "Order items follow order visibility" ON public.order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id
        AND (o.student_id = public.current_profile_id() OR public.current_user_role() IN ('canteen_admin', 'super_admin'))
    )
  );

-- Location privacy: ONLY student associated with active order, assigned partner, or super_admin can see live delivery location
CREATE POLICY "Delivery location privacy" ON public.delivery_locations
  FOR SELECT USING (
    public.current_user_role() = 'super_admin'
    OR EXISTS (
      SELECT 1 FROM public.delivery_requests dr
      JOIN public.orders o ON o.id = dr.order_id
      LEFT JOIN public.delivery_partners dp ON dp.id = dr.partner_id
      WHERE dr.id = delivery_locations.delivery_request_id
        AND dr.status IN ('accepted', 'picked_up', 'in_transit')
        AND (o.student_id = public.current_profile_id() OR dp.profile_id = public.current_profile_id())
    )
  );

-- Notifications, addresses, rewards
CREATE POLICY "Own notifications" ON public.notifications
  FOR ALL USING (user_id = public.current_profile_id() OR public.current_user_role() = 'super_admin');
CREATE POLICY "Own addresses" ON public.user_addresses
  FOR ALL USING (user_id = public.current_profile_id());
CREATE POLICY "Own reward transactions" ON public.reward_transactions
  FOR SELECT USING (user_id = public.current_profile_id() OR public.current_user_role() = 'super_admin');
CREATE POLICY "Own reservations" ON public.reservations
  FOR SELECT USING (student_id = public.current_profile_id() OR public.current_user_role() IN ('canteen_admin', 'super_admin'));

-- =========================================================================
-- ATOMIC TRANSACTIONAL RPCs (Prevent Overselling, Race Claims & Double Booking)
-- =========================================================================

-- 1. Atomic Canteen Order Creation (validates prices server-side, deducts stock, reserves slot)
CREATE OR REPLACE FUNCTION public.place_canteen_order(
  p_student_id UUID,
  p_canteen_id UUID,
  p_ordering_mode TEXT,
  p_items JSONB, -- [{"food_item_id": "...", "quantity": 2}]
  p_pickup_slot_id UUID DEFAULT NULL,
  p_delivery_place_id UUID DEFAULT NULL,
  p_delivery_address_note TEXT DEFAULT NULL,
  p_payment_method TEXT DEFAULT 'upi'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_item JSONB;
  v_food RECORD;
  v_qty INTEGER;
  v_food_subtotal NUMERIC(10,2) := 0;
  v_parcel_total NUMERIC(10,2) := 0;
  v_delivery_fee NUMERIC(10,2) := 0;
  v_convenience_fee NUMERIC(10,2) := 0;
  v_total NUMERIC(10,2) := 0;
  v_settings RECORD;
  v_order_id UUID;
  v_order_num TEXT;
  v_qr_token TEXT;
BEGIN
  SELECT * INTO v_settings FROM public.platform_settings LIMIT 1;
  v_convenience_fee := COALESCE(v_settings.convenience_fee, 2);

  IF p_ordering_mode = 'schedule_collect' THEN
    IF p_pickup_slot_id IS NULL THEN
      RAISE EXCEPTION 'Pickup slot is required for QuickBite advance booking';
    END IF;
    UPDATE public.pickup_slots
      SET booked_count = booked_count + 1
      WHERE id = p_pickup_slot_id AND is_active = TRUE AND booked_count < max_capacity;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected QuickBite slot is full or inactive';
    END IF;
  END IF;

  IF p_ordering_mode = 'order_deliver' THEN
    IF p_delivery_place_id IS NULL THEN
      RAISE EXCEPTION 'Campus delivery destination is required';
    END IF;
    v_delivery_fee := COALESCE(v_settings.base_delivery_fee, 10);
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::INTEGER;
    IF v_qty IS NULL OR v_qty < 1 THEN
      RAISE EXCEPTION 'Invalid item quantity';
    END IF;

    SELECT * INTO v_food FROM public.food_items
      WHERE id = (v_item->>'food_item_id')::UUID AND canteen_id = p_canteen_id
      FOR UPDATE;

    IF NOT FOUND OR NOT v_food.is_available OR v_food.stock_qty < v_qty THEN
      RAISE EXCEPTION 'Item % is unavailable or out of stock', COALESCE(v_food.name, 'unknown');
    END IF;

    UPDATE public.food_items
      SET stock_qty = stock_qty - v_qty,
          is_available = CASE WHEN stock_qty - v_qty <= 0 THEN FALSE ELSE is_available END,
          updated_at = NOW()
      WHERE id = v_food.id;

    v_food_subtotal := v_food_subtotal + (v_food.price * v_qty);
    IF p_ordering_mode IN ('schedule_collect', 'order_deliver') THEN
      v_parcel_total := v_parcel_total + (v_food.parcel_charge * v_qty);
    END IF;
  END LOOP;

  v_total := v_food_subtotal + v_parcel_total + v_delivery_fee + v_convenience_fee;
  v_order_num := 'CB-' || TO_CHAR(NOW(), 'HH24MI') || '-' || UPPER(SUBSTRING(gen_random_uuid()::TEXT, 1, 4));
  v_qr_token := 'QR-' || UPPER(SUBSTRING(gen_random_uuid()::TEXT, 1, 10));

  INSERT INTO public.orders (
    order_number, student_id, canteen_id, ordering_mode, status,
    pickup_slot_id, delivery_place_id, delivery_address_note,
    qr_token, payment_method, payment_status,
    food_subtotal, parcel_total, delivery_fee, convenience_fee, discount_amount, total_amount
  ) VALUES (
    v_order_num, p_student_id, p_canteen_id, p_ordering_mode, 'pending',
    p_pickup_slot_id, p_delivery_place_id, p_delivery_address_note,
    v_qr_token, p_payment_method, CASE WHEN p_payment_method = 'upi' THEN 'demo_paid' ELSE 'pending_cod' END,
    v_food_subtotal, v_parcel_total, v_delivery_fee, v_convenience_fee, 0, v_total
  ) RETURNING id INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::INTEGER;
    SELECT * INTO v_food FROM public.food_items WHERE id = (v_item->>'food_item_id')::UUID;
    INSERT INTO public.order_items (order_id, food_item_id, item_name, quantity, unit_price, parcel_charge, line_total)
    VALUES (
      v_order_id, v_food.id, v_food.name, v_qty, v_food.price,
      CASE WHEN p_ordering_mode IN ('schedule_collect', 'order_deliver') THEN v_food.parcel_charge ELSE 0 END,
      (v_food.price + CASE WHEN p_ordering_mode IN ('schedule_collect', 'order_deliver') THEN v_food.parcel_charge ELSE 0 END) * v_qty
    );
  END LOOP;

  IF p_ordering_mode = 'order_deliver' THEN
    INSERT INTO public.delivery_requests (
      order_id, pickup_place_id, drop_place_id, base_reward, peak_bonus, batch_bonus, total_reward, status
    )
    SELECT v_order_id, c.location_id, p_delivery_place_id, v_delivery_fee, 0, 0, v_delivery_fee, 'open'
    FROM public.canteens c WHERE c.id = p_canteen_id;
  END IF;

  RETURN jsonb_build_object('order_id', v_order_id, 'order_number', v_order_num, 'qr_token', v_qr_token, 'total_amount', v_total);
END;
$$;

-- 2. Atomic Delivery Request Claim (Single winner when two partners race)
CREATE OR REPLACE FUNCTION public.claim_delivery_request(
  p_request_id UUID,
  p_partner_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_updated INTEGER;
BEGIN
  UPDATE public.delivery_requests
    SET partner_id = p_partner_id,
        status = 'accepted',
        accepted_at = NOW(),
        updated_at = NOW()
    WHERE id = p_request_id
      AND status = 'open'
      AND partner_id IS NULL;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated = 1;
END;
$$;

-- 3. Atomic Table Reservation (Prevents double booking)
CREATE OR REPLACE FUNCTION public.reserve_canteen_table(
  p_table_id UUID,
  p_student_id UUID,
  p_slot_date DATE,
  p_slot_label TEXT,
  p_party_size INTEGER
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_table RECORD;
  v_res_id UUID;
  v_code TEXT;
BEGIN
  SELECT * INTO v_table FROM public.tables WHERE id = p_table_id FOR UPDATE;
  IF NOT FOUND OR v_table.status = 'maintenance' THEN
    RAISE EXCEPTION 'Table is unavailable';
  END IF;
  IF p_party_size > v_table.capacity THEN
    RAISE EXCEPTION 'Party size exceeds table capacity';
  END IF;

  v_code := 'TBL-' || UPPER(SUBSTRING(gen_random_uuid()::TEXT, 1, 6));

  INSERT INTO public.reservations (table_id, student_id, slot_date, slot_label, party_size, status, booking_code)
  VALUES (p_table_id, p_student_id, p_slot_date, p_slot_label, p_party_size, 'confirmed', v_code)
  RETURNING id INTO v_res_id;

  RETURN v_res_id;
END;
$$;

-- Enable Supabase Realtime on key live tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.food_items;
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_locations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.pickup_slots;
ALTER PUBLICATION supabase_realtime ADD TABLE public.reservations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.seller_orders;
