import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { ArrowLeft, Phone } from "lucide-react";
const supabase=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY);

export default function Orders({id}:{id?:string}) {
  const [orders,setOrders]=useState<any[]>([]);
  const [order,setOrder]=useState<any>(null);
  const [items,setItems]=useState<any[]>([]);
  const [seconds,setSeconds]=useState(0);
  useEffect(()=>{
    async function load(){
      if(id){
        const {data}=await supabase.from("orders").select("*").eq("id",id).single();setOrder(data);
        const itemsRes=await supabase.from("order_items").select("*").eq("order_id",id);setItems(itemsRes.data??[]);
      }else{
        const {data}=await supabase.from("orders").select("*").order("created_at",{ascending:false});setOrders(data??[]);
      }
    }load();
  },[id]);
  useEffect(()=>{
    if(!order)return;
    const tick=()=>setSeconds(Math.max(0,Math.ceil((new Date(order.estimated_delivery_at).getTime()-Date.now())/1000)));
    tick();const timer=setInterval(tick,1000);return()=>clearInterval(timer);
  },[order]);
  const mm=String(Math.floor(seconds/60)).padStart(2,"0"),ss=String(seconds%60).padStart(2,"0");
  if(id&&order)return <main className="tracking"><button className="back" onClick={()=>location.href="/orders"}><ArrowLeft/> My orders</button>
    <section className="tracking-card"><small>LIVE ETA</small><h1>{seconds>0?`${mm}:${ss}`:"Arriving any moment"}</h1>
      <div className="steps">{["placed","accepted","out_for_delivery","completed"].map((s,i)=><b key={s} className={["placed","accepted","out_for_delivery","completed"].indexOf(order.status)>=i?"done":""}><i/>{["Order Placed","Rider Accepted","On the Way","Delivered"][i]}</b>)}</div>
    </section><section className="tracking-card"><h3>{order.order_code} · {order.hostel_name} / {order.block_name} / {order.room_number}</h3>
      {items.map(i=><div className="cart-row" key={i.id}><span>{i.product_name_snapshot}<small>Qty {i.quantity}</small></span><b>₹{i.line_total}</b></div>)}
      <div className="bill"><strong>Total <b>₹{order.total_amount}</b></strong></div>{order.rider_id&&order.status!=="placed"&&<a className="call" href={`tel:${order.customer_phone}`}><Phone/> Call rider</a>}
    </section></main>;
  return <main className="orders-page"><h1>My Orders</h1>{orders.map(o=><button className="order-row" key={o.id} onClick={()=>location.href=`/orders/${o.id}`}><span><b>{o.order_code}</b><small>{o.hostel_name} · {o.status}</small></span><strong>₹{o.total_amount}</strong></button>)}</main>;
}
