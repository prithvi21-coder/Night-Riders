alter table profiles enable row level security;
alter table riders enable row level security;
alter table hostel_locations enable row level security;
alter table categories enable row level security;
alter table products enable row level security;
alter table rider_inventory enable row level security;
alter table stock_transactions enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table rider_cash_ledger enable row level security;
alter table app_settings enable row level security;

create or replace function is_admin() returns boolean language sql stable security definer
set search_path = public as $$ select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and is_active) $$;

create or replace function is_rider() returns boolean language sql stable security definer
set search_path = public as $$ select exists (select 1 from profiles where id = auth.uid() and role = 'rider' and is_active) $$;

create policy "public read locations" on hostel_locations for select using (is_active);
create policy "public read categories" on categories for select using (is_active);
create policy "public read settings" on app_settings for select using (true);
create policy "admin manage locations" on hostel_locations for all using (is_admin()) with check (is_admin());
create policy "admin manage categories" on categories for all using (is_admin()) with check (is_admin());
create policy "admin manage settings" on app_settings for all using (is_admin()) with check (is_admin());

create policy "own profile read" on profiles for select using (id = auth.uid() or is_admin());
create policy "own profile update" on profiles for update using (id = auth.uid()) with check (id = auth.uid() and role = (select role from profiles where id = auth.uid()));

create policy "admin rider access" on riders for all using (is_admin()) with check (is_admin());
create policy "rider own record" on riders for select using (id = auth.uid());

create policy "public read active products" on products for select using (is_active);
create policy "admin manage products" on products for all using (is_admin()) with check (is_admin());

create policy "rider own inventory" on rider_inventory for select using (rider_id = auth.uid());
create policy "admin inventory" on rider_inventory for all using (is_admin()) with check (is_admin());

create policy "admin stock audit" on stock_transactions for all using (is_admin()) with check (is_admin());
create policy "rider own stock audit" on stock_transactions for select using (rider_id = auth.uid());

create policy "customer own orders" on orders for select using (customer_id = auth.uid());
create policy "customer create orders" on orders for insert with check (customer_id = auth.uid());
create policy "rider assigned orders" on orders for select using (rider_id = auth.uid());
create policy "admin all orders" on orders for all using (is_admin()) with check (is_admin());

create policy "customer own order items" on order_items for select using (
  exists (select 1 from orders o where o.id = order_items.order_id and o.customer_id = auth.uid())
);
create policy "rider assigned order items" on order_items for select using (
  exists (select 1 from orders o where o.id = order_items.order_id and o.rider_id = auth.uid())
);
create policy "admin all order items" on order_items for all using (is_admin()) with check (is_admin());

create policy "rider own ledger" on rider_cash_ledger for select using (rider_id = auth.uid());
create policy "admin ledger" on rider_cash_ledger for all using (is_admin()) with check (is_admin());

create or replace view public_hostel_stock as
select r.assigned_hostel as hostel_name,
       r.assigned_block as block_name,
       ri.product_id,
       sum(greatest(ri.assigned_qty - ri.reserved_qty, 0))::integer as available_qty
from riders r
join rider_inventory ri on ri.rider_id = r.id
where r.is_on_duty
group by r.assigned_hostel, r.assigned_block, ri.product_id;

grant select on public_hostel_stock to anon, authenticated;

create or replace function admin_assign_stock(p_rider_id uuid,p_product_id uuid,p_qty integer)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Forbidden'; end if;
  if p_qty <= 0 then raise exception 'Quantity must be positive'; end if;
  perform 1 from products where id=p_product_id for update;
  if not found then raise exception 'Product not found'; end if;
  update products set master_stock_qty=master_stock_qty-p_qty
  where id=p_product_id and master_stock_qty>=p_qty;
  if not found then raise exception 'Insufficient master stock'; end if;
  insert into rider_inventory(rider_id,product_id,assigned_qty,reserved_qty)
  values(p_rider_id,p_product_id,p_qty,0)
  on conflict(rider_id,product_id) do update set assigned_qty=rider_inventory.assigned_qty+p_qty,updated_at=now();
  insert into stock_transactions(product_id,rider_id,type,qty_change,performed_by,note)
  values(p_product_id,p_rider_id,'assign_to_rider',p_qty,auth.uid(),'Admin stock assignment');
end $$;

create or replace function admin_reclaim_stock(p_rider_id uuid,p_product_id uuid,p_qty integer)
returns void language plpgsql security definer set search_path=public as $$
declare v_available integer;
begin
  if not is_admin() then raise exception 'Forbidden'; end if;
  if p_qty <= 0 then raise exception 'Quantity must be positive'; end if;
  select assigned_qty-reserved_qty into v_available from rider_inventory
  where rider_id=p_rider_id and product_id=p_product_id for update;
  if v_available is null or v_available<p_qty then raise exception 'Insufficient available rider stock'; end if;
  update rider_inventory set assigned_qty=assigned_qty-p_qty,updated_at=now()
  where rider_id=p_rider_id and product_id=p_product_id;
  update products set master_stock_qty=master_stock_qty+p_qty where id=p_product_id;
  insert into stock_transactions(product_id,rider_id,type,qty_change,performed_by,note)
  values(p_product_id,p_rider_id,'return_to_warehouse',-p_qty,auth.uid(),'Admin reclaimed stock');
end $$;
