import { useEffect, useMemo, useState } from "react";
import { createClient, type User } from "@supabase/supabase-js";
import { Search, UserRound, MapPin, ChevronDown, Minus, Plus, X } from "lucide-react";
import "./App.css";

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
);
type Product = { id:string; name:string; unit_label:string; mrp:number; selling_price:number; cost_price:number; is_veg:boolean; image_url:string|null; category_id:string; master_stock_qty:number; available_qty?:number };
type Location = { id:string; hostel_name:string; block_name:string; floor_number:number; room_number:string };

export default function App() {
  const [user,setUser]=useState<User|null>(null);
  const [profile,setProfile]=useState<any>(null);
  const [products,setProducts]=useState<Product[]>([]);
  const [categories,setCategories]=useState<any[]>([]);
  const [locations,setLocations]=useState<Location[]>([]);
  const [selected,setSelected]=useState({hostel:"",block:"",room:""});
  const [cart,setCart]=useState<Record<string,number>>({});
  const [settings,setSettings]=useState<any>({delivery_fee:20,min_order_amount:99,default_eta_minutes:10,store_open:true});
  const [showCart,setShowCart]=useState(false);
  const [onboarding,setOnboarding]=useState(false);
  const [phone,setPhone]=useState("");
  const [query,setQuery]=useState("");
  const [category,setCategory]=useState("");

  useEffect(()=>{ supabase.auth.getSession().then(({data})=>setUser(data.session?.user??null)); const sub=supabase.auth.onAuthStateChange((_e,s)=>setUser(s?.user??null)); return()=>sub.data.subscription.unsubscribe(); },[]);
  useEffect(()=>{
    async function load(){
      const [p,c,l,s]=await Promise.all([
        supabase.from("products").select("*").eq("is_active",true),
        supabase.from("categories").select("*").eq("is_active",true).order("sort_order"),
        supabase.from("hostel_locations").select("*").eq("is_active",true).order("hostel_name").order("block_name").order("room_number"),
        supabase.from("app_settings").select("*").eq("id",1).single(),
      ]);
      setProducts(p.data??[]); setCategories(c.data??[]); setLocations(l.data??[]); if(s.data)setSettings(s.data);
    }
    load();
  },[]);
  useEffect(()=>{
    if(!user)return;
    supabase.from("profiles").select("*").eq("id",user.id).maybeSingle().then(({data})=>{
      setProfile(data); if(!data?.phone_number)setOnboarding(true);
    });
  },[user]);

  const hostels=useMemo(()=>[...new Set(locations.map(l=>l.hostel_name))],[locations]);
  const blocks=useMemo(()=>[...new Set(locations.filter(l=>l.hostel_name===selected.hostel).map(l=>l.block_name))],[locations,selected.hostel]);
  const rooms=useMemo(()=>locations.filter(l=>l.hostel_name===selected.hostel&&l.block_name===selected.block).map(l=>l.room_number),[locations,selected]);
  const filtered=products.filter(p=>(!category||p.category_id===category)&&p.name.toLowerCase().includes(query.toLowerCase()));
  const cartItems=Object.entries(cart).map(([id,qty])=>({product:products.find(p=>p.id===id),qty})).filter(x=>x.product);
  const count=cartItems.reduce((n,x)=>n+x.qty,0);
  const total=cartItems.reduce((n,x)=>n+x.qty*x.product!.selling_price,0);

  async function login(){ await supabase.auth.signInWithOAuth({provider:"google",options:{redirectTo:location.origin}}); }
  async function saveOnboarding(){
    if(!/^[6-9][0-9]{9}$/.test(phone)||!selected.hostel||!selected.block||!selected.room)return alert("Complete valid phone and delivery location");
    const {error}=await supabase.from("profiles").upsert({id:user!.id,email:user!.email,full_name:user!.user_metadata.full_name,phone_number:phone,role:"customer"});
    if(error)return alert(error.message);
    setProfile({...profile,phone_number:phone}); setOnboarding(false);
  }
  async function placeOrder(){
    if(!user)return login();
    if(total<settings.min_order_amount)return alert(`Minimum order is ₹${settings.min_order_amount}`);
    if(!selected.hostel||!selected.block||!selected.room)return alert("Select a delivery location");
    const items=cartItems.map(x=>({product_id:x.product!.id,quantity:x.qty}));
    const {data,error}=await supabase.rpc("place_order",{p_items:items,p_hostel:selected.hostel,p_block:selected.block,p_room:selected.room,p_phone:phone||profile?.phone_number});
    if(error)return alert(error.message);
    setCart({}); setShowCart(false); location.href=`/orders/${data}`;
  }
  function changeQty(p:Product,delta:number){
    setCart(c=>{const next=Math.max(0,(c[p.id]||0)+delta); const copy={...c}; if(next===0)delete copy[p.id];else copy[p.id]=next; return copy;});
  }

  return <div className="customer">
    <header className="topbar">
      <div className="brand"><span className="brand-mark">NR</span><div><strong>Night Riders</strong><div className="eta">Delivery in {settings.default_eta_minutes} mins</div></div></div>
      <button className="address" onClick={()=>setOnboarding(true)}><MapPin size={16}/><span>{selected.hostel?`${selected.hostel} · ${selected.block} · ${selected.room}`:"Set delivery address"}</span><ChevronDown size={15}/></button>
      <div className="top-actions">
        <a className="rider-apply" href={import.meta.env.VITE_RIDER_APPLICATION_FORM_URL||"https://forms.gle/REPLACE_ME"} target="_blank" rel="noopener noreferrer">Apply as rider</a>
        {user?<button title="My orders" onClick={()=>location.href="/orders"}><UserRound size={20}/></button>:<button onClick={login}>Sign in</button>}
      </div>
      <label className="search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder='Search "cold coffee", "chips", "maggi"...'/></label>
    </header>
    <main>
      <nav className="categories">{categories.map(c=><button key={c.id} className={category===c.id?"active":""} onClick={()=>setCategory(category===c.id?"":c.id)}><span>{c.name[0]}</span>{c.name}</button>)}</nav>
      <div className="catalog-head"><h1>{category?categories.find(c=>c.id===category)?.name:"Late-night essentials"}</h1><span>{filtered.length} items</span></div>
      <section className="product-grid">{filtered.map(p=>{
        const stock=p.available_qty??p.master_stock_qty??0; const discount=Math.round((1-p.selling_price/p.mrp)*100);
        return <article className={`product ${stock<=0?"out":""}`} key={p.id}>
          <div className="product-image">{p.image_url?<img src={p.image_url}/>:<span>NR</span>}{stock<=0&&<b>Out of stock</b>}</div>
          <div className="product-details">
            <div className="unit">{p.is_veg&&<i/>}{p.unit_label}</div><h3>{p.name}</h3>
            <div className="price"><strong>₹{p.selling_price}</strong><del>₹{p.mrp}</del>{discount>0&&<em>{discount}% OFF</em>}</div>
            {stock>0&&stock<=5&&<div className="low">Only {stock} left</div>}
            {cart[p.id]?<div className="stepper"><button onClick={()=>changeQty(p,-1)}><Minus/></button><b>{cart[p.id]}</b><button onClick={()=>changeQty(p,1)} disabled={stock<=cart[p.id]}><Plus/></button></div>:<button className="add" disabled={stock<=0} onClick={()=>changeQty(p,1)}>ADD</button>}
          </div>
        </article>
      })}</section>
    </main>
    {count>0&&<button className="cart-bar" onClick={()=>setShowCart(true)}><b>{count} items</b><span>View Cart <strong>₹{total+settings.delivery_fee}</strong> →</span></button>}
    {showCart&&<div className="overlay" onMouseDown={()=>setShowCart(false)}><aside className="drawer" onMouseDown={e=>e.stopPropagation()}>
      <div className="drawer-head"><h2>Your cart</h2><button onClick={()=>setShowCart(false)}><X/></button></div>
      {cartItems.map(x=><div className="cart-row" key={x.product!.id}><span>{x.product!.name}<small>{x.product!.unit_label}</small></span><b>₹{x.product!.selling_price*x.qty}</b></div>)}
      <label>Hostel<select value={selected.hostel} onChange={e=>setSelected({hostel:e.target.value,block:"",room:""})}><option value="">Select hostel</option>{hostels.map(h=><option key={h}>{h}</option>)}</select></label>
      <label>Block<select value={selected.block} onChange={e=>setSelected(s=>({...s,block:e.target.value,room:""}))}><option value="">Select block</option>{blocks.map(b=><option key={b}>{b}</option>)}</select></label>
      <label>Room<select value={selected.room} onChange={e=>setSelected(s=>({...s,room:e.target.value}))}><option value="">Select room</option>{rooms.map(r=><option key={r}>{r}</option>)}</select></label>
      <label>Phone<input value={phone||profile?.phone_number||""} onChange={e=>setPhone(e.target.value)} maxLength={10}/></label>
      <div className="bill"><span>Subtotal <b>₹{total}</b></span><span>Delivery fee <b>₹{settings.delivery_fee}</b></span><strong>Total <b>₹{total+settings.delivery_fee}</b></strong></div>
      <button className="checkout" onClick={placeOrder}>Place order · Pay on delivery</button>
    </aside></div>}
    {onboarding&&<div className="overlay"><div className="modal">
      <h2>Complete your profile</h2><p>Required before checkout</p>
      <label>Phone Number<input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="10-digit mobile" maxLength={10}/></label>
      <label>Hostel<select value={selected.hostel} onChange={e=>setSelected({hostel:e.target.value,block:"",room:""})}><option value="">Select</option>{hostels.map(h=><option key={h}>{h}</option>)}</select></label>
      <label>Block<select value={selected.block} onChange={e=>setSelected(s=>({...s,block:e.target.value,room:""}))}><option value="">Select</option>{blocks.map(b=><option key={b}>{b}</option>)}</select></label>
      <label>Room<select value={selected.room} onChange={e=>setSelected(s=>({...s,room:e.target.value}))}><option value="">Select</option>{rooms.map(r=><option key={r}>{r}</option>)}</select></label>
      <button className="checkout" onClick={saveOnboarding}>Save and continue</button>
    </div></div>}
  </div>;
}
