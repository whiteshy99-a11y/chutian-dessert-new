"use client";
import { useMemo, useRef, useState } from "react";
import OnsiteOrderForm from "./onsite-order-form";
import { openOrderPrint } from "../../lib/order-print";
import { getOrderAmounts } from "../../lib/order-line-message";
import { orderDeposit, paymentDisplayStatus } from "../../lib/order-revenue";
import { printState, pickupMatches, comparePickup, matchesPrint } from "../../lib/order-print-state";

const salesCategories=["小蛋糕","大蛋糕","飲品","加購","其他"];
const statusOptions=["全部","待付款","已付訂金","已付款","已取消"];
const statusIcon={"待付款":"🟡","已付訂金":"🟠","已付款":"🟢","已取消":"🔴"};
function formatTaipei(value){if(!value)return "—";try{return new Intl.DateTimeFormat("zh-TW",{timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date(value))}catch{return value}}
function taipeiDate(){return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())}
function taipeiMonth(){return taipeiDate().slice(0,7)}
function money(value){return new Intl.NumberFormat("zh-TW",{style:"currency",currency:"TWD",maximumFractionDigits:0}).format(Number(value||0))}


// 唯讀統計：依取貨月份分組；舊訂單缺少原始金額時，清楚區分估算及未辨識。
function monthlyPickupStats(orders) {
  const months=new Map();
  const pickupDates=[], createdDates=[];
  let undated=0;
  for(const o of orders){
    if(!["待付款","已付款"].includes(o.status))continue;
    if(o.createdAt){const d=new Date(o.createdAt);if(Number.isFinite(d.getTime())){const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d);const v=Object.fromEntries(parts.map(p=>[p.type,p.value]));createdDates.push(`${v.year}-${v.month}-${v.day}`);}}
    const date=String(o.date||"");
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date){undated++;continue;}
    pickupDates.push(date);
    const month=date.slice(0,7);
    if(!months.has(month))months.set(month,{month,count:0,paid:0,pending:0,recorded:0,estimated:0,estimatedCount:0,unknown:0});
    const row=months.get(month);row.count++;
    if(o.status==="待付款"){row.pending++;continue;}
    row.paid++;
    const saved=[o.total,o.amount,o.totalAmount].map(Number).find(v=>Number.isFinite(v)&&v>0);
    if(saved!==undefined){row.recorded+=saved;continue;}
    const otherExtras=["otherAddons","extrasText","addOnsText","addonsText"].some(k=>String(o[k]||"").trim()&&String(o[k]).trim()!=="無");
    const extra=Number(o.extraStrawberryPrice||0);
    if(otherExtras||!Number.isFinite(extra)||extra<0||(o.extraStrawberry&&extra<=0)){row.unknown++;continue;}
    const {total}=getOrderAmounts(o);
    if(Number.isFinite(total)&&total>0){row.estimated+=total;row.estimatedCount++;}else row.unknown++;
  }
  pickupDates.sort();createdDates.sort();
  return {rows:[...months.values()].sort((a,b)=>b.month.localeCompare(a.month)),pickupStart:pickupDates[0],pickupEnd:pickupDates.at(-1),createdStart:createdDates[0],createdEnd:createdDates.at(-1),undated};
}

export default function Admin(){
  const [password,setPassword]=useState("");
  const [data,setData]=useState(null);
  const [orders,setOrders]=useState([]);
  const [query,setQuery]=useState("");
  const [filter,setFilter]=useState("全部");
  const [paperFilter,setPaperFilter]=useState("尚未列印");
  const [pickupFilter,setPickupFilter]=useState("全部");
  const [pickupDate,setPickupDate]=useState(taipeiDate());
  const [pinned,setPinned]=useState([]);
  const [printing,setPrinting]=useState(false);
  const printSession=useRef(0);
  const [printConfirm,setPrintConfirm]=useState(null);
  const clearPins=()=>setPinned([]);
  const keepOrder=id=>setPinned(current=>current.includes(id)?current:[...current,id]);
  const [msg,setMsg]=useState("");
  const [popupNotice,setPopupNotice]=useState(null);
  const [popupMsg,setPopupMsg]=useState("");
  const [popupWorking,setPopupWorking]=useState(false);

  const [working,setWorking]=useState("");
  const [authenticated,setAuthenticated]=useState(false);
  const [closedDatesText,setClosedDatesText]=useState("");
  const [onsiteProducts,setOnsiteProducts]=useState([]);
  const [onsiteDate,setOnsiteDate]=useState(taipeiDate());
  const [onsiteQuantities,setOnsiteQuantities]=useState({});
  const [onsiteExtras,setOnsiteExtras]=useState([]);
  const [salesFilter,setSalesFilter]=useState("全部商品");
  const [editingProduct,setEditingProduct]=useState(null);
  const [revenueMonth,setRevenueMonth]=useState(taipeiMonth());
  const [revenueData,setRevenueData]=useState(null);
  const [salesWorking,setSalesWorking]=useState(false);

  async function login(event){
    event?.preventDefault();
    setMsg("登入中…");
    // 訂單、設定與本月營收平行載入，避免後台依序等待三次網路請求。
    const [ordersResponse,settingsResponse,salesResponse]=await Promise.all([
      fetch("/api/admin/orders",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password})}),
      fetch("/api/settings",{cache:"no-store"}),
      fetch("/api/admin/onsite-sales",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password,action:"load",month:revenueMonth})}),
    ]);
    const [ordersJson,settings,salesJson]=await Promise.all([ordersResponse.json(),settingsResponse.json(),salesResponse.json()]);
    if(!ordersResponse.ok){setMsg(ordersJson.error||"登入失敗");return;}
    setData(settings);
    setClosedDatesText((settings.closedDates||[]).join("\n"));
    setOrders(ordersJson.orders||[]);
    if(salesResponse.ok){
      setRevenueData(salesJson);
      setOnsiteProducts(salesJson.products||[]);
      setOnsiteQuantities(salesJson.daily?.[onsiteDate]||{});
      setOnsiteExtras(salesJson.extrasByDate?.[onsiteDate]||[]);
    }
    setAuthenticated(true);
    loadPopupNotice();
    setMsg(salesResponse.ok?"":salesJson.error||"營收資料讀取失敗");
  }
  async function loadPopupNotice(){
    setPopupWorking(true);setPopupMsg("讀取公告中…");
    try{
      const r=await fetch("/api/admin/settings",{cache:"no-store"});
      const j=await r.json();
      if(!r.ok||!j.popupAnnouncement)throw new Error(j.error||"公告讀取失敗");
      setPopupNotice(j.popupAnnouncement);setPopupMsg("");
    }catch(e){setPopupMsg(e.message||"公告讀取失敗，請重新讀取。");}
    finally{setPopupWorking(false);}
  }
  function updatePopupField(key,value){setPopupNotice(current=>({...current,[key]:value}));setPopupMsg("");}
  async function savePopupNotice(){
    if(!popupNotice||popupWorking)return;
    setPopupWorking(true);setPopupMsg("儲存公告中…");
    try{
      const r=await fetch("/api/admin/settings",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password,action:"save-popup-announcement",popupAnnouncement:popupNotice})});
      const j=await r.json();
      if(!r.ok||!j.ok)throw new Error(j.error||"公告儲存失敗");
      setPopupNotice(j.popupAnnouncement);
      setPopupMsg("公告已儲存並同步至官網。");
    }catch(e){setPopupMsg(e.message||"公告儲存失敗，請重試。");}
    finally{setPopupWorking(false);}
  }
  const updateList=(key,value)=>setData({...data,[key]:value.split(/\s*,\s*|\n+/).filter(Boolean)});
  const updateField=(key,value)=>setData({...data,[key]:value});
  const parseClosedDates=(value)=>[...new Set(value.split(/\n+/).map(v=>v.trim()).filter(Boolean))].sort();
  async function saveClosedDates(value=closedDatesText){
    const entries=parseClosedDates(value);
    const invalid=entries.filter(v=>!/^\d{4}-\d{2}-\d{2}$/.test(v));
    if(invalid.length){setMsg(`日期格式錯誤：${invalid.join("、")}。請使用 YYYY-MM-DD，一行一個日期。`);return;}
    const nextData={...data,closedDates:entries};
    setData(nextData);
    setClosedDatesText(entries.join("\n"));
    setMsg("儲存滿單日期中…");
    const r=await fetch("/api/admin/settings",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password,settings:nextData})});
    const j=await r.json();
    setMsg(r.ok?"滿單日期已儲存並同步到網站。":j.error||"滿單日期儲存失敗");
  }
  async function removeClosedDate(date){
    const nextDates=data.closedDates.filter(d=>d!==date);
    await saveClosedDates(nextDates.join("\n"));
  }
  async function save(){setMsg("儲存中…");const r=await fetch("/api/admin/settings",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password,settings:data})});const j=await r.json();setMsg(r.ok?"已儲存並同步到網站。":j.error||"儲存失敗");}
  async function loadOrders(){setMsg("讀取訂單中…");const r=await fetch("/api/admin/orders",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password})});const j=await r.json();if(r.ok){setOrders(j.orders||[]);clearPins();setMsg(`已讀取 ${j.orders?.length||0} 筆訂單。`)}else setMsg(j.error||"讀取失敗");}
  async function changeStatus(orderId,status){
    const currentOrder=orders.find(o=>o.orderId===orderId),deposit=orderDeposit(currentOrder);
    if(deposit&&status==="已付款"&&currentOrder.status!=="已付款"&&!window.confirm(`確認已收到尾款 ${money(currentOrder.totalAmount-deposit)}？`))return;
    if(deposit&&status==="已取消"&&!window.confirm("此訂單已收訂金。取消後會依原規則移出營收，請先核對退款或沒收訂金；系統不會自動退款。確定取消？"))return;
    if(deposit&&status==="待付款"&&!window.confirm("恢復後仍保留已收訂金，尾款將改為未收。確定？"))return;
    setWorking(orderId);setMsg("更新訂單中…");
    try {
      const r=await fetch("/api/admin/order-status",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password,orderId,status})});
      const j=await r.json();
      if(!r.ok) throw new Error(j.error||"更新失敗");
      keepOrder(orderId);
      setOrders(current=>current.map(o=>o.orderId===orderId?{...o,...j.order,printRecord:o.printRecord}:o));
      setMsg(j.notification?.sent?`已更新為「${status}」，並已透過 LINE 通知客人。`:`已更新為「${status}」。${j.notification?.reason?`（${j.notification.reason}）`:""}`);
      try {await loadSales(password,revenueMonth);} catch {setSalesWorking(false);}
    } catch(e){setMsg(`${e.message||"更新失敗"}；請先重新讀取訂單確認狀態，勿直接重複確認付款。`);} finally {setWorking("");}
  }
  function startPrint(order, reservedPopup=null){
    setPrinting(true);
    const session=++printSession.current;
    try {
      const opened=openOrderPrint(order,()=>{if(printSession.current===session)setPrintConfirm({orderId:order.orderId,status:order.status})},reservedPopup);
      if(!opened)setPrinting(false);
    } catch(e){setPrinting(false);setMsg(e.message||"開啟列印失敗");}
  }
  function onOnsiteCreated(order,print,popup){
    setOrders(current=>[order,...current.filter(o=>o.orderId!==order.orderId)]);
    keepOrder(order.orderId);
    setMsg(`現場訂單 ${order.orderId} 已建立；請勿重複登記現場銷售。`);
    if(print&&popup&&!popup.closed)startPrint(order,popup);
    else if(print)setMsg(`現場訂單 ${order.orderId} 已建立；瀏覽器未開啟列印視窗，請從訂單清單點選列印訂單。`);
    // Refresh only revenue. Do not reset quantities that staff may be editing.
    const month=revenueMonth;
    setSalesWorking(true);
    fetch("/api/admin/onsite-sales",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password,action:"load",month})}).then(async r=>{
      const j=await r.json();if(!r.ok)throw new Error(j.error);
      setRevenueData(old=>old?.month===month?j:old);
    }).catch(()=>setMsg(`現場訂單 ${order.orderId} 已建立；營收更新未確認，請按重新整理營收。`)).finally(()=>setSalesWorking(false));
  }
  async function savePrint(orderId,printed,expectedStatus){
    setWorking(orderId);
    try {
      const r=await fetch("/api/admin/order-print",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password,orderId,printed,expectedStatus})});
      const j=await r.json();if(!r.ok)throw new Error(j.error||"儲存列印狀態失敗");
      keepOrder(orderId);
      setOrders(current=>current.map(o=>o.orderId===orderId?{...o,printRecord:j.printRecord}:o));
      setMsg(printed?"已確認紙本成功列印。":"已恢復尚未列印。");
      setPrintConfirm(null);setPrinting(false);
    }catch(e){setMsg(e.message||"儲存列印狀態失敗");if(printConfirm)setPrintConfirm(current=>({...current,error:e.message||"儲存失敗"}));}finally{setWorking("");}
  }
  function resetPrint(order){
    if(working||printing||printState(order)!=="已列印")return;
    if(!window.confirm(`確定將訂單 ${order.orderId} 恢復為尚未列印？付款狀態不會變更。`))return;
    return savePrint(order.orderId,false,order.status);
  }
  function dismissPrint(){setPrintConfirm(null);setPrinting(false);setMsg("未新增列印確認，原有列印紀錄維持不變。");}
  async function deleteOrder(orderId){
    if(!window.confirm(`確定永久刪除訂單 ${orderId}？刪除後無法復原。`))return;
    const confirmation=window.prompt(`請輸入訂單編號 ${orderId}，再次確認永久刪除：`);
    if(confirmation!==orderId){if(confirmation!==null)setMsg("訂單編號不符，未刪除。");return;}
    setWorking(orderId);setMsg("刪除訂單中…");
    try{const r=await fetch("/api/admin/order-delete",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password,orderId,confirmation})});const j=await r.json();if(!r.ok)throw new Error(j.error||"刪除失敗");setOrders(current=>current.filter(o=>o.orderId!==orderId));setMsg(`已永久刪除 ${orderId}。`);await loadSales(password,revenueMonth);}catch(e){setMsg(e.message||"刪除失敗");}finally{setWorking("");}
  }
  async function loadSales(pwd=password,month=revenueMonth){
    setSalesWorking(true);
    const r=await fetch("/api/admin/onsite-sales",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password:pwd,action:"load",month})});
    const j=await r.json();
    if(r.ok){setRevenueData(j);setOnsiteProducts(j.products||[]);setOnsiteQuantities(j.daily?.[onsiteDate]||{});setOnsiteExtras(j.extrasByDate?.[onsiteDate]||[]);}else setMsg(j.error||"營收資料讀取失敗");
    setSalesWorking(false);
  }
  const sortGesture=useRef(null);
  const [sortingId,setSortingId]=useState(null);
  async function persistProducts(products){
    setSalesWorking(true);
    try{
      const r=await fetch("/api/admin/onsite-sales",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password,action:"saveProducts",products,month:revenueMonth})});
      const j=await r.json();if(!r.ok)throw new Error(j.error||"商品儲存失敗");
      setRevenueData(j);setOnsiteProducts(j.products||products);setMsg("商品設定已儲存。");return true;
    }catch(e){setMsg(e.message||"商品儲存失敗");return false;}finally{setSalesWorking(false);}
  }
  function startProductSort(e,id){
    if(salesWorking||sortGesture.current||e.button!==0)return;
    e.preventDefault();const el=e.currentTarget.closest(".unified-sales-list");
    sortGesture.current={id,pointer:e.pointerId,original:onsiteProducts,next:onsiteProducts};
    el.setPointerCapture(e.pointerId);setSortingId(id);
  }
  function moveProductSort(e){
    const g=sortGesture.current;if(!g||g.pointer!==e.pointerId)return;
    const target=[...document.querySelectorAll("[data-unified-sort]")].find(row=>{const r=row.getBoundingClientRect();return e.clientY>=r.top&&e.clientY<=r.bottom;});
    if(!target||target.dataset.unifiedSort===g.id)return;
    const a=[...g.next],from=a.findIndex(p=>p.id===g.id),to=a.findIndex(p=>p.id===target.dataset.unifiedSort);
    if(from<0||to<0)return;const [item]=a.splice(from,1);a.splice(to,0,item);g.next=a;setOnsiteProducts(a);
  }
  async function endProductSort(e,cancel=false){
    const g=sortGesture.current;if(!g||g.pointer!==e.pointerId)return;
    sortGesture.current=null;setSortingId(null);
    if(cancel){setOnsiteProducts(g.original);return;}
    if(g.next!==g.original && !await persistProducts(g.next))setOnsiteProducts(g.original);
  }
  async function saveProductEditor(e){
    e.preventDefault();if(!editingProduct?.name.trim())return;
    const next={...editingProduct,name:editingProduct.name.trim(),price:Number(editingProduct.price)};
    if(!Number.isFinite(next.price)||next.price<0)return;
    const list=onsiteProducts.some(p=>p.id===next.id)?onsiteProducts.map(p=>p.id===next.id?next:p):[...onsiteProducts,next];
    if(await persistProducts(list))setEditingProduct(null);
  }
  async function saveDailySales(){
    if(revenueData?.month!==revenueMonth||!onsiteDate.startsWith(`${revenueMonth}-`)){setMsg("請先重新載入月份資料。");return;}
    setSalesWorking(true);setMsg("儲存現場銷售中…");
    try{const r=await fetch("/api/admin/onsite-sales",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password,action:"saveDaily",date:onsiteDate,quantities:onsiteQuantities,extras:onsiteExtras,month:revenueMonth})});
      const j=await r.json();if(!r.ok)throw new Error(j.error||"現場銷售儲存失敗");
      setRevenueData(j);setOnsiteProducts(j.products||[]);setOnsiteQuantities(j.daily?.[onsiteDate]||{});setOnsiteExtras(j.extrasByDate?.[onsiteDate]||[]);setMsg(`${onsiteDate} 現場銷售已儲存。`);
    }catch(e){setMsg(e.message||"現場銷售儲存失敗");}finally{setSalesWorking(false);}
  }
  async function supplementAmount(orderId){
    const value=window.prompt(`請輸入 ${orderId} 實際收款總金額（含加購）`);
    if(value===null)return;
    if(!Number.isFinite(Number(value))||Number(value)<=0){setMsg("請輸入正確金額");return;}
    setSalesWorking(true);
    try{const r=await fetch("/api/admin/onsite-sales",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password,action:"saveRevenueAmount",orderId,amount:Number(value),month:revenueMonth})});const j=await r.json();if(!r.ok)throw new Error(j.error);setRevenueData(j);setMsg("已補登營收金額");}catch(e){setMsg(e.message||"補登失敗");}finally{setSalesWorking(false);}
  }
  function changeOnsiteDate(date){if(!date||!date.startsWith(`${revenueMonth}-`))return;setOnsiteDate(date);setOnsiteQuantities(revenueData?.daily?.[date]||{});setOnsiteExtras(revenueData?.extrasByDate?.[date]||[]);}
  async function changeRevenueMonth(month){
    if(!/^\d{4}-\d{2}$/.test(month))return;
    setRevenueMonth(month);
    const nextDate=onsiteDate.startsWith(`${month}-`)?onsiteDate:`${month}-01`;
    setOnsiteDate(nextDate);
    setSalesWorking(true);
    const r=await fetch("/api/admin/onsite-sales",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password,action:"load",month})});
    const j=await r.json();
    if(r.ok){setRevenueData(j);setOnsiteProducts(j.products||[]);setOnsiteQuantities(j.daily?.[nextDate]||{});setOnsiteExtras(j.extrasByDate?.[nextDate]||[]);}else setMsg(j.error||"營收資料讀取失敗");
    setSalesWorking(false);
  }
  const dailyPrice=p=>revenueData?.daily?.[onsiteDate]?.[p.id] ? (revenueData?.pricesByDate?.[onsiteDate]?.[p.id]??p.price) : p.price;
  const dailyCategory=p=>revenueData?.categoriesByDate?.[onsiteDate]?.[p.id]||p.category;
  const extraCategory=x=>x.category||onsiteProducts.find(p=>p.legacyExtraName===x.name)?.category||"其他";
  const matchingExtra=p=>{const matches=onsiteExtras.filter(x=>x.name===p.legacyExtraName);return matches.length===1&&matches[0].price===dailyPrice(p)&&extraCategory(matches[0])===dailyCategory(p)&&!onsiteQuantities[p.id]?matches[0]:null;};
  const activeProducts=onsiteProducts.filter(p=>p.active!==false);
  const visibleSalesProducts=activeProducts.filter(p=>salesFilter==="全部商品"||salesFilter===p.category);
  const matchedExtras=new Set(activeProducts.map(p=>matchingExtra(p)?.id).filter(Boolean));
  const historicalExtras=onsiteExtras.filter(x=>!matchedExtras.has(x.id));
  const dailyTotals=Object.fromEntries(salesCategories.map(c=>[c,{quantity:0,revenue:0}]));
  for(const p of onsiteProducts){const q=Number(onsiteQuantities[p.id]||0),c=dailyCategory(p);if(dailyTotals[c]){dailyTotals[c].quantity+=q;dailyTotals[c].revenue+=q*dailyPrice(p);}}
  for(const x of onsiteExtras){const c=extraCategory(x);if(dailyTotals[c]){dailyTotals[c].quantity+=x.quantity;dailyTotals[c].revenue+=x.quantity*x.price;}}
  const onsiteTodayTotal=Object.values(dailyTotals).reduce((sum,c)=>sum+c.revenue,0);
  function updateSalesQuantity(p,value){const q=Math.max(0,Math.floor(Number(value)||0));const extra=matchingExtra(p);if(extra){setOnsiteExtras(old=>old.map(x=>x.id===extra.id?{...x,quantity:q}:x).filter(x=>x.quantity>0));}else setOnsiteQuantities(old=>({...old,[p.id]:q}));}
  const dailyRevenueRows=useMemo(()=>{
    const websiteDays=revenueData?.websiteSummary?.days||[];
    const onsiteDays=revenueData?.onsiteSummary?.days||[];
    const map=new Map();
    for(const day of websiteDays) map.set(day.date,{date:day.date,websiteRevenue:Number(day.revenue||0),websiteCount:Number(day.count||0),websiteOrders:day.orders||[],onsiteRevenue:0,onsiteDay:null});
    for(const day of onsiteDays){const current=map.get(day.date)||{date:day.date,websiteRevenue:0,websiteCount:0,websiteOrders:[],onsiteRevenue:0,onsiteDay:null};current.onsiteRevenue=Number(day.revenue||0);current.onsiteDay=day;map.set(day.date,current);}
    return [...map.values()].map(row=>({...row,totalRevenue:row.websiteRevenue+row.onsiteRevenue})).sort((a,b)=>b.date.localeCompare(a.date));
  },[revenueData]);
  const today=taipeiDate();
  const activeOrders=orders.filter(o=>o.status!=="已取消");
  // 官網一筆訂單對應一顆蛋糕；各取貨日期的有效訂單顆數，不受其他篩選影響。
  const pickupCounts=Object.fromEntries(["全部","今日","明日","未來7天","自選日期"].map(mode=>[mode,orders.filter(o=>["待付款","已付款"].includes(o.status)&&pickupMatches(o,mode,pickupDate,today)).length]));
  const todayPickupCount=pickupCounts["今日"];
  const monthlyPickup=useMemo(()=>monthlyPickupStats(orders),[orders]);
  const printCounts={pending:activeOrders.filter(o=>matchesPrint(o,"尚未列印")).length,printed:activeOrders.filter(o=>printState(o)==="已列印").length};
  const matchesOrder=o=>(filter==="全部"?(paperFilter==="全部"||o.status!=="已取消"):filter==="待付款"?o.status==="待付款":paymentDisplayStatus(o)===filter)&&matchesPrint(o,paperFilter)&&pickupMatches(o,pickupFilter,pickupDate,today)&&[o.orderId,o.name,o.phone,o.date,o.product,o.lineName].join(" ").toLowerCase().includes(query.toLowerCase());
  const filtered=orders.filter(o=>pinned.includes(o.orderId)||matchesOrder(o)).sort((a,b)=>comparePickup(a,b,today));
  const stats=useMemo(()=>{
    const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    return {
      today:orders.filter(o=>String(o.createdAt||"").slice(0,10)===today).length,
      pending:orders.filter(o=>o.status==="待付款").length,
      paid:orders.filter(o=>o.status==="已付款").length,
      cancelled:orders.filter(o=>o.status==="已取消").length,
    };
  },[orders]);
  if(!authenticated)return <main style={{maxWidth:460,margin:"80px auto",padding:"28px 20px",fontFamily:"Arial,sans-serif",color:"#4b382d"}}>
    <h1>初甜趣網站後台</h1>
    <form onSubmit={login} style={{display:"grid",gap:14,marginTop:24}}>
      <label style={{display:"grid",gap:8}}>後台密碼<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" style={{padding:12,border:"1px solid #d9c5b4",borderRadius:10}}/></label>
      <button type="submit" style={{padding:"12px 18px",border:0,borderRadius:10,background:"#6d4939",color:"white",cursor:"pointer"}}>登入</button>
    </form>
    {msg&&<p style={{fontWeight:700,marginTop:16}}>{msg}</p>}
  </main>;
  if(!data)return <main style={{padding:40}}>載入中…</main>;

  return <main className="admin">
    <h1>初甜趣網站後台</h1>
    <section><h2>訂單管理</h2>
      <OnsiteOrderForm password={password} products={onsiteProducts} settings={data} disabled={!!working||printing||salesWorking} onCreated={onOnsiteCreated}/>
      <div className="order-stats"><div><b>{stats.today}</b><span>今日訂單</span></div><div><b>{stats.pending}</b><span>🟡 待付款</span></div><div><b>{stats.paid}</b><span>🟢 已付款</span></div><div><b>{stats.cancelled}</b><span>🔴 已取消</span></div></div>
      <details className="pickup-monthly"><summary>每月蛋糕顆數與營收統計</summary>
        <p className="pickup-monthly-range">有效訂單建立日期：{monthlyPickup.createdStart?`${monthlyPickup.createdStart} ～ ${monthlyPickup.createdEnd}`:"無可用日期"}<br/>取貨日期範圍：{monthlyPickup.pickupStart?`${monthlyPickup.pickupStart} ～ ${monthlyPickup.pickupEnd}`:"無可用日期"}（含未來預訂）</p>
        {monthlyPickup.rows.length===0?<p>目前沒有可統計的取貨訂單。</p>:<div className="pickup-monthly-scroll"><table><thead><tr><th>取貨月份</th><th>總顆數</th><th>已付款</th><th>待付款</th><th>已付款訂單金額</th></tr></thead><tbody>{monthlyPickup.rows.map(row=><tr key={row.month}><td>{row.month}</td><td><b>{row.count} 顆</b></td><td>{row.paid}</td><td>{row.pending}</td><td><b>{row.paid===row.unknown&&row.paid>0?"待核對":`${row.estimatedCount?"約 ":""}${money(row.recorded+row.estimated)}`}</b>{(row.estimatedCount>0||row.unknown>0)&&<small>{row.estimatedCount>0?`${row.estimatedCount} 筆依現行售價估算`:""}{row.estimatedCount>0&&row.unknown>0?"；":""}{row.unknown>0?`${row.unknown} 筆金額未辨識，不計入`:""}</small>}</td></tr>)}</tbody></table></div>}
        {monthlyPickup.undated>0&&<p className="privacy">有 {monthlyPickup.undated} 筆有效訂單缺少有效取貨日期，未列入月份統計。</p>}
        <p className="privacy">依取貨月份統計官網及現場開單的有效訂單，一筆為一顆；不含已取消或未登錄訂單，不受篩選影響。金額只計已付款訂單，非該月實際入帳金額；舊訂單估算可能與原售價不同。原有現場銷售與每月營收區仍依原方式計算。</p>
      </details>
      <div className="print-manage"><h3>紙本列印管理</h3><div className="print-stats">
        <button type="button" className="print-pending" disabled={!!working||printing} onClick={()=>{clearPins();setFilter("全部");setPickupFilter("全部");setQuery("");setPaperFilter("尚未列印")}}><b>{printCounts.pending}</b><span>尚未列印</span></button>
        <button type="button" className="print-done" disabled={!!working||printing} onClick={()=>{clearPins();setFilter("全部");setPickupFilter("全部");setQuery("");setPaperFilter("已列印")}}><b>{printCounts.printed}</b><span>已列印</span></button>
      </div><p className="privacy">統計不含已取消訂單。</p></div>
      <div className="toolbar"><button disabled={!!working||printing} onClick={loadOrders}>讀取訂單</button><input value={query} disabled={!!working||printing} onChange={e=>{clearPins();setQuery(e.target.value)}} placeholder="搜尋姓名、電話、LINE、日期或訂單編號"/></div>
      <div className="filters">{statusOptions.map(s=><button key={s} disabled={!!working||printing} className={filter===s?"on":""} onClick={()=>{clearPins();setFilter(s);if(s==="已取消")setPaperFilter("全部")}}>{s==="全部"?"全部訂單":`${statusIcon[s]} ${s}`}</button>)}</div>
      <div className="filters">{["尚未列印","已列印","全部"].map(s=><button key={s} disabled={!!working||printing} className={paperFilter===s?"on":""} onClick={()=>{clearPins();setPaperFilter(s)}}>{s==="全部"?"全部列印狀態":s==="尚未列印"?"● 尚未列印":s==="已列印"?"✓ 已列印":s}</button>)}</div>
      <div className="pickup-filter"><b>取貨日期</b><div className="filters">{["全部","今日","明日","未來7天","自選日期"].map(s=><button key={s} disabled={!!working||printing} className={pickupFilter===s?"on":""} onClick={()=>{clearPins();setPickupFilter(s)}}>{`${s==="今日"?"今日取貨":s==="明日"?"明日取貨":s}（${s==="自選日期"&&!pickupDate?"—":`${pickupCounts[s]} 顆`}）`}</button>)}{pickupFilter==="自選日期"&&<input aria-label="自選取貨日期" type="date" value={pickupDate} disabled={!!working||printing} onChange={e=>{clearPins();setPickupDate(e.target.value)}}/>}</div><small>今日及未來取貨優先，依時間由近到遠；過往訂單置後。</small>{pickupFilter==="今日"&&<div className="today-pickup-total" role="status"><span>今日應交貨總數</span><strong>{todayPickupCount} 顆</strong><small>含待付款及已付款訂單，不含已取消；不受付款、列印及搜尋篩選影響。</small></div>}</div>
      {pinned.some(id=>orders.some(o=>o.orderId===id&&!matchesOrder(o)))&&<p className="privacy">已暫時保留剛處理的訂單，切換篩選或重新讀取後回到正常清單。</p>}
      {filtered.length===0?<p>尚未讀取訂單，或目前沒有符合條件的訂單。</p>:<div className="orders">{filtered.map(o=><article key={o.orderId} style={printState(o)==="已列印"?{borderLeft:"4px solid #5e9469"}:{borderLeft:"4px solid #bf5547"}}>
        <div className="order-head"><div><b>{o.orderId}</b>{o.source==="onsite"&&<span style={{color:"#806c5f",fontWeight:700}}>現場開單</span>}<span className={`badge ${o.status}`}>{statusIcon[paymentDisplayStatus(o)]} {paymentDisplayStatus(o)}</span>{printState(o)==="已列印"?<button type="button" className="print-state-link" title="點選可恢復尚未列印" aria-label="已列印，點選可恢復尚未列印" disabled={!!working||printing} onClick={()=>resetPrint(o)}>✓ 已列印</button>:<span style={{fontWeight:700,color:"#aa4939"}}>● 尚未列印</span>}</div><span>{o.date} {o.pickupTime}</span></div>
        <p className="order-summary"><strong>{o.name}</strong>｜{o.product}｜{o.size}</p>
        {orderDeposit(o)>0&&<div style={{display:"flex",flexWrap:"wrap",gap:"8px 18px",padding:"8px 0",fontWeight:700}}><span>總額：{money(o.totalAmount)}</span><span>已收訂金：{money(orderDeposit(o))}</span><span style={{color:"#a64134"}}>{o.status==="已取消"?"已取消，請核對退款":`未收尾款：${money(o.status==="已付款"?0:o.totalAmount-orderDeposit(o))}`}</span></div>}
        <details className="order-detail"><summary>查看完整訂單內容</summary>
          <div className="detail-grid"><span><b>姓名</b>{o.name||"—"}</span><span><b>電話</b>{o.phone||"—"}</span><span><b>LINE 名稱</b>{o.lineName||"—"}</span><span><b>取貨日期</b>{o.date||"—"}</span><span><b>取貨時間</b>{o.pickupTime||"—"}</span><span><b>用途</b>{o.occasion||"—"}</span><span><b>商品</b>{o.product||"—"}</span><span><b>尺寸</b>{o.size||"—"}</span><span><b>蛋糕體</b>{o.cakeBody||"—"}</span><span><b>草莓內餡加購</b>{o.extraStrawberry?`新鮮草莓 +$${o.extraStrawberryPrice||0}`:"無"}</span><span><b>付款方式</b>{o.paymentLabel||"銀行轉帳匯款"}</span></div>
          {o.source==="onsite"&&<p><b>內餡：</b>{o.filling||"依商品原配方"}</p>}{(o.source==="onsite"||o.plateForkQuantity>0)&&<><p><b>加購：</b>{o.otherAddons||"無"}</p><p><b>訂單總額：</b>{money(o.totalAmount)}</p></>}<p><b>備註：</b>{o.note||"無"}</p><p><b>LINE 綁定：</b>{o.lineUserId?"已綁定，可自動通知客人":o.source==="onsite"?"現場開單，無須綁定":"尚未綁定；客人需先在官方 LINE 傳送訂單編號"}</p>
        </details>
        <div className="times"><span>建立時間：{formatTaipei(o.createdAt)}</span><span>付款確認時間：{formatTaipei(o.paymentConfirmedAt)}</span>{orderDeposit(o)>0&&<span>訂金收款：{formatTaipei(o.depositReceivedAt)}</span>}{o.printRecord?.printedAt&&<span>紙本確認時間：{formatTaipei(o.printRecord.printedAt)}</span>}</div>
        <div className="actions"><button className="print-action" type="button" disabled={!!working||printing} onClick={()=>startPrint(o)}>🖨 {printState(o)==="已列印"?"重新列印":"列印訂單"}</button><button className="paid" disabled={!!working||printing||o.status==="已付款"||o.status==="已取消"} onClick={()=>changeStatus(o.orderId,"已付款")}>{orderDeposit(o)>0?"確認收到尾款":"確認收到款項"}</button><button className="cancel" disabled={!!working||printing||o.status==="已取消"} onClick={()=>changeStatus(o.orderId,"已取消")}>取消訂單</button>{o.status!=="待付款"&&<button disabled={!!working||printing} onClick={()=>changeStatus(o.orderId,"待付款")}>{orderDeposit(o)>0?"恢復已付訂金":"恢復待付款"}</button>}{o.status==="已取消"&&<button className="cancel" disabled={!!working||printing} onClick={()=>deleteOrder(o.orderId)}>永久刪除此訂單</button>}</div>
      </article>)}</div>}
      {printing&&!printConfirm&&<p className="privacy">請完成或關閉列印視窗，返回後台確認紙本。 <button onClick={()=>{printSession.current++;setPrinting(false);setMsg("尚未確認列印，請勿重複操作同一張紙本。")}}>解除等待</button></p>}
      {printConfirm&&<div className="print-overlay" role="presentation"><div className="print-modal" role="dialog" aria-modal="true" aria-label="確認紙本列印"><h3>訂單是否已成功印出？</h3><p>{printConfirm.orderId}</p><p>請確認紙本完整印出；付款狀態若有變更，可直接手寫標記。</p>{printConfirm.error&&<p role="alert" style={{color:"#aa4939"}}>{printConfirm.error}</p>}<button type="button" className="print-action" disabled={!!working} onClick={()=>savePrint(printConfirm.orderId,true,printConfirm.status)}>✓ 已成功列印</button><button type="button" disabled={!!working} onClick={dismissPrint}>尚未印出／取消列印</button></div></div>}
    </section>
    <section><h2>首頁與客服</h2><label>首頁公告<input value={data.announcement||""} onChange={e=>updateField("announcement",e.target.value)} placeholder="例如：父親節檔期已滿單"/></label><label>LINE 官方帳號連結<input value={data.lineUrl||""} onChange={e=>updateField("lineUrl",e.target.value)} placeholder="https://lin.ee/xxxxxxx"/></label><label>客服回覆時間<input value={data.serviceHours||""} onChange={e=>updateField("serviceHours",e.target.value)}/></label><label>Google 地圖連結<input value={data.mapUrl||""} onChange={e=>updateField("mapUrl",e.target.value)}/></label><label>Google 評論連結<input value={data.reviewUrl||""} onChange={e=>updateField("reviewUrl",e.target.value)}/></label></section>
    <section><h2>重要公告（彈出視窗）</h2>
      {popupNotice?<div style={{display:"grid",gap:12}}>
        <label style={{display:"flex",alignItems:"center",gap:10,margin:0,fontWeight:700}}><input type="checkbox" checked={popupNotice.enabled} disabled={popupWorking} onChange={e=>updatePopupField("enabled",e.target.checked)} style={{width:18,height:18,flexShrink:0}}/>啟用彈出公告</label>
        <label>公告標題<input value={popupNotice.title} maxLength={80} disabled={popupWorking} onChange={e=>updatePopupField("title",e.target.value)} placeholder="例如：初甜趣・公休公告"/></label>
        <label>重點文字（選填）<input value={popupNotice.headline} maxLength={80} disabled={popupWorking} onChange={e=>updatePopupField("headline",e.target.value)} placeholder="例如：1/21－1/26"/></label>
        <label>公告內容<textarea rows="5" value={popupNotice.body} maxLength={1200} disabled={popupWorking} onChange={e=>updatePopupField("body",e.target.value)}/></label>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,160px),1fr))",gap:12}}>
          <label>開始顯示日期<input type="date" value={popupNotice.startDate} disabled={popupWorking} onChange={e=>updatePopupField("startDate",e.target.value)}/></label>
          <label>最後顯示日期<input type="date" value={popupNotice.endDate} min={popupNotice.startDate||undefined} disabled={popupWorking} onChange={e=>updatePopupField("endDate",e.target.value)}/></label>
        </div>
        <p className="privacy" style={{margin:0}}>依台灣時間，起訖日期皆含當日。同一個瀏覽分頁只顯示一次；公告到期後停止顯示。公休取貨日期請另於下方行事曆設定，不會自動更動。</p>
        <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
          <button type="button" disabled={popupWorking} onClick={savePopupNotice} style={{background:"#765441",color:"white",border:0,borderRadius:8,padding:"12px 18px",cursor:popupWorking?"wait":"pointer"}}>儲存公告設定</button>
          <button type="button" disabled={popupWorking} onClick={loadPopupNotice}>重新讀取公告</button>
        </div>
      </div>:<button type="button" disabled={popupWorking} onClick={loadPopupNotice}>讀取公告設定</button>}
      {popupMsg&&<p role="status" style={{fontSize:14,color:"#765441",fontWeight:700,marginTop:10}}>{popupMsg}</p>}
    </section>
    <section><h2>匯款資訊</h2><div className="grid3"><input value={data.bankName||""} onChange={e=>updateField("bankName",e.target.value)} placeholder="銀行名稱"/><input value={data.bankCode||""} onChange={e=>updateField("bankCode",e.target.value)} placeholder="銀行代碼"/><input value={data.bankAccount||""} onChange={e=>updateField("bankAccount",e.target.value)} placeholder="匯款帳號"/></div><label>匯款提醒<textarea rows="3" value={data.bankNote||""} onChange={e=>updateField("bankNote",e.target.value)}/></label><p className="privacy">網站不顯示戶名；訂單不設定匯款期限，也不會自動取消。</p></section>
    <section><h2>行事曆</h2>
      <label>滿單日期（可一次輸入多天）
        <textarea rows="7" value={closedDatesText} onChange={e=>setClosedDatesText(e.target.value)} placeholder={"2026-08-19\n2026-08-20\n2026-08-21"}/>
      </label>
      <p className="calendar-help">請使用 <b>YYYY-MM-DD</b> 格式，<b>一行一個日期</b>；不用逗號、頓號或分號。</p>
      <button type="button" className="calendar-save" onClick={()=>saveClosedDates()}>儲存滿單日期</button>
      <div className="closed-date-list">
        <b>目前滿單日期</b>
        {data.closedDates.length===0?<p>目前沒有設定滿單日期。</p>:data.closedDates.map(date=><div className="closed-date-item" key={date}><span>{date}</span><button type="button" onClick={()=>removeClosedDate(date)}>刪除</button></div>)}
      </div>
      <label>剩少量日期<textarea rows="5" value={data.limitedDates.join("\n")} onChange={e=>updateList("limitedDates",e.target.value)}/></label>
    </section>
    <section><h2>商品</h2>{data.products.map((p,i)=><div className="product-row" key={p.id}><input value={p.name} onChange={e=>{const a=[...data.products];a[i]={...p,name:e.target.value};setData({...data,products:a})}}/><input value={p.desc} onChange={e=>{const a=[...data.products];a[i]={...p,desc:e.target.value};setData({...data,products:a})}}/><input value={p.price} onChange={e=>{const a=[...data.products];a[i]={...p,price:e.target.value};setData({...data,products:a})}}/><button type="button" className="danger" onClick={()=>setData({...data,products:data.products.filter((_,idx)=>idx!==i)})}>刪除</button></div>)}<button type="button" onClick={()=>setData({...data,products:[...data.products,{id:`product-${Date.now()}`,name:"新商品",desc:"商品介紹",price:"價格依尺寸與裝飾確認"}]})}>＋ 新增商品</button></section>
    <button className="primary" onClick={save}>儲存網站設定</button>

    <section><h2>現場銷售與每月營收</h2>
      <p className="privacy">此區僅供後台登記未建立訂單的現場成交商品，官網訂單及現場開單請勿重複登記。</p>
      <div className="revenue-month-row"><label>查看月份<input type="month" value={revenueMonth} onChange={e=>changeRevenueMonth(e.target.value)}/></label><button type="button" onClick={()=>loadSales(password,revenueMonth)} disabled={salesWorking}>重新整理營收</button></div>
      <div className="revenue-cards"><div><span>訂單實收款（官網＋現場開單）</span><b>{money(revenueData?.websiteSummary?.revenue)}</b><small>{revenueData?.websiteSummary?.count||0} 筆訂單</small></div><div><span>現場銷售</span><b>{money(revenueData?.onsiteSummary?.revenue)}</b><small>{revenueData?.onsiteSummary?.quantity||0} 件</small></div><div className="grand"><span>本月總營業額</span><b>{money(revenueData?.totalRevenue)}</b><small>訂單實收款＋現場銷售</small></div></div>
      <h3>{revenueMonth} 現場分類營收</h3><div className="sales-category-totals">{salesCategories.map(c=><div key={c}><span>{c}</span><b>{money(revenueData?.onsiteSummary?.categories?.[c]?.revenue)}</b><small>{revenueData?.onsiteSummary?.categories?.[c]?.quantity||0} 件</small></div>)}</div>
      {revenueData?.websiteSummary?.unpriced?.length>0&&<p className="revenue-warning">有 {revenueData.websiteSummary.unpriced.length} 筆已付款訂單無法自動辨識價格，未計入訂單營收：{revenueData.websiteSummary.unpriced.map(id=><button key={id} type="button" disabled={salesWorking} onClick={()=>supplementAmount(id)}>{id} 補登金額</button>)}</p>}
      {dailyRevenueRows.length>0&&<details className="monthly-breakdown daily-revenue-overview" open><summary>{revenueMonth} 每日總營收（官網＋現場）</summary>
        <div className="daily-revenue-table"><div className="daily-revenue-header"><span>日期</span><span>訂單實收款（官網＋現場開單）</span><span>現場銷售</span><span>當日總營收</span></div>
        {dailyRevenueRows.map(day=><details className="daily-revenue-row" key={`revenue-${day.date}`}><summary><span>{day.date.slice(5).replace("-","/")}</span><span>{money(day.websiteRevenue)}<small>{day.websiteCount?`${day.websiteCount} 筆`:""}</small></span><span>{money(day.onsiteRevenue)}</span><b>{money(day.totalRevenue)}</b></summary>
          <div className="daily-revenue-detail">
            {day.websiteOrders.length>0&&<div><strong>訂單收款明細（含訂金及尾款）</strong>{day.websiteOrders.map(order=><p key={`${order.orderId}-${order.paymentPart||"full"}`}><span><b>{order.orderId}</b>｜{order.source==="onsite"?"現場開單":"官網"}｜{order.name||"—"}｜{order.product||"—"}｜{order.size||"—"}<small>{order.paymentPart||"付款"}確認：{formatTaipei(order.paidAt)}；取貨：{order.pickupDate||"—"} {order.pickupTime||""}</small></span><b>{order.amount>0?money(order.amount):"價格未辨識"}</b></p>)}</div>}
            {day.onsiteDay&&<div><strong>現場銷售</strong>{day.onsiteDay.fixedLines.map(line=><p key={`overview-fixed-${day.date}-${line.id}`}><span>{line.name}｜{line.category}｜{line.quantity} 個 × {money(line.unitPrice)}</span><b>{money(line.subtotal)}</b></p>)}{day.onsiteDay.extraLines.map(line=><p key={`overview-extra-${day.date}-${line.id}`}><span>{line.name}｜{line.category}｜{line.quantity} 個 × {money(line.unitPrice)}</span><b>{money(line.subtotal)}</b></p>)}</div>}
          </div>
        </details>)}</div>
      </details>}
      <div className="daily-sales">
        <div className="unified-heading"><h3>現場商品銷售</h3><button type="button" disabled={salesWorking} onClick={()=>setEditingProduct({id:`onsite-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,name:"",price:0,category:"小蛋糕",active:true})}>＋ 新增商品</button></div>
        <div className="daily-sales-head"><label>銷售日期<input type="date" min={`${revenueMonth}-01`} max={`${revenueMonth}-${new Date(Number(revenueMonth.slice(0,4)),Number(revenueMonth.slice(5,7)),0).getDate()}`} value={onsiteDate} disabled={salesWorking} onChange={e=>changeOnsiteDate(e.target.value)}/></label><div><span>當日現場營業額</span><b>{money(onsiteTodayTotal)}</b></div></div>
        <div className="sales-category-totals">{salesCategories.map(c=><div key={c}><span>{c}</span><b>{money(dailyTotals[c].revenue)}</b><small>{dailyTotals[c].quantity} 件</small></div>)}</div>
        <div className="filters">{["全部商品",...salesCategories].map(c=><button key={c} type="button" className={salesFilter===c?"on":""} onClick={()=>setSalesFilter(c)}>{c}</button>)}</div>
        <div className="unified-scroll"><div className="unified-sales-list" onPointerMove={moveProductSort} onPointerUp={e=>endProductSort(e)} onPointerCancel={e=>endProductSort(e,true)} onLostPointerCapture={e=>endProductSort(e,true)}>
          <div className="unified-sales-row unified-label"><span/><span>商品名稱</span><span>分類</span><span>單價</span><span>數量</span><span>小計</span><span/></div>
          {visibleSalesProducts.map(p=>{const extra=matchingExtra(p),q=extra?.quantity??onsiteQuantities[p.id]??0,price=dailyPrice(p);return <div className={`unified-sales-row ${sortingId===p.id?"sorting":""}`} key={p.id} data-unified-sort={p.id}>
            <button type="button" className="sales-drag" title="拖曳排序（可跨分類）" aria-label={`${p.name} 拖曳排序`} onPointerDown={e=>startProductSort(e,p.id)} onContextMenu={e=>e.preventDefault()} disabled={salesWorking}>⠿</button><b>{p.name}</b><span>{dailyCategory(p)}</span><span>{money(price)}</span><input type="number" min="0" step="1" inputMode="numeric" aria-label={`${p.name} 數量`} value={q||""} placeholder="0" disabled={salesWorking} onChange={e=>updateSalesQuantity(p,e.target.value)}/><b>{money(q*price)}</b><button className="sales-gear" type="button" title="商品設定" aria-label={`${p.name} 商品設定`} disabled={salesWorking} onClick={()=>setEditingProduct({...p})}>⚙</button>
          </div>;})}
          {!visibleSalesProducts.length&&<p className="privacy">此分類目前沒有啟用的商品。</p>}
        </div></div>
        {editingProduct&&<form className="sales-editor" onSubmit={saveProductEditor}><h4>商品設定</h4><label>商品名稱<input required value={editingProduct.name} onChange={e=>setEditingProduct({...editingProduct,name:e.target.value})}/></label><label>分類<select value={editingProduct.category} onChange={e=>setEditingProduct({...editingProduct,category:e.target.value})}>{salesCategories.map(c=><option key={c}>{c}</option>)}</select></label><label>單價<input required type="number" min="0" step="1" value={editingProduct.price} onChange={e=>setEditingProduct({...editingProduct,price:e.target.value})}/></label><label>商品狀態<select value={editingProduct.active===false?"off":"on"} onChange={e=>setEditingProduct({...editingProduct,active:e.target.value==="on"})}><option value="on">啟用</option><option value="off">停用</option></select></label><p className="privacy">0 元商品仍會顯示。停用不會刪除歷史紀錄。</p><div className="onsite-config-actions"><button type="button" onClick={()=>setEditingProduct(null)} disabled={salesWorking}>取消</button><button className="primary" disabled={salesWorking}>儲存設定</button></div></form>}
        <details className="onsite-config"><summary>停用商品管理（{onsiteProducts.filter(p=>p.active===false).length}）</summary>{onsiteProducts.filter(p=>p.active===false).map(p=><div className="unified-heading" key={p.id}><span>{p.name}｜{p.category}｜{money(p.price)}</span><button type="button" disabled={salesWorking} onClick={()=>setEditingProduct({...p,active:true})}>重新啟用／設定</button></div>)}</details>
        {(historicalExtras.length>0||onsiteProducts.some(p=>p.active===false&&onsiteQuantities[p.id]))&&<details className="onsite-config" open><summary>本日既有銷售紀錄（舊單價／停用品項）</summary><p className="privacy">以下保留原始交易金額，不因商品設定變更而重新計價。</p><div className="unified-scroll"><div className="unified-sales-list">
          {historicalExtras.map(x=><div className="unified-sales-row" key={x.id}><span/><b>{x.name}</b><span>{extraCategory(x)}</span><span>{money(x.price)}</span><input type="number" min="0" step="1" value={x.quantity||""} aria-label={`${x.name} 舊紀錄數量`} disabled={salesWorking} onChange={e=>{const q=Math.max(0,Math.floor(Number(e.target.value)||0));setOnsiteExtras(old=>old.map(y=>y.id===x.id?{...y,quantity:q}:y));}}/><b>{money(x.price*x.quantity)}</b><span/></div>)}
          {onsiteProducts.filter(p=>p.active===false&&onsiteQuantities[p.id]).map(p=><div className="unified-sales-row" key={p.id}><span/><b>{p.name}</b><span>{dailyCategory(p)}</span><span>{money(dailyPrice(p))}</span><input type="number" min="0" step="1" value={onsiteQuantities[p.id]} aria-label={`${p.name} 停用紀錄數量`} disabled={salesWorking} onChange={e=>setOnsiteQuantities(old=>({...old,[p.id]:Math.max(0,Math.floor(Number(e.target.value)||0))}))}/><b>{money(dailyPrice(p)*onsiteQuantities[p.id])}</b><span/></div>)}
        </div></div></details>}
        <button type="button" className="primary" onClick={saveDailySales} disabled={salesWorking||revenueData?.month!==revenueMonth}>儲存這一天的銷售</button>
      </div>
      {revenueData?.onsiteSummary?.byProduct?.length>0&&<details className="monthly-breakdown"><summary>{revenueMonth} 現場商品月累計</summary>{revenueData.onsiteSummary.byProduct.map(p=><p key={p.id}><span>{p.name}｜{p.quantity} 個</span><b>{money(p.revenue)}</b></p>)}</details>}
      {revenueData?.onsiteSummary?.days?.length>0&&<details className="monthly-breakdown daily-history" open><summary>{revenueMonth} 每日銷售明細</summary>{revenueData.onsiteSummary.days.map(day=><details className="day-detail" key={day.date}><summary><span>{day.date}</span><b>{money(day.revenue)}</b></summary><div className="day-lines"><div className="sales-category-totals">{salesCategories.map(c=><div key={c}><span>{c}</span><b>{money(day.categories?.[c]?.revenue)}</b></div>)}</div>{day.fixedLines.map(line=><p key={`fixed-${day.date}-${line.id}`}><span>{line.name}｜{line.category}｜{line.quantity} 個 × {money(line.unitPrice)}</span><b>{money(line.subtotal)}</b></p>)}{day.extraLines.map(line=><p key={`extra-${day.date}-${line.id}`}><span>{line.name}｜{line.category}｜{line.quantity} 個 × {money(line.unitPrice)}</span><b>{money(line.subtotal)}</b></p>)}</div></details>)}</details>}
    </section>

    <p className="status">{msg}</p>
    <style jsx>{`
      .pickup-monthly{border:1px solid #eadbce;border-radius:12px;padding:14px;margin:14px 0 18px;background:#fffdf9}.pickup-monthly summary{cursor:pointer;font-weight:700}.pickup-monthly-range{font-size:13px;color:#806c5f;line-height:1.7}.pickup-monthly-scroll{overflow-x:auto}.pickup-monthly table{border-collapse:collapse;width:100%;font-size:14px;font-variant-numeric:tabular-nums}.pickup-monthly th,.pickup-monthly td{padding:10px 8px;border-bottom:1px solid #eadbce;text-align:right;white-space:nowrap;vertical-align:top}.pickup-monthly th{background:#f2e9e0;font-size:13px}.pickup-monthly th:first-child,.pickup-monthly td:first-child{text-align:left}.pickup-monthly td small{display:block;white-space:normal;font-size:11px;color:#806c5f;max-width:180px;margin-top:4px}.pickup-monthly .privacy{line-height:1.6}

      .print-manage{border-top:1px solid #eadbce;padding-top:10px;margin-bottom:14px}.print-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.print-stats button{border:0;border-radius:12px;display:grid;gap:5px;padding:14px 6px;cursor:pointer;font:inherit}.print-stats b{font-size:24px}.print-stats span{font-size:13px}.print-pending{background:#fbe6dd;color:#9b3e30}.print-done{background:#e2ecdd;color:#426341}.pickup-filter{border-top:1px solid #eadbce;padding-top:10px}.pickup-filter small{color:#806c5f}.pickup-filter .filters{margin:8px 0}.today-pickup-total{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 12px;background:#f2e9e0;border:1px solid #eadbce;border-radius:12px;padding:12px 14px;margin:10px 0;color:#4b382d;font-weight:700}.today-pickup-total strong{font-size:26px;color:#6d4939}.today-pickup-total small{flex-basis:100%;font-weight:400;line-height:1.5}.actions .print-action,.print-modal .print-action{background:#6d4939;color:white}.order-head>div{flex-wrap:wrap}.print-state-link{border:0;background:transparent;padding:0;color:#3d7654;font:inherit;font-weight:700;cursor:pointer}.print-state-link:hover:not(:disabled){text-decoration:underline}.print-state-link:focus-visible{outline:2px solid #3d7654;outline-offset:3px}.print-state-link:disabled{opacity:.55;cursor:not-allowed}.print-overlay{position:fixed;inset:0;background:#0006;z-index:9999;display:grid;place-items:center;padding:18px}.print-modal{width:min(100%,400px);background:#fffaf5;border-radius:16px;padding:24px;box-shadow:0 10px 40px #0003}.print-modal button{width:100%;padding:12px;border:0;border-radius:10px;margin-top:10px;cursor:pointer;font:inherit}.print-modal button:disabled,.filters button:disabled,.print-stats button:disabled{opacity:.55;cursor:not-allowed}@media(max-width:420px){.print-stats{grid-template-columns:1fr}.print-stats button{grid-template-columns:auto 1fr;align-items:center;text-align:left;padding:10px 14px}}
      .admin{max-width:1000px;margin:auto;padding:42px 20px;font-family:Arial,sans-serif;color:#4b382d}section{background:#fffaf5;border:1px solid #eadbce;border-radius:18px;padding:20px;margin:22px 0}label{display:grid;gap:8px;margin:15px 0}input,textarea,select{padding:12px;border:1px solid #d9c5b4;border-radius:10px;background:white}.grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin:8px 0}.product-row{display:grid;grid-template-columns:1fr 1.3fr 1fr auto;gap:8px;margin:8px 0}.danger{background:#f6e2de;color:#8f3f34;border:0;border-radius:10px;padding:10px}.privacy{font-size:13px;color:#806c5f}.status{font-weight:700;position:sticky;bottom:12px;background:#fff;padding:12px;border-radius:10px;box-shadow:0 5px 20px #0002}.order-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:14px 0 18px}.order-stats>div{display:grid;gap:4px;text-align:center;padding:14px 8px;border-radius:12px;background:#f5ece4}.order-stats b{font-size:24px}.order-stats span{font-size:13px;color:#806c5f}.toolbar{display:grid;grid-template-columns:auto 1fr;gap:10px}.toolbar button,.primary,.filters button,.actions button{padding:12px 18px;border:0;border-radius:10px;cursor:pointer}.filters{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}.filters button{background:#eee3d8}.filters button.on{background:#6d4939;color:white}.orders{display:grid;gap:12px;margin-top:16px}.orders article{background:white;border:1px solid #eadbce;border-radius:14px;padding:15px}.order-head{display:flex;justify-content:space-between;gap:10px}.order-head>div{display:flex;gap:10px;align-items:center}.badge{font-size:12px;padding:5px 9px;border-radius:999px;background:#f2ece6}.times{display:grid;gap:5px;color:#806c5f;font-size:13px;margin:12px 0}.actions{display:flex;gap:8px;flex-wrap:wrap}.actions .paid{background:#dfeedd;color:#315b35}.actions .cancel{background:#f5dfdc;color:#8b3931}.actions button:disabled{opacity:.45;cursor:not-allowed}.orders p{margin:7px 0}.order-summary{font-size:15px}.order-detail{margin:12px 0;border-top:1px solid #eee0d4;padding-top:10px}.order-detail summary{cursor:pointer;font-weight:700;color:#6d4939}.detail-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:12px 0}.detail-grid span{display:grid;gap:3px;padding:10px;border-radius:10px;background:#faf4ee;font-size:13px}.detail-grid b{font-size:12px;color:#806c5f}.calendar-help{font-size:13px;color:#806c5f;margin:-6px 0 12px}.calendar-save{padding:11px 16px;border:0;border-radius:10px;background:#6d4939;color:#fff;cursor:pointer}.closed-date-list{margin:16px 0 22px;padding:14px;border-radius:12px;background:#faf4ee}.closed-date-list>p{margin:10px 0 0;color:#806c5f}.closed-date-item{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid #eadbce}.closed-date-item:last-child{border-bottom:0}.closed-date-item button{border:0;border-radius:9px;padding:7px 12px;background:#f5dfdc;color:#8b3931;cursor:pointer}.revenue-month-row{display:flex;align-items:end;gap:10px;flex-wrap:wrap}.revenue-month-row label{margin:0}.revenue-month-row button,.onsite-config-actions button{padding:11px 15px;border:0;border-radius:10px;cursor:pointer}.revenue-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:18px 0}.revenue-cards4{grid-template-columns:repeat(4,1fr)}.revenue-cards>div{display:grid;gap:5px;padding:16px;border-radius:14px;background:#f5ece4}.revenue-cards .grand{background:#6d4939;color:white}.revenue-cards b{font-size:25px}.revenue-cards small{opacity:.75}.revenue-warning{padding:11px 13px;border-radius:10px;background:#fff3cf;color:#775b18;font-size:13px}.onsite-config{border-top:1px solid #eadbce;border-bottom:1px solid #eadbce;padding:13px 0;margin:15px 0}.onsite-config summary,.monthly-breakdown summary{cursor:pointer;font-weight:700}.onsite-products{display:grid;gap:8px;margin:12px 0}.onsite-product-row{display:grid;grid-template-columns:1.5fr .7fr auto;gap:8px}.onsite-config-actions{display:flex;gap:8px;flex-wrap:wrap}.daily-sales{margin-top:18px;padding:16px;border-radius:14px;background:#faf4ee}.daily-sales-head{display:flex;justify-content:space-between;align-items:end;gap:15px}.daily-sales-head label{margin:0}.daily-sales-head>div{display:grid;text-align:right;gap:3px}.daily-sales-head b{font-size:24px}.daily-product-list{display:grid;gap:8px;margin:16px 0}.daily-product{display:grid;grid-template-columns:1fr 100px 120px;align-items:center;gap:10px;margin:0;padding:11px;border-radius:10px;background:white}.daily-product span{display:grid;gap:3px}.daily-product small{color:#806c5f}.daily-product input{text-align:center}.daily-product em{text-align:right;font-style:normal;font-weight:700}.monthly-breakdown{margin-top:15px}.monthly-breakdown p{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid #eadbce}.monthly-breakdown p:last-child{border-bottom:0}.extra-sales{margin:18px 0;padding-top:16px;border-top:1px dashed #d9c5b4}.extra-sales-head{display:flex;justify-content:space-between;gap:12px;align-items:center}.extra-sales-head>div{display:grid;gap:4px}.extra-sales-head small{color:#806c5f}.extra-sales-head button{padding:9px 12px;border:0;border-radius:9px;cursor:pointer}.extra-list{display:grid;gap:8px;margin:12px 0}.extra-row{display:grid;grid-template-columns:1.5fr .7fr .55fr 110px auto;gap:8px;align-items:center}.extra-row b{text-align:right}.day-detail{margin:10px 0;padding:10px 12px;border-radius:10px;background:#faf4ee}.day-detail>summary{display:flex;justify-content:space-between;gap:12px;cursor:pointer;font-weight:700}.day-lines{margin-top:8px;padding-left:10px}.day-lines small{color:#806c5f}.daily-revenue-overview{margin-top:18px}.daily-revenue-table{display:grid;gap:7px;margin-top:12px}.daily-revenue-header,.daily-revenue-row>summary{display:grid;grid-template-columns:.7fr 1fr 1fr 1fr;gap:10px;align-items:center}.daily-revenue-header{padding:0 12px 5px;color:#806c5f;font-size:12px}.daily-revenue-row{padding:0;border-radius:11px;background:#faf4ee}.daily-revenue-row>summary{cursor:pointer;padding:12px;font-weight:700}.daily-revenue-row>summary span{display:grid;gap:2px}.daily-revenue-row>summary small{font-weight:400;color:#806c5f}.daily-revenue-detail{display:grid;gap:14px;padding:0 12px 12px}.daily-revenue-detail>div{padding-top:10px;border-top:1px solid #eadbce}.daily-revenue-detail p{display:flex;justify-content:space-between;gap:14px;padding:8px 0;margin:0;border-bottom:1px solid #eadbce}.daily-revenue-detail p:last-child{border-bottom:0}.daily-revenue-detail p span{display:grid;gap:4px}.daily-revenue-detail p small{color:#806c5f;font-size:12px}@media(max-width:700px){.grid3,.toolbar,.product-row,.order-stats,.detail-grid,.revenue-cards,.revenue-cards4,.onsite-product-row,.extra-row{grid-template-columns:1fr}.order-head{display:grid}.actions button{width:100%}.daily-sales-head{display:grid;align-items:stretch}.daily-sales-head>div{text-align:left}.daily-product{grid-template-columns:1fr 80px}.daily-product em{grid-column:1/-1;text-align:left}.revenue-month-row>*{width:100%}.daily-revenue-header{display:none}.daily-revenue-row>summary{grid-template-columns:1fr 1fr}.daily-revenue-row>summary b{text-align:right}.daily-revenue-detail p{display:grid}}
      .daily-sales .daily-product-list,.daily-sales .extra-list{gap:4px;margin:8px 0}.daily-sales .daily-product,.daily-sales .extra-row{display:grid;grid-template-columns:minmax(0,1fr) 85px 90px 32px;gap:8px;align-items:center;min-height:46px;padding:4px 8px;margin:0;box-sizing:border-box;background:white;border-radius:8px}.daily-sales .daily-product span{display:grid;grid-template-columns:minmax(0,1fr) 90px;align-items:center;gap:8px}.daily-sales .daily-product small{text-align:right;white-space:nowrap}.daily-sales .daily-product input,.daily-sales .extra-row input{height:34px;min-width:0;width:100%;padding:4px 8px;box-sizing:border-box;font-size:14px}.daily-sales .daily-product em{grid-column:auto;text-align:right}.daily-sales .extra-row{grid-template-columns:minmax(0,1fr) 90px 85px 90px 32px}.daily-sales .sales-gear,.daily-sales .sales-delete{width:32px;height:32px;padding:0;border:0;border-radius:7px;cursor:pointer;font-size:19px;color:#806c5f;background:#f2ece6}.daily-sales .sales-add{width:100%;padding:8px;border:1px dashed #cbb29d;border-radius:8px;background:transparent;color:#89664e;cursor:pointer}.daily-sales .extra-sales{margin:12px 0;padding-top:12px}@media(max-width:700px){.daily-sales .daily-product{grid-template-columns:minmax(0,1fr) 52px 64px 28px;gap:4px}.daily-sales .daily-product span{grid-template-columns:minmax(0,1fr) 65px;gap:4px;font-size:12px}.daily-sales .daily-product small{font-size:11px}.daily-sales .extra-row{grid-template-columns:minmax(0,1fr) 65px 52px 64px 28px;gap:4px}.daily-sales .sales-gear,.daily-sales .sales-delete{width:28px}.daily-sales .extra-row input{padding:3px;font-size:12px}.daily-sales .daily-product em,.daily-sales .extra-row b{font-size:12px}}
      .unified-heading{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:8px 0}.unified-heading h3{margin:0}.unified-heading button{padding:8px 12px;border:1px solid #d9c5b4;border-radius:8px;background:#fff;color:#6d4939;cursor:pointer}.sales-category-totals{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin:12px 0}.sales-category-totals>div{display:grid;gap:4px;text-align:center;padding:10px 4px;background:#f0e5da;border-radius:8px}.sales-category-totals span,.sales-category-totals small{font-size:12px;color:#806c5f}.sales-category-totals b{font-size:15px}.unified-scroll{overflow-x:auto;margin:10px 0}.unified-sales-list{display:grid;gap:4px;min-width:535px}.unified-sales-row{display:grid;grid-template-columns:24px minmax(105px,1fr) 66px 75px 65px 80px 32px;gap:8px;align-items:center;background:white;padding:6px 8px;border-radius:8px;min-height:42px;font-size:14px}.unified-sales-row>span:nth-child(4),.unified-sales-row>b:nth-child(6){text-align:right;white-space:nowrap}.unified-sales-row input{min-width:0;width:100%;box-sizing:border-box;padding:5px;text-align:center}.unified-label{background:transparent;color:#806c5f;font-size:12px}.unified-sales-row.sorting{outline:2px solid #a58d79;background:#f4e6d9}.sales-drag{touch-action:none;user-select:none;cursor:grab;background:transparent;border:0;color:#a49384;font-size:20px;padding:0}.sales-editor{background:white;border:1px solid #eadbce;border-radius:12px;padding:14px;margin:12px 0}.sales-editor h4{margin:0}.sales-editor label{margin:8px 0}.sales-editor input,.sales-editor select{width:100%;box-sizing:border-box}@media(max-width:700px){.sales-category-totals{grid-template-columns:repeat(3,minmax(0,1fr))}.unified-sales-row{font-size:12px;gap:5px}.unified-sales-list{min-width:500px}}
    `}</style>
  </main>
}
