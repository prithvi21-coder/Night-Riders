import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import Orders from './Orders.tsx'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { useParams } from 'react-router-dom'

if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(()=>{})

function OrdersRoute(){ const {id}=useParams(); return <Orders id={id}/> }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter><Routes><Route path="/" element={<App/>}/><Route path="/orders" element={<Orders/>}/><Route path="/orders/:id" element={<OrdersRoute/>}/></Routes></BrowserRouter>
  </StrictMode>,
)
