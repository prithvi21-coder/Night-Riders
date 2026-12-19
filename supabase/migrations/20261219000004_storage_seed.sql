insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('payment-proofs','payment-proofs',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=5242880,
allowed_mime_types=array['image/jpeg','image/png','image/webp'];

create policy "riders upload order proofs" on storage.objects for insert to authenticated
with check (
  bucket_id='payment-proofs'
  and exists (
    select 1 from orders o
    where o.rider_id=auth.uid()
      and (storage.foldername(name))[1]=o.id::text
  )
);

create policy "rider and admin read payment proofs" on storage.objects for select to authenticated
using (
  bucket_id='payment-proofs'
  and (
    is_admin()
    or exists (
      select 1 from orders o
      where o.rider_id=auth.uid()
        and (storage.foldername(name))[1]=o.id::text
    )
  )
);

with cat as (
  insert into categories(name,image_url,sort_order,is_active) values
  ('Chips & Munchies',null,1,true),
  ('Cold Drinks',null,2,true),
  ('Cup Noodles',null,3,true),
  ('Chocolates',null,4,true),
  ('Biscuits',null,5,true)
  returning id,name
)
insert into products(category_id,name,description,unit_label,mrp,selling_price,cost_price,is_veg,master_stock_qty,low_stock_threshold,is_active)
select c.id,p.name,p.description,p.unit,p.mrp,p.price,p.cost,true,p.stock,5,true
from cat c
join (values
  ('Chips & Munchies','Classic Salted Chips','48 g','52 g',20,15,10,40),
  ('Chips & Munchies','Masala Munchies','Spicy masala crisps','75 g',30,25,18,40),
  ('Chips & Munchies','Cream & Onion Chips','Cream and onion crisps','52 g',20,18,12,35),
  ('Cold Drinks','Cola','Chilled cola','250 ml',40,35,26,50),
  ('Cold Drinks','Cold Coffee','Ready-to-drink coffee','180 ml',60,55,42,30),
  ('Cold Drinks','Orange Soda','Citrus soft drink','300 ml',35,30,21,35),
  ('Cup Noodles','Masala Cup Noodles','Hot cup of masala noodles','70 g',50,45,34,35),
  ('Cup Noodles','Atta Cup Noodles','Whole wheat noodles','60 g',55,49,38,30),
  ('Cup Noodles','Cheese Cup Noodles','Creamy cheese noodles','70 g',60,54,41,25),
  ('Chocolates','Milk Chocolate','Milk chocolate bar','36 g',50,45,32,35),
  ('Chocolates','Chocolate Wafer','Crunchy chocolate wafer','38 g',35,30,21,40),
  ('Chocolates','Hazelnut Bites','Hazelnut chocolate bites','40 g',70,65,48,20),
  ('Biscuits','Chocolate Biscuits','Chocolate cream biscuits','120 g',40,35,25,40),
  ('Biscuits','Glucose Biscuits','Classic glucose biscuits','200 g',50,45,33,35),
  ('Biscuits','Butter Cookies','Crunchy butter cookies','150 g',60,52,39,30)
) as p(category,name,description,unit,mrp,price,cost,stock) on c.name=p.category;

insert into hostel_locations(hostel_name,block_name,floor_number,room_number,is_active)
select h,b,f,((f-1)*100+r)::text,true
from (values ('BH-1'),('BH-2')) h(h)
cross join (values ('Block A'),('Block B')) b(b)
cross join (values (1),(2)) f(f)
cross join generate_series(1,10) r
on conflict do nothing;
