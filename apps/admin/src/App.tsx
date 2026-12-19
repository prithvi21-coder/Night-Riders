import { useEffect, useState } from "react";
import { createClient, type User } from "@supabase/supabase-js";
import { LayoutDashboard, Users, Package, ClipboardList, MapPin, LogOut } from "lucide-react";
import "./App.css";
const supabase=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY);

export default function App(){
 const [user,setUser]=useState<User|null>(null);const [profile,setProfile]=useState<any>(null);const [tab,setTab]=useState("Overview");
 const [email,setEmail]=useState("");const [password,setPassword]=useState("");
 const [riders,setRiders]=useState<any[]>([]);const [products,setProducts]=useState<any[]>([]);const [orders,setOrders]=useState<any[]>([]);const [locations,setLocations]=useState<any[]>([]);
 const [ledger,setLedger]=useState<any[]>([]);const [settings,setSettings]=useState<any>(null);
 useEffect(()=>{supabase.auth.getSession().then(({data})=>setUser(data.session?.user??null));const sub=supabase.auth.onAuthStateChange((_e,s)=>setUser(s?.user??null));return()=>sub.data.subscription.unsubscribe()},[]);
 useEffect(()=>{if(!user)return;load()},[user]);
 async function load(){
  const p=await supabase.from("profiles").select("*").eq("id",user!.id).single();if(p.data?.role!=="admin"){setProfile(p.data);return;}
  setProfile(p.data);
  const [r,pr,o,l,le,s]=await Promise.all([
   supabase.from("riders").select("*"),supabase.from("products").select("*,categories(name)").order("name"),
   supabase.from("orders").select("*").order("created_at",{ascending:false}),supabase.from("hostel_locations").select("*").order("hostel_name"),
   supabase.from("rider_cash_ledger").select("*"),supabase.from("app_settings").select("*").eq("id",1).single()]);
  setRiders(r.data??[]);setProducts(pr.data??[]);setOrders(o.data??[]);setLocations(l.data??[]);setLedger(le.data??[]);setSettings(s.data);
 }
 async function login(e:any){e.preventDefault();const {error}=await supabase.auth.signInWithPassword({email,password});if(error)alert(error.message)}
 async function createRider(e:any){e.preventDefault();const f=new FormData(e.currentTarget);const body={full_name:f.get("name"),username:f.get("username"),password:f.get("password"),assigned_hostel:f.get("hostel"),assigned_block:f.get("block")||null};
  const {data,error}=await supabase.functions.invoke("admin-create-rider",{body});if(error||data?.error)return alert(error?.message||data.error);e.currentTarget.reset();load()}
 async function assignStock(rider:string,product:string,qty:number){const {error}=await supabase.rpc("admin_assign_stock",{p_rider_id:rider,p_product_id:product,p_qty:qty});if(error)return alert(error.message);load()}
 async function reclaimStock(rider:string,product:string,qty:number){const {error}=await supabase.rpc("admin_reclaim_stock",{p_rider_id:rider,p_product_id:product,p_qty:qty});if(error)return alert(error.message);load()}
 async function settle(rider:string){const amount=Number(prompt("Settlement amount"));if(!amount)return;const month=new Date().toISOString().slice(0,7);const {error}=await supabase.rpc("admin_settle_rider_cash",{p_rider_id:rider,p_amount:amount,p_month_key:month,p_note:"Cash settled by admin"});if(error)return alert(error.message);load()}
 async function updateSetting(key:string,value:boolean){const {error}=await supabase.from("app_settings").update({[key]:value}).eq("id",1);if(error)return alert(error.message);load()}
 if(!user)return <main className="admin-login"><form onSubmit={login}><h1>Night Riders Admin</h1><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label><button>Sign in</button></form></main>;
 if(profile?.role!== "admin")return <main className="admin-login"><div><h2>Admin access required</h2><button onClick={()=>supabase.auth.signOut()}>Sign out</button></div></main>;
 const sales=orders.filter(o=>o.status==="completed").reduce((n,o)=>n+Number(o.total_amount),0);const cashDue=ledger.reduce((n,l)=>n+Number(l.amount),0);
 return <div className="admin-app"><aside><h2><span>NR</span> Night Riders</h2><nav>{[
  ["Overview",LayoutDashboard],["Riders",Users],["Inventory",Package],["Live Orders",ClipboardList],["Locations & Settings",MapPin]].map((item)=>{const n=item[0] as string;const I=item[1] as any;return <button key={n} className={tab===n?"active":""} onClick={()=>setTab(n)}><I/> {n}</button>})}</nav><button className="logout" onClick={()=>supabase.auth.signOut()}><LogOut/> Sign out</button></aside>
 <main><header><h1>{tab}</h1><b>Campus operations</b></header>
 {tab==="Overview"&&<><section className="kpis"><div><small>Total Sales</small><strong>₹{sales}</strong></div><div><small>Completed Orders</small><strong>{orders.filter(o=>o.status==="completed").length}</strong></div><div><small>Pending Rider Cash</small><strong>₹{cashDue}</strong></div><div><small>Active Riders</small><strong>{riders.filter(r=>r.is_on_duty).length}</strong></div></section><section className="panel"><h3>Live orders</h3>{orders.filter(o=>["placed","accepted","out_for_delivery"].includes(o.status)).map(o=><div className="table-row" key={o.id}><b>{o.order_code}</b><span>{o.hostel_name} · {o.status}</span><strong>₹{o.total_amount}</strong></div>)}</section></>}
 {tab==="Riders"&&<><section className="panel"><h3>Create Rider</h3><form className="rider-form" onSubmit={createRider}><input name="name" placeholder="Full Name" required/><input name="username" placeholder="Username" required/><input name="password" type="password" placeholder="Temporary Password" minLength={8} required/><input name="hostel" placeholder="Assigned Hostel" required/><input name="block" placeholder="Block (optional)"/><button>Create Rider</button></form></section><section className="panel"><h3>Delivery partners</h3>{riders.map(r=><div className="rider-row" key={r.id}><div><b>{r.username}</b><small>{r.assigned_hostel} · {r.assigned_block||"Whole hostel"}</small></div><span>{r.is_on_duty?"On duty":"Off duty"}</span><button onClick={()=>settle(r.id)}>Mark Cash Collected</button></div>)}</section></>}
 {tab==="Inventory"&&<><section className="panel"><h3>Stock allocation</h3><StockAction riders={riders} products={products} onAssign={assignStock} onReclaim={reclaimStock}/></section><section className="panel"><h3>Warehouse products</h3>{products.map(p=><div className="table-row" key={p.id}><b>{p.name}</b><span>{p.categories?.name} · ₹{p.selling_price}</span><strong>{p.master_stock_qty} units</strong></div>)}</section></>}
 {tab==="Live Orders"&&<section className="panel"><h3>All orders</h3>{orders.map(o=><div className="table-row" key={o.id}><b>{o.order_code}</b><span>{o.hostel_name} · {o.status} · {o.payment_method||"unpaid"}</span><strong>₹{o.total_amount}</strong></div>)}</section>}
 {tab==="Locations & Settings"&&(
   <>
     <section className="panel">
       <h3>Campus locations</h3>
       {locations.slice(0,30).map(l=><div className="table-row" key={l.id}>
         <b>{l.hostel_name} · {l.block_name}</b>
         <span>Floor {l.floor_number} · Room {l.room_number}</span>
         <strong>{l.is_active?"Active":"Inactive"}</strong>
       </div>)}
     </section>
     {settings&&(
       <section className="panel">
         <h3>App settings</h3>
         <div className="settings">
           <label><input type="checkbox" checked={settings.store_open} onChange={e=>updateSetting("store_open",e.target.checked)}/> Store open</label>
           <label><input type="checkbox" checked={settings.require_cash_proof_photo} onChange={e=>updateSetting("require_cash_proof_photo",e.target.checked)}/> Require photo for cash</label>
           <p>Delivery fee: ₹{settings.delivery_fee} · Minimum: ₹{settings.min_order_amount} · ETA: {settings.default_eta_minutes} min</p>
         </div>
       </section>
     )}
   </>
 )}
 </main></div>
}
function StockAction({riders,products,onAssign,onReclaim}:{riders:any[];products:any[];onAssign:any;onReclaim:any}){
 const [r,setR]=useState("");const [p,setP]=useState("");const [q,setQ]=useState(1);
 return <div className="stock-action"><select value={r} onChange={e=>setR(e.target.value)}><option value="">Select rider</option>{riders.map(x=><option key={x.id} value={x.id}>{x.username}</option>)}</select><select value={p} onChange={e=>setP(e.target.value)}><option value="">Select product</option>{products.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select><input type="number" min="1" value={q} onChange={e=>setQ(Number(e.target.value))}/><button onClick={()=>r&&p&&onAssign(r,p,q)}>Assign</button><button onClick={()=>r&&p&&onReclaim(r,p,q)}>Reclaim</button></div>
}
