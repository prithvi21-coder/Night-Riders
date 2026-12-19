export type Role = "customer" | "rider" | "admin";
export type OrderStatus = "placed" | "accepted" | "out_for_delivery" | "completed" | "cancelled";
export type PaymentMethod = "upi" | "cash";

export interface HostelLocation {
  id: string;
  hostel_name: string;
  block_name: string;
  floor_number: number;
  room_number: string;
  is_active: boolean;
}

export interface Category {
  id: string;
  name: string;
  image_url: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface Product {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  unit_label: string;
  image_url: string | null;
  mrp: number;
  selling_price: number;
  cost_price: number;
  is_veg: boolean;
  master_stock_qty: number;
  low_stock_threshold: number;
  is_active: boolean;
  available_qty?: number;
}

export interface Order {
  id: string;
  order_code: string;
  customer_id: string;
  rider_id: string | null;
  hostel_name: string;
  block_name: string;
  room_number: string;
  customer_phone: string;
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  status: OrderStatus;
  estimated_delivery_at: string;
  payment_method: PaymentMethod | null;
  completed_at: string | null;
  created_at: string;
}
