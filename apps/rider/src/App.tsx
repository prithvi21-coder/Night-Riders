import { useEffect, useState } from "react";
import { createClient, type User } from "@supabase/supabase-js";
import { Bell, Package, IndianRupee, Phone, Power, Upload, CheckCircle } from "lucide-react";
import "./App.css";

const supabase=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY);
export default function App(){
 const [user,setUser]=useState<User|null>(null);const [rider,setRider]=useState<any>(null);const [profile,setProfile]=useState<any>(null);
 const [orders,setOrders]=useState<any[]>([]);const [tab,setTab]=useState("New");const [stock,setStock]=useState<any[]>([]);
 const [ledger,setLedger]=useState<any[]>([]);const [settings,setSettings]=useState<any>({require_cash_proof_photo:false});
 const [username,setUsername]=useState("");const [password,setPassword]=useState("");
 const [complete,setComplete]=useState<any>(null);const [payment,setPayment]=useState("upi");const [proof,setProof]=useState("");
 const [cashConfirmed,setCashConfirmed]=useState(false);const [uploading,setUploading]=useState(false);

 useEffect(()=>{supabase.auth.getSession().then(({data})=>setUser(data.session?.user??null));const sub=supabase.auth.onAuthStateChange((_e,s)=>setUser(s?.user??null));return()=>sub.data.subscription.unsubscribe()},[]);
 useEffect(()=>{if(!user)return;load();const channel=supabase.channel("rider-orders").on("postgres_changes",{event:"*",schema:"public",table:"orders"},(payload)=>{if(payload.eventType==="INSERT"&&payload.new){navigator.vibrate?.([120,60,120]);const context=new AudioContext();const oscillator=context.createOscillator();oscillator.frequency.value=880;oscillator.connect(context.destination);oscillator.start();setTimeout(()=>{oscillator.stop();void context.close()},220)}load()}).subscribe();return()=>{supabase.removeChannel(channel)}},[user]);
 async function load(){
  const [r,p,l,o,i,s]=await Promise.all([
   supabase.from("riders").select("*").eq("id",user!.id).single(),
   supabase.from("profiles").select("*").eq("id",user!.id).single(),
   supabase.from("rider_cash_ledger").select("*").eq("rider_id",user!.id).order("created_at",{ascending:false}),
   supabase.from("orders").select("*").eq("rider_id",user!.id).order("created_at",{ascending:false}),
   supabase.from("rider_inventory").select("*,products(*)").eq("rider_id",user!.id),
   supabase.from("app_settings").select("*").eq("id",1).single(),
  ]);setRider(r.data);setProfile(p.data);setLedger(l.data??[]);setOrders(o.data??[]);setStock(i.data??[]);if(s.data)setSettings(s.data);
 }
 async function login(e:any){e.preventDefault();const synthetic=`${username.toLowerCase()}@riders.campus.local`;const {error}=await supabase.auth.signInWithPassword({email:synthetic,password});if(error)alert(error.message)}
 async function toggleDuty(){await supabase.from("riders").update({is_on_duty:!rider.is_on_duty}).eq("id",user!.id);load()}
 async function action(order:any,next:string){
  const fn=next==="accepted"?"accept_order":next==="out_for_delivery"?"mark_out_for_delivery":null;if(fn){const {error}=await supabase.rpc(fn,{p_order_id:order.id});if(error)return alert(error.message)}load();
 }
 async function uploadProof(file:File){
  if(!complete)return;if(file.size>5*1024*1024)return alert("Image must be under 5MB");
  setUploading(true);
  const path=`${complete.id}/${Date.now()}-${file.name}`;
  const {error}=await supabase.storage.from("payment-proofs").upload(path,file,{contentType:file.type,upsert:false});
  if(error){setUploading(false);return alert(error.message)}setProof(path);setUploading(false);
 }
 async function completeOrder(){
  if(payment==="upi"&&!proof)return;
  if(payment==="cash"&&!cashConfirmed)return;
  if(payment==="cash"&&settings.require_cash_proof_photo&&!proof)return;
  const {error}=await supabase.rpc("complete_order",{p_order_id:complete.id,p_payment_method:payment,p_payment_proof_path:proof||null,p_cash_confirmed_amount:payment==="cash"?complete.total_amount:0});
  if(error)return alert(error.message);setComplete(null);setProof("");setCashConfirmed(false);load();
 }
 if(!user)return <main className="rider-login"><div className="login-card"><span className="brand">NR</span><h1>Rider Login</h1><form onSubmit={login}><label>Username<input value={username} onChange={e=>setUsername(e.target.value)} autoComplete="username"/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password"/></label><button>Login</button></form><p>Contact Admin for login credentials or password reset</p></div></main>;
 const month=new Date().toISOString().slice(0,7);
 const monthDue=ledger.filter(l=>l.month_key===month).reduce((n,l)=>n+Number(l.amount),0);
 const filtered=tab==="New"?orders.filter(o=>o.status==="placed"):tab==="Active"?orders.filter(o=>["accepted","out_for_delivery"].includes(o.status)):orders.filter(o=>["completed","cancelled"].includes(o.status));
 return <main className="rider-app"><header><div><b>{profile?.full_name||rider?.username}</b><small>{rider?.assigned_hostel}{rider?.assigned_block?` · ${rider.assigned_block}`:" · Whole hostel"}</small></div><button className={rider?.is_on_duty?"duty on":"duty"} onClick={toggleDuty}><Power/> {rider?.is_on_duty?"On Duty":"Off Duty"}</button></header>
 <section className="cash-card"><IndianRupee/><div><small>Cash to Submit (This Month)</small><strong>₹{monthDue.toFixed(2)}</strong></div></section>
 <nav><button className={tab==="New"?"active":""} onClick={()=>setTab("New")}><Bell/> New</button><button className={tab==="Active"?"active":""} onClick={()=>setTab("Active")}><Package/> Active</button><button className={tab==="Completed"?"active":""} onClick={()=>setTab("Completed")}><CheckCircle/> Completed</button><button className={tab==="Stock"?"active":""} onClick={()=>setTab("Stock")}>Stock</button></nav>
 {tab==="Stock"?<section className="stock-list">{stock.map(s=><div className="stock-row" key={s.id}><div><b>{s.products.name}</b><small>{s.products.unit_label}</small></div><div><span>{s.assigned_qty-s.reserved_qty}<small>Available</small></span><em>{s.reserved_qty} reserved</em></div></div>)}</section>:<section className="order-list">{filtered.map(o=><article key={o.id} className="order-card"><div className="order-head"><b>{o.order_code}</b><span>{o.status}</span></div><h2>{o.hostel_name} · {o.block_name}<br/>Room {o.room_number}</h2><a className="call" href={`tel:${o.customer_phone}`}><Phone/> Call customer</a><div className="amount">₹{o.total_amount}<small>to collect</small></div>{o.status==="placed"&&<button className="primary" onClick={()=>action(o,"accepted")}>Accept Order</button>} {o.status==="accepted"&&<button className="primary" onClick={()=>action(o,"out_for_delivery")}>Out for Delivery</button>} {o.status==="out_for_delivery"&&<button className="primary" onClick={()=>{setComplete(o);setPayment("upi");setCashConfirmed(false);setProof("")}}>Mark Completed</button>}</article>)}</section>}
 {tab==="Completed"&&<section className="ledger"><h3>Monthly ledger</h3>{ledger.map(l=><div key={l.id}><span>{l.entry_type.replace("_"," ")} · {l.month_key}</span><b className={Number(l.amount)<0?"settled":""}>₹{l.amount}</b></div>)}</section>}
 {complete&&<div className="modal-wrap"><section className="payment-modal"><h2>Payment verification</h2><button className={payment==="upi"?"pay active":"pay"} onClick={()=>setPayment("upi")}>UPI / Online</button><button className={payment==="cash"?"pay active":"pay"} onClick={()=>setPayment("cash")}>Cash</button>
 {payment==="upi"?<><label className="upload"><Upload/> Upload payment screenshot<input type="file" accept="image/*" capture="environment" onChange={e=>e.target.files&&uploadProof(e.target.files[0])}/></label>{proof&&<p className="success">Upload complete</p>}</>:<><label className="confirm"><input type="checkbox" checked={cashConfirmed} onChange={e=>setCashConfirmed(e.target.checked)}/> I have collected ₹{complete.total_amount} in cash</label><p>₹{complete.total_amount} will be added to your monthly cash balance due to Admin.</p>{settings.require_cash_proof_photo&&<label className="upload"><Upload/> Cash proof photo<input type="file" accept="image/*" capture="environment" onChange={e=>e.target.files&&uploadProof(e.target.files[0])}/></label>}</>}
 <button className="primary" disabled={uploading||(payment==="upi"&&!proof)||(payment==="cash"&&!cashConfirmed)||(payment==="cash"&&settings.require_cash_proof_photo&&!proof)} onClick={completeOrder}>Complete Order</button><button className="cancel" onClick={()=>setComplete(null)}>Cancel</button></section></div>}
 </main>
}
