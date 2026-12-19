create or replace function place_order(p_items jsonb,p_hostel text,p_block text,p_room text,p_phone text)
returns uuid language plpgsql security definer set search_path=public as $$
declare
  v_item jsonb;
  v_product products%rowtype;
  v_quantity integer;
  v_rider uuid;
  v_order uuid;
  v_subtotal numeric(10,2):=0;
  v_fee numeric(10,2);
  v_eta integer;
  v_total numeric(10,2);
  v_code text;
  v_active_orders integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists(select 1 from hostel_locations h where h.hostel_name=p_hostel and h.block_name=p_block and h.room_number=p_room and h.is_active)
  then raise exception 'Invalid delivery location'; end if;
  if p_phone !~ '^[6-9][0-9]{9}$' then raise exception 'Invalid Indian mobile number'; end if;
  if jsonb_array_length(p_items)=0 then raise exception 'Cart is empty'; end if;
  if not (select store_open from app_settings where id=1) then raise exception 'Store is currently closed'; end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity <= 0 then raise exception 'Invalid quantity'; end if;
    select * into v_product from products where id=(v_item->>'product_id')::uuid and is_active for update;
    if v_product.id is null then raise exception 'Product unavailable'; end if;
  end loop;

  select r.id into v_rider
  from riders r
  where r.is_on_duty and r.assigned_hostel=p_hostel
    and (r.assigned_block is null or r.assigned_block=p_block)
    and not exists (
      select 1
      from jsonb_array_elements(p_items) i
      where coalesce((select assigned_qty-reserved_qty from rider_inventory ri
                     where ri.rider_id=r.id and ri.product_id=(i->>'product_id')::uuid),0)
            < (i->>'quantity')::integer
    )
  order by (
    select count(*) from orders o
    where o.rider_id=r.id and o.status in ('placed','accepted','out_for_delivery')
  ), r.created_at
  limit 1;
  if v_rider is null then
    raise exception 'Out of stock: no rider can fulfill the cart';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select * into v_product from products where id=(v_item->>'product_id')::uuid and is_active for update;
    v_quantity := (v_item->>'quantity')::integer;
    update rider_inventory set reserved_qty=reserved_qty+v_quantity,updated_at=now()
    where rider_id=v_rider and product_id=v_product.id
      and assigned_qty-reserved_qty>=v_quantity;
    if not found then raise exception 'Out of stock: %', v_product.name; end if;
    v_subtotal := v_subtotal + v_product.selling_price*v_quantity;
  end loop;

  select delivery_fee,default_eta_minutes into v_fee,v_eta from app_settings where id=1;
  v_total := v_subtotal+v_fee;
  if v_total < (select min_order_amount from app_settings where id=1) then
    raise exception 'Minimum order amount is ₹%', (select min_order_amount from app_settings where id=1);
  end if;
  v_code := '#LP'||lpad((floor(random()*9000)+1000)::integer::text,4,'0');

  insert into orders(order_code,customer_id,rider_id,hostel_name,block_name,room_number,customer_phone,subtotal,delivery_fee,total_amount,status,estimated_delivery_at)
  values(v_code,auth.uid(),v_rider,p_hostel,p_block,p_room,p_phone,v_subtotal,v_fee,v_total,'placed',now()+make_interval(mins=>v_eta))
  returning id into v_order;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select * into v_product from products where id=(v_item->>'product_id')::uuid for update;
    v_quantity := (v_item->>'quantity')::integer;
    insert into order_items(order_id,product_id,product_name_snapshot,unit_price_snapshot,cost_price_snapshot,quantity,line_total)
    values(v_order,v_product.id,v_product.name,v_product.selling_price,v_product.cost_price,v_quantity,v_product.selling_price*v_quantity);
  end loop;
  return v_order;
end $$;

create or replace function accept_order(p_order_id uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
  update orders set status='accepted'
  where id=p_order_id and rider_id=auth.uid() and status='placed';
  if not found then raise exception 'Order cannot be accepted'; end if;
end $$;

create or replace function mark_out_for_delivery(p_order_id uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
  update orders set status='out_for_delivery'
  where id=p_order_id and rider_id=auth.uid() and status='accepted';
  if not found then raise exception 'Order cannot be marked out for delivery'; end if;
end $$;

create or replace function complete_order(p_order_id uuid,p_payment_method payment_method,p_payment_proof_path text,p_cash_confirmed_amount numeric)
returns void language plpgsql security definer set search_path=public as $$
declare v_order orders%rowtype; v_item order_items%rowtype;
begin
  select * into v_order from orders where id=p_order_id for update;
  if v_order.id is null then raise exception 'Order not found'; end if;
  if not is_admin() and v_order.rider_id<>auth.uid() then raise exception 'Forbidden'; end if;
  if v_order.status not in ('accepted','out_for_delivery') then raise exception 'Order cannot be completed'; end if;
  if p_payment_method='upi' and coalesce(p_payment_proof_path,'')='' then raise exception 'UPI payment proof is required'; end if;
  if p_payment_method='cash' then
    if p_cash_confirmed_amount<>v_order.total_amount then raise exception 'Cash amount does not match order total'; end if;
    if (select require_cash_proof_photo from app_settings where id=1) and coalesce(p_payment_proof_path,'')='' then raise exception 'Cash proof photo is required'; end if;
  end if;

  for v_item in select * from order_items where order_id=p_order_id
  loop
    update rider_inventory set assigned_qty=assigned_qty-v_item.quantity,
      reserved_qty=reserved_qty-v_item.quantity,updated_at=now()
    where rider_id=v_order.rider_id and product_id=v_item.product_id
      and assigned_qty>=v_item.quantity and reserved_qty>=v_item.quantity;
    if not found then raise exception 'Inventory changed while completing order'; end if;
    insert into stock_transactions(product_id,rider_id,order_id,type,qty_change,performed_by,note)
    values(v_item.product_id,v_order.rider_id,p_order_id,'sale_deduct',-v_item.quantity,auth.uid(),'Sale completion');
  end loop;

  update orders set status='completed',completed_at=now(),payment_method=p_payment_method,
    payment_proof_url=p_payment_proof_path
  where id=p_order_id;

  if p_payment_method='cash' then
    insert into rider_cash_ledger(rider_id,order_id,month_key,entry_type,amount,note,recorded_by)
    values(v_order.rider_id,p_order_id,to_char(now(),'YYYY-MM'),'cash_collected',v_order.total_amount,'Cash collected',auth.uid());
  end if;
end $$;

create or replace function cancel_order(p_order_id uuid,p_reason text)
returns void language plpgsql security definer set search_path=public as $$
declare v_order orders%rowtype; v_item order_items%rowtype;
begin
  select * into v_order from orders where id=p_order_id for update;
  if v_order.id is null then raise exception 'Order not found'; end if;
  if not is_admin() and v_order.rider_id<>auth.uid() and v_order.customer_id<>auth.uid()
  then raise exception 'Forbidden'; end if;
  if v_order.status='out_for_delivery' or v_order.status='completed' or v_order.status='cancelled'
  then raise exception 'Order cannot be cancelled'; end if;

  for v_item in select * from order_items where order_id=p_order_id
  loop
    update rider_inventory set reserved_qty=reserved_qty-v_item.quantity,updated_at=now()
    where rider_id=v_order.rider_id and product_id=v_item.product_id
      and reserved_qty>=v_item.quantity;
  end loop;
  update orders set status='cancelled' where id=p_order_id;
  insert into stock_transactions(product_id,rider_id,order_id,type,qty_change,performed_by,note)
  select product_id,v_order.rider_id,p_order_id,'manual_adjust',0,auth.uid(),coalesce(p_reason,'Order cancelled')
  from order_items where order_id=p_order_id;
end $$;

create or replace function admin_settle_rider_cash(p_rider_id uuid,p_amount numeric,p_month_key text,p_note text)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Forbidden'; end if;
  if p_amount<=0 then raise exception 'Settlement amount must be positive'; end if;
  if p_month_key !~ '^[0-9]{4}-[0-9]{2}$' then raise exception 'Invalid month key'; end if;
  insert into rider_cash_ledger(rider_id,month_key,entry_type,amount,note,recorded_by)
  values(p_rider_id,p_month_key,'cash_settled',-p_amount,coalesce(p_note,'Cash settled'),auth.uid());
end $$;
