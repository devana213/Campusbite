export type UserRole =
  | "student"
  | "delivery_partner"
  | "seller"
  | "canteen_admin"
  | "super_admin";

export type OrderingMode = "schedule_collect" | "order_eat" | "order_deliver";

export type OrderStatus =
  | "pending"
  | "accepted"
  | "preparing"
  | "ready"
  | "picked_up"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export type PaymentMethod = "upi" | "cash_on_pickup" | "cash_on_delivery";

export type PlaceCategory =
  | "canteen"
  | "hostel"
  | "academic"
  | "shop"
  | "festival_stall"
  | "pickup_point";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  phone?: string;
  roll_number?: string;
  hostel_block?: string;
  avatar_url?: string;
  reward_points: number;
  is_verified: boolean;
  is_suspended: boolean;
  is_demo: boolean;
  created_at: string;
}

export interface CampusPlace {
  id: string;
  name: string;
  category: PlaceCategory;
  latitude: number;
  longitude: number;
  description: string;
  verified: boolean;
  operating_status: "open" | "closed" | "busy" | "scheduled";
  is_demo: boolean;
}

export interface Canteen {
  id: string;
  name: string;
  slug: string;
  location_id: string;
  description: string;
  operating_hours: string;
  express_pickup_point: string;
  is_open: boolean;
  admin_id?: string;
  is_demo: boolean;
}

export interface FoodCategory {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
}

export interface FoodItem {
  id: string;
  canteen_id: string;
  category_id: string;
  category_name?: string;
  name: string;
  description: string;
  image_url: string;
  price: number;
  parcel_charge: number;
  is_veg: boolean;
  stock_qty: number;
  is_available: boolean;
  prep_minutes: number;
  is_featured: boolean;
  is_popular: boolean;
  is_demo: boolean;
  updated_at: string;
}

export interface PickupSlot {
  id: string;
  canteen_id: string;
  slot_date: string;
  label: string;
  start_time: string;
  end_time: string;
  max_capacity: number;
  booked_count: number;
  is_active: boolean;
}

export interface FeatureFlag {
  key: string;
  label: string;
  description: string;
  enabled: boolean;
  updated_at: string;
}

export interface AuditLogEntry {
  id: string;
  actor_id?: string | null;
  actor_email?: string;
  action: string;
  target_type: string;
  target_id?: string | null;
  details?: Record<string, unknown>;
  created_at: string;
}

export interface OrderEvent {
  id: string;
  order_id: string;
  from_status?: string | null;
  to_status: OrderStatus;
  actor_id?: string | null;
  note?: string;
  created_at: string;
}

export interface Incident {
  id: string;
  order_id?: string | null;
  delivery_request_id?: string | null;
  reporter_id: string;
  reporter_name?: string;
  partner_id?: string | null;
  partner_name?: string;
  reason: string;
  status: "open" | "reviewing" | "resolved" | "forwarded_to_college";
  admin_notes?: string;
  created_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  food_item_id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  parcel_charge: number;
  line_total: number;
}

export interface Order {
  id: string;
  order_number: string;
  student_id: string;
  student_name?: string;
  canteen_id: string;
  canteen_name?: string;
  ordering_mode: OrderingMode;
  status: OrderStatus;
  pickup_slot_id?: string | null;
  pickup_slot_label?: string | null;
  table_reservation_id?: string | null;
  delivery_place_id?: string | null;
  delivery_place_name?: string | null;
  delivery_address_note?: string | null;
  qr_token: string;
  qr_verified_at?: string | null;
  idempotency_key?: string | null;
  payment_method: PaymentMethod;
  payment_status: "demo_paid" | "pending_cod" | "refunded";
  food_subtotal: number;
  parcel_total: number;
  delivery_fee: number;
  convenience_fee: number;
  discount_amount: number;
  total_amount: number;
  items: OrderItem[];
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface DeliveryPartner {
  id: string;
  profile_id: string;
  full_name?: string;
  is_online: boolean;
  is_verified: boolean;
  current_place_id?: string | null;
  current_lat?: number | null;
  current_lng?: number | null;
  total_earnings: number;
  total_deliveries: number;
  points: number;
  streak_days: number;
  level: "bronze" | "silver" | "gold";
  badges: string[];
}

export interface DeliveryRequest {
  id: string;
  order_id: string;
  order_number?: string;
  batch_id?: string | null;
  partner_id?: string | null;
  partner_name?: string | null;
  pickup_place_id?: string | null;
  pickup_place_name?: string;
  drop_place_id?: string | null;
  drop_place_name?: string;
  distance_meters: number;
  base_reward: number;
  peak_bonus: number;
  batch_bonus: number;
  total_reward: number;
  status: "open" | "accepted" | "picked_up" | "in_transit" | "completed" | "cancelled";
  accepted_at?: string | null;
  picked_up_at?: string | null;
  completed_at?: string | null;
  seal_number?: string | null;
  handover_otp?: string | null;
  seal_intact_confirmed?: boolean;
  created_at: string;
}

export interface DeliveryBatch {
  id: string;
  canteen_id: string;
  partner_id?: string | null;
  status: "open" | "accepted" | "in_progress" | "completed" | "cancelled";
  combined_reward: number;
  route_summary: string;
  request_ids: string[];
  drop_places: string[];
  order_count: number;
  created_at: string;
}

export interface DeliveryLocation {
  id: string;
  delivery_request_id: string;
  partner_id: string;
  latitude: number;
  longitude: number;
  updated_at: string;
}

export interface Seller {
  id: string;
  profile_id: string;
  shop_name: string;
  display_name?: string;
  exact_pickup_spot?: string;
  seller_type: "hostel" | "night" | "festival";
  campus_place_id?: string | null;
  campus_place_name?: string;
  description: string;
  operating_hours: string;
  is_open: boolean;
  is_accepting_orders: boolean;
  is_verified: boolean;
  food_safety_pledge: boolean;
  rating_avg: number;
  rating_count: number;
  is_demo: boolean;
  created_at: string;
}

export interface SellerProduct {
  id: string;
  seller_id: string;
  name: string;
  category: string;
  description: string;
  image_url: string;
  price: number;
  parcel_charge: number;
  is_veg: boolean;
  stock_qty: number;
  is_available: boolean;
  prep_minutes: number;
  is_demo: boolean;
}

export interface SellerOrder {
  id: string;
  order_number: string;
  student_id: string;
  student_name?: string;
  seller_id: string;
  seller_name?: string;
  fulfillment_mode: "pickup" | "delivery";
  delivery_place_id?: string | null;
  delivery_place_name?: string | null;
  delivery_address_note?: string | null;
  status: "pending" | "accepted" | "preparing" | "ready" | "delivered" | "cancelled";
  payment_method: PaymentMethod;
  food_subtotal: number;
  parcel_total: number;
  delivery_fee: number;
  total_amount: number;
  qr_token: string;
  items: {
    id: string;
    product_id: string;
    product_name: string;
    quantity: number;
    unit_price: number;
    parcel_charge: number;
    line_total: number;
  }[];
  is_demo: boolean;
  created_at: string;
}

export interface CanteenTable {
  id: string;
  canteen_id: string;
  table_code: string;
  capacity: number;
  zone: string;
  status: "available" | "occupied" | "maintenance";
}

export interface TableReservation {
  id: string;
  table_id: string;
  table_code?: string;
  table_zone?: string;
  student_id: string;
  student_name?: string;
  slot_date: string;
  slot_label: string;
  party_size: number;
  status: "confirmed" | "cancelled" | "completed" | "no_show";
  booking_code: string;
  created_at: string;
}

export interface Festival {
  id: string;
  name: string;
  slug: string;
  description: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  is_demo: boolean;
}

export interface FestivalStall {
  id: string;
  festival_id: string;
  seller_id: string;
  stall_number: string;
  category: string;
  location_id?: string | null;
  is_approved: boolean;
}

export interface AppNotification {
  id: string;
  user_id: string;
  event_type: string;
  title: string;
  message: string;
  link?: string;
  is_read: boolean;
  created_at: string;
}

export interface Review {
  id: string;
  student_id: string;
  student_name?: string;
  target_type: "canteen" | "seller" | "food_item";
  target_id: string;
  order_id?: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface RewardTransaction {
  id: string;
  user_id: string;
  points_delta: number;
  reason: string;
  reference_id?: string;
  created_at: string;
}

export interface UserAddress {
  id: string;
  user_id: string;
  label: string;
  campus_place_id?: string | null;
  room_details: string;
  is_default: boolean;
}

export interface Complaint {
  id: string;
  reporter_id: string;
  reporter_name?: string;
  order_id?: string | null;
  subject: string;
  description: string;
  status: "open" | "investigating" | "resolved";
  resolution_note?: string | null;
  created_at: string;
}

export interface PlatformSettings {
  id: string;
  base_delivery_fee: number;
  peak_hour_bonus: number;
  batch_bonus_per_order: number;
  convenience_fee: number;
  delivery_points_per_order: number;
  student_points_per_100: number;
  peak_hours_label: string;
}
