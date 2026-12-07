"use client";
import { useRef, useState } from "react";
import { staffProducts, staffSizes, staffCakeBodies, staffNeedsBody, staffDefaultBody, staffIngredients, staffPickupTimes, staffStrawberryPrice, staffAddons, staffQuote, staffDate, staffWarnings } from "../../lib/onsite-order";

function initialDraft(){const product=staffProducts[0];return {name:"",phone:"",product,size:staffSizes(product)[0],cakeBody:staffDefaultBody(product),date:staffDate().today,pickupTime:"17:00",paymentMethod:"cash",status:"待付款",depositAmount:"",extraStrawberry:false,addonQuantities:{},note:"",occasion:"",override:false};}
const money=n=>`NT$${Number(n||0).toLocaleString("zh-TW")}`;

export default function OnsiteOrderForm({password,products,settings,disabled,onCreated}){
  const [open,setOpen]=useState(false),[draft,setDraft]=useState(initialDraft),[busy,setBusy]=useState(false),[error,setError]=useState(""),[retry,setRetry]=useState(false),[success,setSuccess]=useState("");
  const request=useRef(null), lock=useRef(false);
  const update=(key,value)=>setDraft(d=>({...d,[key]:value,...(["date","product"].includes(key)?{override:false}:{})}));
  const changeProduct=product=>setDraft(d=>({...d,product,size:staffSizes(product)[0],cakeBody:staffDefaultBody(product),extraStrawberry:false,override:false}));
  const addons=staffAddons(products);
  let quote;try{quote=staffQuote(draft,products);}catch{}
  const warnings=staffWarnings(draft,settings);
  const deposit=Number(draft.depositAmount);
  const validDeposit=draft.status!=="已付訂金"||!!quote&&/^\d+$/.test(String(draft.depositAmount))&&Number.isSafeInteger(deposit)&&deposit>0&&deposit<quote.totalAmount;
  async function submit(event,print){
    event?.preventDefault();
    if(lock.current||disabled)return;
    if(!request.current){
      if(!quote){setError("請核對商品與加購數量。");return;}
      if(!validDeposit){setError("訂金須大於 0 且小於訂單總額；全額收款請選已付清。");return;}
      if(!draft.name.trim()||!/^09\d{8}$/.test(draft.phone.replace(/[\s-]/g,""))||!draft.date||(staffNeedsBody(draft.product)&&!draft.cakeBody)){setError("請完整填寫姓名、手機、取貨日期及蛋糕體。");return;}
      if(warnings.length&&!draft.override){setError("請先確認急單或滿單仍可接單。");return;}
      request.current={requestId:crypto.randomUUID(),draft:{...draft,expectedTotal:quote.totalAmount}};
    }
    lock.current=true;setBusy(true);setError("");setSuccess("");
    // Reserve a window inside the click event; only show the real receipt after Redis confirms the order.
    let popup=null;
    if(print){try{popup=window.open("","_blank");if(popup){popup.document.title="初甜趣｜建立現場訂單";popup.document.body.textContent="正在儲存現場訂單…";}}catch{}}
    let order;
    try{
      const r=await fetch("/api/admin/orders",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password,action:"createOnsite",...request.current})});
      const j=await r.json();
      if(!r.ok){if(r.status===400||r.status===401){request.current=null;setRetry(false);}else if(r.status===409){request.current=null;setRetry(false);setOpen(false);}else setRetry(true);throw new Error(j.error||"開單失敗");}
      if(!j.order?.orderId)throw new Error("儲存結果未確認");
      order=j.order;setSuccess(`已建立 ${order.orderId}，可在下方訂單管理查看及列印。`);request.current=null;setRetry(false);setDraft(initialDraft());setOpen(false);
    }catch(e){if(popup&&!popup.closed)popup.close();setError(`${e.message||"開單失敗"}${request.current?"；請按重試確認，不要另外建立同一筆訂單。":""}`);if(request.current)setRetry(true);return;}
    finally{lock.current=false;setBusy(false);}
    // Printing/refresh failures must never be treated as a failure to create the order.
    try{onCreated(order,print,popup);}catch(e){if(popup&&!popup.closed)popup.close();setError(`訂單 ${order.orderId} 已建立，請從訂單清單重新列印。`);}
  }
  return <div className="staff-order-wrap">
    <button type="button" className="staff-open" disabled={disabled||busy} onClick={()=>setOpen(v=>!v)}>{open?"收合現場開單":"＋ 現場開單"}</button>
    {!open&&error&&<p role="alert">{error}</p>}
    {!open&&success&&<p role="status">{success}</p>}
    {open&&<form className="staff-form" onSubmit={e=>submit(e,false)}>
      <h3>現場預訂｜免 LINE 綁定</h3><p className="staff-help">一筆訂單一顆蛋糕。已開單的蛋糕與加購請勿再登記現場銷售。</p>
      <fieldset disabled={busy||retry||disabled}>
        <div className="staff-grid">
          <label>訂購人<input required maxLength={80} value={draft.name} onChange={e=>update("name",e.target.value)} placeholder="客人姓名"/></label>
          <label>手機號碼<input required type="tel" maxLength={20} value={draft.phone} onChange={e=>update("phone",e.target.value)} placeholder="09xxxxxxxx"/></label>
          <label>蛋糕品項<select value={draft.product} onChange={e=>changeProduct(e.target.value)}>{staffProducts.map(p=><option key={p}>{p}</option>)}</select></label>
          <label>尺寸<select value={draft.size} onChange={e=>setDraft(d=>({...d,size:e.target.value,extraStrawberry:false}))}>{staffSizes(draft.product).map(s=><option key={s}>{s}</option>)}</select></label>
          {staffNeedsBody(draft.product)&&<label>蛋糕體<select required value={draft.cakeBody} onChange={e=>update("cakeBody",e.target.value)}><option value="">請選擇蛋糕體</option>{staffCakeBodies.map(c=><option key={c}>{c}</option>)}</select></label>}
          <label>取貨日期<input required type="date" min={staffDate().today} value={draft.date} onChange={e=>update("date",e.target.value)}/></label>
          <label>取貨時間<select value={draft.pickupTime} onChange={e=>update("pickupTime",e.target.value)}>{staffPickupTimes.map(t=><option key={t}>{t}</option>)}</select></label>
          <label>付款方式<select value={draft.paymentMethod} onChange={e=>update("paymentMethod",e.target.value)}><option value="cash">門市現金付款</option><option value="bank">銀行轉帳匯款</option></select></label>
          <label>付款狀態<select value={draft.status} onChange={e=>update("status",e.target.value)}><option value="已付款">已付清</option><option value="已付訂金">付訂金</option><option value="待付款">待付款</option></select></label>
          {draft.status==="已付訂金"&&<label>已收訂金（元）<input type="number" inputMode="numeric" min="1" max={quote?Math.max(0,quote.totalAmount-1):undefined} step="1" required value={draft.depositAmount} onChange={e=>update("depositAmount",e.target.value)} placeholder="輸入實際收到的金額"/></label>}
        </div>
        <p className="staff-help">內餡／材料：{staffIngredients(draft.product,draft.cakeBody).join("、")||"依商品原配方"}</p>
        {warnings.length>0&&<label className="staff-check"><input type="checkbox" checked={draft.override} onChange={e=>update("override",e.target.checked)}/> {warnings.join("、")}；已確認店家可接單</label>}
        {staffStrawberryPrice(draft.product,draft.size)>0&&<label className="staff-check"><input type="checkbox" checked={draft.extraStrawberry} onChange={e=>update("extraStrawberry",e.target.checked)}/> 新鮮草莓內餡 +{money(staffStrawberryPrice(draft.product,draft.size))}</label>}
        <details className="staff-addons"><summary>加購商品 {quote?.addons.length?`（${quote.addons.reduce((s,a)=>s+a.quantity,0)} 件）`:""}</summary>{addons.length?addons.map(a=><label className="staff-addon" key={a.id}><span>{a.name}　{money(a.price)}</span><input type="number" min="0" max="99" step="1" inputMode="numeric" aria-label={`${a.name} 數量`} value={draft.addonQuantities[a.id]??""} placeholder="0" onChange={e=>setDraft(d=>({...d,addonQuantities:{...d.addonQuantities,[a.id]:e.target.value}}))}/></label>):<p>目前沒有啟用的加購商品。</p>}</details>
        <label>備註／特殊需求<textarea rows={2} maxLength={1000} value={draft.note} onChange={e=>update("note",e.target.value)} placeholder="蠟燭數字、蛋糕文字、內餡調整等"/></label>
      </fieldset>
      <div className="staff-total"><span>訂單總額 <small>含加購</small></span><strong>{quote?money(quote.totalAmount):"請核對"}</strong></div>
      {draft.status==="已付訂金"&&<div className="staff-total" aria-live="polite"><span>未收尾款 <small>{validDeposit?`已收訂金 ${money(deposit)}`:"請輸入有效訂金"}</small></span><strong>{validDeposit?money(quote.totalAmount-deposit):"—"}</strong></div>}
      {error&&<p role="alert" className="staff-error">{error}</p>}
      <div className="staff-buttons"><button type="submit" disabled={busy||disabled}>{retry?"重試確認訂單":busy?"儲存中…":"只建立訂單"}</button><button type="button" className="staff-open" disabled={busy||disabled} onClick={e=>submit(e,true)}>{retry?"重試並列印":"建立訂單並列印"}</button></div>
    </form>}
    <style jsx>{`
      .staff-order-wrap{margin:12px 0 18px}.staff-open{background:#6d4939!important;color:white!important;border:0;border-radius:10px;padding:11px 16px;font-weight:700;cursor:pointer}.staff-form{background:#faf4ee;border:1px solid #eadbce;border-radius:12px;padding:16px;margin-top:10px}.staff-form h3{margin:0 0 8px}.staff-help{font-size:13px;color:#806c5f}.staff-form fieldset{border:0;padding:0;margin:0;min-width:0}.staff-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}.staff-form label{display:grid;gap:4px;margin:7px 0;font-size:14px}.staff-form input,.staff-form select,.staff-form textarea{box-sizing:border-box;min-width:0;width:100%;border:1px solid #d9c5b4;border-radius:8px;padding:9px;background:white;color:#4b382d;font:inherit}.staff-form .staff-check{display:flex;align-items:center;color:#795327;gap:8px}.staff-check input{width:auto}.staff-addons{margin:12px 0;padding:10px;border:1px solid #eadbce;border-radius:8px}.staff-addons summary{cursor:pointer;font-weight:700}.staff-form .staff-addon{display:grid;grid-template-columns:1fr 70px;align-items:center;gap:10px}.staff-addon input{text-align:center}.staff-total{display:flex;justify-content:space-between;align-items:center;border-top:1px solid #eadbce;margin-top:12px;padding-top:10px}.staff-total strong{font-size:24px}.staff-total small{font-size:12px;color:#806c5f}.staff-buttons{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.staff-buttons button{padding:11px 14px;border:1px solid #d9c5b4;border-radius:8px;cursor:pointer}.staff-buttons button:disabled,.staff-open:disabled{opacity:.5;cursor:not-allowed}.staff-error{color:#a64134;font-weight:700}@media(max-width:500px){.staff-grid{grid-template-columns:1fr}.staff-buttons button{flex:1}}
    `}</style>
  </div>;
}
