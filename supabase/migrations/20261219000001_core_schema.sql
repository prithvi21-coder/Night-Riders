create extension if not exists pgcrypto;

do $$ begin
  create type user_role as enum ('customer','rider','admin');
exception when duplicate_object then null; end $$;
do $$ begin
  create type order_status as enum ('placed','accepted','out_for_delivery','completed','cancelled');
exception when duplicate_object then null; end $$;
do $$ begin
  create type payment_method as enum ('upi','cash');
exception when duplicate_object then null; end $$;
do $$ begin
  create type stock_transaction_type as enum ('warehouse_in','assign_to_rider','return_to_warehouse','sale_deduct','manual_adjust');
exception when duplicate_object then null; end $$;
do $$ begin
  create type cash_entry_type as enum ('cash_collected','cash_settled');
exception when duplicate_object then null; end $$;

create table if not exists hostel_locations (
  id uuid primary key default gen_random_uuid(),
  hostel_name text not null,
  block_name text not null,
  floor_number integer not null check (floor_number >= 0),
  room_number text not null,
  is_active boolean not null default true,
  unique(hostel_name, block_name, room_number)
);

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role user_role not null default 'customer',
  full_name text,
  email text,
  phone_number text check (phone_number is null or phone_number ~ '^[6-9][0-9]{9}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists riders (
  id uuid primary key references profiles(id) on delete cascade,
  username text unique not null,
  assigned_hostel text not null,
  assigned_block text,
  is_on_duty boolean not null default true,
  created_by_admin_id uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  image_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true
);

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references categories(id),
  name text not null,
  description text,
  unit_label text not null,
  image_url text,
  mrp numeric(10,2) not null check (mrp >= 0),
  selling_price numeric(10,2) not null check (selling_price >= 0),
  cost_price numeric(10,2) not null check (cost_price >= 0),
  is_veg boolean not null default true,
  master_stock_qty integer not null default 0 check (master_stock_qty >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  is_active boolean not null default true
);

create table if not exists rider_inventory (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null references riders(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  assigned_qty integer not null default 0 check (assigned_qty >= 0),
  reserved_qty integer not null default 0 check (reserved_qty >= 0),
  updated_at timestamptz not null default now(),
  unique(rider_id, product_id),
  check (reserved_qty <= assigned_qty)
);

create table if not exists stock_transactions (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id),
  rider_id uuid references riders(id),
  order_id uuid,
  type stock_transaction_type not null,
  qty_change integer not null,
  performed_by uuid references profiles(id),
  note text,
  created_at timestamptz not null default now()
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  order_code text unique not null,
  customer_id uuid not null references profiles(id),
  rider_id uuid references riders(id),
  hostel_name text not null,
  block_name text not null,
  room_number text not null,
  customer_phone text not null,
  subtotal numeric(10,2) not null check (subtotal >= 0),
  delivery_fee numeric(10,2) not null check (delivery_fee >= 0),
  total_amount numeric(10,2) not null check (total_amount >= 0),
  status order_status not null default 'placed',
  estimated_delivery_at timestamptz not null,
  payment_method payment_method,
  payment_proof_url text,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table stock_transactions
  add constraint stock_transactions_order_fk foreign key (order_id) references orders(id);

create table if not exists order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid not null references products(id),
  product_name_snapshot text not null,
  unit_price_snapshot numeric(10,2) not null check (unit_price_snapshot >= 0),
  cost_price_snapshot numeric(10,2) not null check (cost_price_snapshot >= 0),
  quantity integer not null check (quantity > 0),
  line_total numeric(10,2) not null check (line_total >= 0)
);

create table if not exists rider_cash_ledger (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null references riders(id),
  order_id uuid references orders(id),
  month_key text not null check (month_key ~ '^[0-9]{4}-[0-9]{2}$'),
  entry_type cash_entry_type not null,
  amount numeric(10,2) not null,
  note text,
  recorded_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists app_settings (
  id integer primary key default 1 check (id = 1),
  rider_form_url text not null default 'https://forms.gle/REPLACE_ME',
  delivery_fee numeric(10,2) not null default 20 check (delivery_fee >= 0),
  min_order_amount numeric(10,2) not null default 99 check (min_order_amount >= 0),
  default_eta_minutes integer not null default 10 check (default_eta_minutes > 0),
  store_open boolean not null default true,
  require_cash_proof_photo boolean not null default false
);
insert into app_settings(id) values (1) on conflict (id) do nothing;

create index if not exists idx_profiles_role on profiles(role);
create index if not exists idx_rider_inventory_rider_product on rider_inventory(rider_id, product_id);
create index if not exists idx_orders_rider_status on orders(rider_id,status);
create index if not exists idx_orders_customer on orders(customer_id,created_at desc);
create index if not exists idx_order_items_order on order_items(order_id);
