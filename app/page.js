"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { WEBSITE_PLATE_FORK_PRICE, WEBSITE_PLATE_FORK_MAX } from "../lib/website-addons";

function taipeiCurrentMonth(){
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Taipei",year:"numeric",month:"2-digit"}).formatToParts(new Date());
  const get=k=>Number(parts.find(x=>x.type===k).value);
  return {year:get("year"),month:get("month")};
}
function availableMonths(){
  const {year,month}=taipeiCurrentMonth();
  return Array.from({length:Math.max(0,(2027-year)*12+12-month+1)},(_,i)=>{const d=new Date(Date.UTC(year,month-1+i,1));return {key:`${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,"0")}`,year:d.getUTCFullYear(),month:d.getUTCMonth()+1,label:`${d.getUTCFullYear()} 年 ${d.getUTCMonth()+1} 月`}});
}

const PRODUCTS = [
  {"id":"strawberry-christmas-tree","name":"草莓聖誕樹","image":"/products/strawberry-christmas-tree.jpeg","sizes":[{"label":"6 吋","price":1480}],"ingredients":["巧克力戚風蛋糕","香草外交官蛋奶醬","新鮮草莓","滑嫩布丁","香緹鮮奶油"]},
  {id:"strawberry-smile",name:"草莓難哄",vegetarian:true,image:"/products/strawberry-smile.jpg",sizes:[{label:"4 吋",price:680},{label:"6 吋",price:880},{label:"8 吋",price:1280}],ingredients:["原味蛋糕","新鮮草莓","布丁","手熬草莓醬"]},
  {id:"strawberry-chantilly",name:"草莓新鮮香緹",vegetarian:true,image:"/products/strawberry-chantilly.jpeg",sizes:[{label:"6 吋",price:880},{label:"8 吋",price:1330}],ingredients:["原味戚風蛋糕","新鮮草莓","手熬草莓果醬","滑嫩布丁"]},
  {id:"strawberry-waterfall",name:"草莓瀑布",vegetarian:true,image:"/products/strawberry-waterfall.png",sizes:[{label:"6 吋",price:1250},{label:"8 吋",price:1680}],ingredients:["原味戚風蛋糕","兩層新鮮草莓","手熬草莓醬","香草蛋奶醬"]},
  {"id":"strawberry-naked","name":"草莓裸蛋糕","image":"/products/strawberry-naked.jpeg","sizes":[{"label":"5 吋","price":980},{"label":"7 吋","price":1680}],"ingredients":["原味戚風蛋糕","香緹鮮奶油","新鮮草莓","滑嫩布丁","香草外交官蛋奶醬"]},
  {id:"fruit-season",name:"水果季（水果依季節搭配）",vegetarian:true,image:"/products/fruit-season.jpeg",sizes:[{label:"4 吋",price:680},{label:"6 吋",price:850},{label:"8 吋",price:1250}],ingredients:["原味戚風蛋糕","當季新鮮水果","滑嫩布丁","香草外交官"]},
  {id:"taro-flower",name:"芋泥小花",vegetarian:true,image:"/products/taro-flower.jpeg",sizes:[{label:"4 吋",price:580},{label:"6 吋",price:780},{label:"8 吋",price:1180},{label:"10 吋",price:1780},{label:"12 吋",price:2100}],ingredients:["原味戚風蛋糕","香甜芋泥","滑嫩布丁"]},
  {id:"green-grape-smile",name:"綠葡萄難哄",vegetarian:true,image:"/products/green-grape-smile.jpeg",sizes:[{label:"4 吋",price:580},{label:"6 吋",price:780},{label:"8 吋",price:1180}],ingredients:["原味戚風蛋糕","無籽綠葡萄","滑嫩布丁"]},
  {id:"green-grape",name:"綠葡萄小清新",vegetarian:true,image:"/products/green-grape.jpg",sizes:[{label:"4 吋",price:580},{label:"6 吋",price:780},{label:"8 吋",price:1180},{label:"10 吋",price:1780}],ingredients:["原味戚風蛋糕","無籽綠葡萄","滑嫩布丁","香草外交官"]},
  {id:"2d-cake",name:"二次元蛋糕",vegetarian:true,image:"/products/2d-cake.jpeg",sizes:[{label:"6 吋",price:880},{label:"8 吋",price:1280}],ingredients:["原味戚風蛋糕","手熬草莓果醬","滑嫩布丁"]},
  {id:"oreo-smile",name:"操灰搭",vegetarian:true,image:"/products/oreo-smile.jpeg",sizes:[{label:"4 吋",price:680},{label:"6 吋",price:980},{label:"8 吋",price:1280}],ingredients:["可可戚風蛋糕","手熬草莓果醬","滑嫩布丁"]},
  {id:"blueberry-chocolate-smile",name:"藍莓巧克力難哄（水果依季節搭配）",vegetarian:true,image:"/products/blueberry-chocolate-smile.jpeg",sizes:[{label:"4 吋",price:680},{label:"6 吋",price:980},{label:"8 吋",price:1280}],ingredients:["可可戚風蛋糕","手熬藍莓果醬","滑嫩布丁"]},
  {id:"mikan-earl-grey",name:"蜜柑伯爵奶凍焙茶",nonVegetarian:true,image:"/products/mikan-earl-grey.jpeg",sizes:[{label:"4 吋",price:580},{label:"6 吋",price:780},{label:"8 吋",price:1180}],ingredients:["焙茶戚風蛋糕","蜜柑果肉","伯爵奶凍"]},
  {id:"black-cherry-chocolate",name:"黑櫻桃巧克力裸蛋糕",vegetarian:true,image:"/products/black-cherry-chocolate.jpeg",sizes:[{label:"4 吋",price:680},{label:"6 吋",price:850},{label:"8 吋",price:1250}],ingredients:["可可戚風蛋糕","巧克力香緹","黑櫻桃","巧克力脆脆"]},
  {id:"ganache-chocolate",name:"甘納許淋面巧克力",vegetarian:true,image:"/products/ganache-chocolate.jpg",sizes:[{label:"4 吋",price:680},{label:"6 吋",price:850},{label:"8 吋",price:1280}],ingredients:["70% 生巧克力","布丁","巧克力戚風蛋糕"]},
  {id:"fruit-naked",name:"水果裸蛋糕（水果依季節搭配）",vegetarian:true,image:"/products/fruit-naked.jpeg",sizes:[{label:"5 吋",price:798},{label:"7 吋",price:1288}],ingredients:["原味戚風蛋糕","當季水果","香緹鮮奶油","香草外交官奶醬"]},
  {id:"green-grape-naked",name:"綠葡萄裸蛋糕",vegetarian:true,image:"/products/green-grape-naked.jpg",sizes:[{label:"5 吋",price:798},{label:"7 吋",price:1280}],ingredients:["無籽綠葡萄","原味戚風蛋糕","香草蛋奶醬","香緹鮮奶油"]},
  {id:"baileys-tiramisu",name:"貝禮詩提拉米蘇",nonVegetarian:true,image:"/products/baileys-tiramisu.jpg",sizes:[{label:"8 吋",price:1200}],ingredients:["貝禮詩奶酒","手指餅乾","馬茲卡邦乳酪","可可脆脆"]},
  {id:"fruit-basque",name:"水果焦香巴斯克（水果依季節搭配）",vegetarian:true,image:"/products/fruit-basque.jpeg",sizes:[{label:"6 吋",price:780}],ingredients:["焦香巴斯克乳酪蛋糕","當季新鮮水果","香緹鮮奶油"]},
  {id:"lemon-cake",name:"老奶奶檸檬糖霜蛋糕",vegetarian:true,image:"/products/lemon-cake.jpeg",sizes:[{label:"6 吋",price:380}],ingredients:["檸檬蛋糕","檸檬糖霜"]},
  {id:"blueberry-forest",name:"藍莓森林",vegetarian:true,image:"/products/blueberry-forest.jpeg",sizes:[{label:"4 吋",price:580},{label:"6 吋",price:780},{label:"8 吋",price:1180}],ingredients:["巧克力戚風蛋糕","手熬藍莓果醬","滑嫩布丁"]},
  {id:"summer-mango",name:"夏日芒果",vegetarian:true,seasonalUnavailable:true,image:"/products/summer-mango.jpeg",sizes:[{label:"4 吋",price:680},{label:"6 吋",price:850},{label:"8 吋",price:1250}],ingredients:["原味戚風蛋糕","香草外交官醬","手熬草莓果醬","滑嫩布丁"]},
  {id:"saint-anna",name:"聖安娜焙茶",vegetarian:true,image:"/products/saint-anna.jpeg",sizes:[{label:"6 吋",price:850},{label:"8 吋",price:1250}],ingredients:["焙茶戚風蛋糕","無籽綠葡萄","滑嫩布丁"]},
  {id:"custom-figure",name:"客製公仔蛋糕",custom:true,image:"/products/custom-1.jpeg",gallery:["/products/custom-1.jpeg","/products/custom-2.jpeg","/products/custom-3.jpeg","/products/custom-4.jpeg","/products/custom-5.jpeg","/products/custom-6.jpeg","/products/custom-7.jpg","/products/custom-8.jpg"],sizes:[{label:"6 吋（含公仔／道具）",price:1250,suffix:"起"},{label:"8 吋（含公仔／道具）",price:1550,suffix:"起"},{label:"6 吋（公仔自備）",price:880},{label:"8 吋（公仔自備）",price:1280}],ingredients:["內餡與主題請透過官方 LINE 討論","客製道具需提前 14～30 個工作天預訂"]}
];

const defaultSettings = {
  closedDates:["2026-08-19"], limitedDates:[], bankName:"連線商業銀行", bankCode:"824", bankAccount:"111018312187",
  bankNote:"送出訂單後，請加入 LINE 客服並上傳付款截圖，經店家確認後訂單才會成立。", lineUrl:"https://line.me/R/ti/p/@563shriq", serviceHours:"每日 10:00–20:00", announcement:"",
  mapUrl:"https://www.google.com/maps/search/?api=1&query=高雄市鳳山區經武路353之1號", reviewUrl:""
};

function money(n){return `NT$${Number(n).toLocaleString("zh-TW")}`}
function priceText(p){return p.sizes.map(s=>`${s.label} ${money(s.price)}${s.suffix?` ${s.suffix}`:""}`).join("｜")}
function dateKey(y,m,d){return `${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`}
function taipeiBookingCutoff(){
  const now=new Date();
  const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false,hourCycle:"h23"}).formatToParts(now).filter(x=>x.type!=="literal").map(x=>[x.type,x.value]));
  const today=`${parts.year}-${parts.month}-${parts.day}`;
  const tomorrowDate=new Date(`${today}T00:00:00+08:00`);
  tomorrowDate.setUTCDate(tomorrowDate.getUTCDate()+1);
  const tomorrow=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit"}).format(tomorrowDate);
  const after20=Number(parts.hour)>=20;
  return {today,tomorrow,after20};
}

const PICKUP_TIMES = Array.from({length:13},(_,i)=>{
  const total=14*60+i*30;
  return `${String(Math.floor(total/60)).padStart(2,"0")}:${String(total%60).padStart(2,"0")}`;
});

function tiramisuEarliestDate(today=taipeiBookingCutoff().today){
  const date=new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate()+5);
  return date.toISOString().slice(0,10);
}
function CalendarMonthNavigation({months,activeMonth,onChange}){
  const index=months.findIndex(m=>m.key===activeMonth.key);
  const previous=months[index-1],next=months[index+1];
  return <div className="calendar-month-nav">
    <button type="button" aria-label="上一個月" disabled={!previous} onClick={()=>{if(previous)onChange(previous.key)}}><span className="month-chevron previous" aria-hidden="true"/></button>
    <div className="calendar-month-label" aria-live="polite"><strong>{activeMonth.month} 月</strong><span>{activeMonth.year}</span></div>
    <button type="button" aria-label="下一個月" disabled={!next} onClick={()=>{if(next)onChange(next.key)}}><span className="month-chevron" aria-hidden="true"/></button>
  </div>
}

const CALENDAR_STYLE = `
  #calendar .calendar{background:#FAF7F1;border:0;border-radius:16px;margin:28px auto 0;padding:24px;max-width:760px;}
  #calendar .calendar-month-nav{display:grid;grid-template-columns:48px minmax(0,1fr) 48px;align-items:center;gap:12px;background:#F0EAE0;border-radius:12px;padding:14px;margin-bottom:20px;}
  #calendar .calendar-month-nav button{display:grid;place-items:center;width:48px;height:48px;min-width:44px;min-height:44px;padding:0;border:1px solid #D5C9B9;border-radius:50%;background:transparent;color:#78624F;cursor:pointer;touch-action:manipulation;}
  #calendar .calendar-month-nav button:disabled{opacity:.36;cursor:default;}
  #calendar .calendar-month-nav button:not(:disabled):hover{background:#EEE4D7;}
  #calendar .calendar-month-nav button:focus-visible,#calendar .days button:focus-visible{outline:2px solid #725440;outline-offset:2px;}
  #calendar .month-chevron{width:10px;height:10px;border-right:1.7px solid currentColor;border-top:1.7px solid currentColor;transform:rotate(45deg);margin-right:3px;}
  #calendar .month-chevron.previous{transform:rotate(-135deg);margin-right:0;margin-left:3px;}
  #calendar .calendar-month-label{display:flex;flex-direction:column;align-items:center;gap:4px;color:#695342;line-height:1.3;}
  #calendar .calendar-month-label strong{font-size:clamp(26px,4vw,32px);font-weight:600;}
  #calendar .calendar-month-label span{font-size:14px;color:#8C7868;}
  #calendar .week,#calendar .days{grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;}
  #calendar .week b{font-weight:400;color:#998D80;padding:8px 0 10px;}
  #calendar .days button,#calendar .days span{border-radius:8px;min-width:0;}
  #calendar .days button{padding:0;font-size:16px;font-weight:500;touch-action:manipulation;}
  #calendar .days .open{background:#EEE4D7;color:#725440;}
  #calendar .days .closed{background:#E9E7E4;color:#ACA7A0;}
  #calendar .dot{border-radius:2px;}
  #calendar .dot.open{background:#EEE4D7;border:1px solid #D5C9B9;}
  #calendar .dot.limited{background:#EFE4C6;border:1px solid #D7BF89;}
  #calendar .dot.closed{background:#E9E7E4;border:1px solid #D9D5CF;}
  @media(max-width:520px){
    #calendar.calendar-section{padding-inline:8px;padding-left:max(8px,env(safe-area-inset-left));padding-right:max(8px,env(safe-area-inset-right));}
    #calendar .calendar{width:100%;padding:8px;}
    #calendar .calendar-month-nav{padding:10px;margin-bottom:12px;}
    #calendar .week,#calendar .days{gap:4px;}
    #calendar .days button{font-size:17px;}
    #calendar .hint{padding-inline:12px;}
  }
`;

function Calendar({year,month, settings, selected, onSelect, tiramisu=false, monthNavigation}) {
  const first=new Date(year,month-1,1).getDay(), days=new Date(year,month,0).getDate();
  const cells=Array(first).fill(null).concat(Array.from({length:days},(_,i)=>i+1));
  return <div className="calendar"><style>{CALENDAR_STYLE}</style>{monthNavigation}<div className="week">{["日","一","二","三","四","五","六"].map(x=><b key={x}>{x}</b>)}</div><div className="days">{cells.map((d,i)=>{
    if(!d)return <span key={`e${i}`}/>; const key=dateKey(year,month,d),cutoff=taipeiBookingCutoff(),sameDay=key===cutoff.today,nextDayAfterCutoff=cutoff.after20&&key===cutoff.tomorrow,closed=key<cutoff.today||settings.closedDates.includes(key)||sameDay||nextDayAfterCutoff||(tiramisu&&key<tiramisuEarliestDate(cutoff.today)),limited=settings.limitedDates.includes(key),active=selected===key;
    return <button key={key} className={`${closed?"closed":limited?"limited":"open"} ${active?"active":""}`} disabled={closed} onClick={()=>onSelect(key)}>{d}</button>
  })}</div></div>
}

function ProductCard({p,onChoose}){
  return <article className={`product-card ${p.seasonalUnavailable?"seasonal-unavailable":""}`}>
    <div className="product-photo"><img src={p.image} alt={p.name}/>{p.vegetarian&&<span className="veg-tag">蛋奶素</span>}{p.nonVegetarian&&<span className="veg-tag">葷食{p.id==="baileys-tiramisu"&&"｜需提前5天預訂"}</span>}{p.seasonalUnavailable&&<><span className="seasonal-tag">季節限定</span><span className="seasonal-x" aria-hidden="true">×</span></>}</div>
    <div className="product-body"><h3>{p.name}</h3><p className="price-line">{priceText(p)}</p><ul>{p.ingredients.map(x=><li key={x}>{x}</li>)}</ul>
    {p.custom?<a className="product-action" href="#contact">前往 LINE 討論 →</a>:p.seasonalUnavailable?<span className="product-action product-unavailable">季節限定 ×</span>:<button className="product-action" onClick={()=>onChoose(p.id)}>選擇此品項 →</button>}</div>
  </article>
}

function OrderProductPreview({product,size}){
  const photoDialog=useRef(null);
  const selectedOption=product.sizes.find(option=>option.label===size);
  const sizePrice=selectedOption?`${selectedOption.label}｜${money(selectedOption.price)}${selectedOption.suffix?" "+selectedOption.suffix:""}`:"請選擇尺寸";
  return <>
    <div style={{display:"flex",alignItems:"center",gap:14,minWidth:0,background:"var(--milk)",border:"1px solid var(--line)",borderRadius:8,padding:10}}>
      <button type="button" aria-label={`放大查看${product.name}照片`} onClick={()=>photoDialog.current?.showModal()} style={{flex:"0 0 auto",width:"min(108px, 34%)",aspectRatio:"1 / 1",padding:0,border:0,borderRadius:6,overflow:"hidden",background:"#fffaf4",cursor:"zoom-in"}}>
        <img src={product.image} alt={product.name} style={{display:"block",width:"100%",height:"100%",objectFit:"contain"}}/>
      </button>
      <div aria-live="polite" style={{flex:1,minWidth:0,color:"var(--coffee)",lineHeight:1.55,overflowWrap:"anywhere"}}>
        <div style={{fontSize:12,color:"#806b60"}}>您選擇的蛋糕</div>
        <strong style={{display:"block",margin:"3px 0",fontSize:16,color:"var(--deep)"}}>{product.name}</strong>
        <div style={{fontSize:14}}>{sizePrice}</div>
        <div style={{fontSize:12,color:"#806b60",marginTop:4}}>請確認訂購款式・點擊照片放大</div>
      </div>
    </div>
    <dialog ref={photoDialog} aria-label={`${product.name}照片預覽`} onClick={e=>{if(e.target===e.currentTarget)photoDialog.current?.close()}} style={{margin:"auto",padding:14,boxSizing:"border-box",width:"min(620px, calc(100vw - 24px))",maxHeight:"90vh",border:"1px solid var(--line)",borderRadius:12,background:"var(--cream)",color:"var(--deep)",overflow:"auto"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,marginBottom:12}}>
        <strong style={{fontSize:16,overflowWrap:"anywhere"}}>{product.name}</strong>
        <button type="button" onClick={()=>photoDialog.current?.close()} style={{flexShrink:0,background:"transparent",border:"1px solid var(--line)",color:"var(--coffee)",padding:"8px 12px",borderRadius:6,cursor:"pointer"}}>關閉</button>
      </div>
      <img src={product.image} alt={product.name} style={{display:"block",width:"100%",height:"auto",maxHeight:"72vh",objectFit:"contain",borderRadius:6}}/>
    </dialog>
  </>;
}

// 依台灣日期判斷公告是否在顯示期間（起訖日期皆含當日）。
function popupNoticeActive(notice,now=new Date()){
  if(!notice || notice.enabled!==true || !notice.title || !notice.body || !notice.startDate || !notice.endDate)return false;
  const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now).map(p=>[p.type,p.value]));
  const today=`${parts.year}-${parts.month}-${parts.day}`;
  return today>=notice.startDate&&today<=notice.endDate;
}
function syncPopupNotice(dialog,notice,bookingOpen,seen,storage,now=new Date()){
  if(!dialog)return;
  if(bookingOpen||!popupNoticeActive(notice,now)){
    if(dialog.open)dialog.close();
    return;
  }
  if(dialog.open)return;
  const key="chutian:popup:"+JSON.stringify([notice.title,notice.headline,notice.body,notice.startDate,notice.endDate]);
  if(seen.has(key))return;
  try{if(storage?.getItem(key)==="1"){seen.add(key);return;}}catch{}
  if(typeof dialog.showModal!=="function")return;
  dialog.showModal();
  seen.add(key);
  try{storage?.setItem(key,"1");}catch{}
}
function ImportantAnnouncement({notice,bookingOpen}){
  const dialogRef=useRef(null),seen=useRef(new Set());
  useEffect(()=>{
    if(!notice)return;
    let storage;
    try{storage=window.sessionStorage;}catch{}
    const sync=()=>syncPopupNotice(dialogRef.current,notice,bookingOpen,seen.current,storage);
    sync();
    const interval=window.setInterval(sync,30000);
    window.addEventListener("focus",sync);
    document.addEventListener("visibilitychange",sync);
    return ()=>{window.clearInterval(interval);window.removeEventListener("focus",sync);document.removeEventListener("visibilitychange",sync);};
  },[notice,bookingOpen]);
  if(!notice)return null;
  const holiday=notice.title?.includes("公休");
  const close=()=>dialogRef.current?.close();
  return <dialog ref={dialogRef} aria-labelledby="important-announcement-title" onClick={e=>{if(e.target===e.currentTarget)close()}} style={{margin:"auto",width:"min(460px, calc(100vw - 32px))",maxHeight:"86vh",boxSizing:"border-box",border:"1px solid #e2d5c5",borderRadius:16,padding:"24px 24px 22px",background:"#fffaf2",color:"#725744",textAlign:"center",boxShadow:"0 20px 70px #3a241b55",overflow:"auto"}}>
    <button type="button" aria-label="關閉公告" onClick={close} style={{display:"grid",placeItems:"center",position:"absolute",top:6,right:6,width:44,height:44,background:"transparent",border:0,color:"#8a7565",fontSize:25,cursor:"pointer"}}>×</button>
    <div aria-hidden="true" style={{fontSize:32,lineHeight:1.2,color:"#9d826b",margin:"4px 0 8px"}}>{holiday?"✈":"✿"}</div>
    <h2 id="important-announcement-title" style={{fontSize:24,lineHeight:1.35,margin:"0 0 6px",overflowWrap:"anywhere"}}>{notice.title}</h2>
    <p style={{fontSize:11,letterSpacing:".13em",margin:"0 0 17px",color:"#927e6d"}}>{holiday?"HOLIDAY NOTICE":"NOTICE"}</p>
    <div style={{borderTop:"1px solid #dfd2c3",paddingTop:16}}>
      {notice.headline&&<strong style={{display:"block",fontSize:26,lineHeight:1.35,marginBottom:8,overflowWrap:"anywhere"}}>{notice.headline}</strong>}
      <div style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",fontSize:16,lineHeight:1.9,color:"#806b59"}}>{notice.body}</div>
    </div>
    <button type="button" onClick={close} style={{display:"block",width:"100%",minHeight:46,marginTop:22,border:0,borderRadius:24,background:"#765441",color:"white",fontSize:15,fontWeight:600,cursor:"pointer"}}>我知道了</button>
  </dialog>;
}

function ContactActionIcon({kind}){
  return <span className="contact-pill-icon" aria-hidden="true">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" focusable="false">
      {kind==="cake"?<><path d="M4 20h16M5 20v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7M5 15c1.5 0 1.5 1.5 3 1.5s1.5-1.5 4-1.5 2.5 1.5 4 1.5 1.5-1.5 3-1.5M8 11V8m4 3V8m4 3V8M8 5V4m4 1V4m4 1V4"/></>:kind==="line"?<path d="M20.5 11.6a8.5 8.5 0 0 1-8.8 8.2 9.7 9.7 0 0 1-3.6-.7L4 20l1.1-4a7.7 7.7 0 0 1-1.6-4.4 8.5 8.5 0 0 1 17 0Z"/>:<><path d="M20 10c0 5.3-8 11-8 11S4 15.3 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/></>}
    </svg>
  </span>
}

const CONTACT_ACTION_STYLE = `
  #contact .contact-actions.contact-capsules{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;margin-top:18px;}
  #contact .contact-actions .contact-pill{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:72px;min-height:72px;margin:0;padding:8px 16px 8px 8px;border:0;border-radius:999px;background:#F0E4E0;color:#694740;font-size:16px;line-height:1.3;text-decoration:none;white-space:nowrap;cursor:pointer;touch-action:manipulation;}
  #contact .contact-actions .contact-pill--booking{background:#CFAEA7;}
  #contact .contact-pill-icon{display:grid;place-items:center;flex:0 0 44px;width:44px;height:44px;border-radius:50%;background:#FFFBF6;color:#694740;}
  #contact .contact-pill--booking .contact-pill-icon{background:#F9ECE6;}
  #contact .contact-actions .contact-pill:focus-visible{outline:2px solid #725440;outline-offset:3px;}
  @media(hover:hover){#contact .contact-actions .contact-pill:hover{filter:brightness(.96);}}
  @media(max-width:520px){
    #contact .contact-actions.contact-capsules{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}
    #contact .contact-actions .contact-pill{width:100%;font-size:14px;padding:8px;gap:6px;min-width:0;}
    #contact .contact-actions .contact-pill--booking{grid-column:1/-1;font-size:16px;}
    #contact .contact-pill-icon{flex-basis:36px;width:36px;height:36px;}
    #contact .contact-pill--booking .contact-pill-icon{flex-basis:44px;width:44px;height:44px;}
  }
`;

function ContactActions({settings}){
  return <div className="contact-actions contact-capsules">
    <style>{CONTACT_ACTION_STYLE}</style>
    <a className="contact-pill contact-pill--booking" href="#calendar" aria-label="查看可訂日期"><ContactActionIcon kind="cake"/>可訂日期</a>
    {settings.lineUrl&&<a className="contact-pill" href={settings.lineUrl} target="_blank" rel="noreferrer"><ContactActionIcon kind="line"/>LINE 客服</a>}
    {settings.mapUrl&&<a className="contact-pill" href={settings.mapUrl} target="_blank" rel="noreferrer" aria-label="Google 地圖導航"><ContactActionIcon kind="map"/>地圖導航</a>}
  </div>
}

export default function Home(){
  const [cakeBody,setCakeBody]=useState(""),[cakeSize,setCakeSize]=useState(""),[extraStrawberry,setExtraStrawberry]=useState(false),[monthKey,setMonthKey]=useState(()=>{const {year,month}=taipeiCurrentMonth();return `${year}-${String(month).padStart(2,"0")}`}),[settings,setSettings]=useState(defaultSettings),[selected,setSelected]=useState(""),[productId,setProductId]=useState(""),[open,setOpen]=useState(false),[sending,setSending]=useState(false),[message,setMessage]=useState(""),[orderId,setOrderId]=useState("");
  const [plateForkQuantity,setPlateForkQuantity]=useState(0);
  const [popupNotice,setPopupNotice]=useState(null);
  const months=availableMonths();
  const activeMonth=months.find(m=>m.key===monthKey)||months[0];
  useEffect(()=>{if(!months.some(m=>m.key===monthKey))setMonthKey(months[0].key)},[monthKey]);
  const selectedProduct=useMemo(()=>PRODUCTS.find(p=>p.id===productId),[productId]);
  const tiramisuTooSoon=productId==="baileys-tiramisu"&&selected<tiramisuEarliestDate();
  const cakeBodyOptions=["原味戚風蛋糕","巧克力戚風蛋糕","焙茶戚風蛋糕"];
  const defaultCakeBody=selectedProduct?.ingredients?.find(x=>cakeBodyOptions.includes(x))||"";
  const chosenCakeBody=cakeBody||defaultCakeBody;
  const hasCakeBodyChoice=selectedProduct&&!selectedProduct.custom&&! ["fruit-basque","lemon-cake","baileys-tiramisu"].includes(selectedProduct.id);
  const strawberryExtraPrice=["2d-cake"].includes(selectedProduct?.id)?({"6 吋":100,"8 吋":150}[cakeSize]||0):0;
  const selectedBasePrice=selectedProduct?.sizes?.find(x=>x.label===cakeSize)?.price||0;
  const includedPlateForkGroups=({"4 吋":1,"5 吋":1,"6 吋":1,"7 吋":2,"8 吋":2,"10 吋":3})[cakeSize];
  useEffect(()=>{fetch("/api/settings").then(r=>r.json()).then(d=>setSettings({...defaultSettings,...d})).catch(()=>{});},[]);
  useEffect(()=>{let cancelled=false;fetch("/api/admin/settings",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(d=>{if(!cancelled&&d?.popupAnnouncement)setPopupNotice(d.popupAnnouncement)}).catch(()=>{});return ()=>{cancelled=true;};},[]);
  function chooseDate(key){setSelected(key);setOpen(true);setMessage("");setOrderId("")}
  function chooseProduct(id){setProductId(id);if(id==="baileys-tiramisu"&&selected<tiramisuEarliestDate())setSelected("");document.querySelector("#calendar")?.scrollIntoView({behavior:"smooth"})}
  async function submit(e){e.preventDefault();if(productId==="baileys-tiramisu"&&selected<tiramisuEarliestDate()){setMessage("貝禮詩提拉米蘇需提前5天預訂，請重新選擇取貨日期。");return;}const form=e.currentTarget;setSending(true);setMessage("");setOrderId("");const data=Object.fromEntries(new FormData(form).entries());try{const r=await fetch("/api/order",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...data,product:selectedProduct?.name||data.product,date:selected,paymentMethod:"bank",cakeBody:hasCakeBodyChoice?chosenCakeBody:"",extraStrawberry:strawberryExtraPrice>0&&extraStrawberry,plateForkQuantity})});const result=await r.json().catch(()=>({}));if(!r.ok)throw new Error(result.error||(r.status>=500?"系統暫時無法建立訂單，請洽官方 LINE 協助。":"訂單資料未通過驗證，請確認填寫內容。"));setOrderId(result.orderId||"");form.reset();setProductId("");setCakeSize("");setCakeBody("");setExtraStrawberry(false);setPlateForkQuantity(0)}catch(err){setMessage(err instanceof TypeError?"網路連線異常，請確認連線後重試；重送前請先向店家確認是否已收到訂單。":err instanceof Error?err.message:"訂單送出失敗，請洽官方 LINE 協助。") }finally{setSending(false)}}

  return <>
    <header><a className="brand brand-text" href="#top"><span className="brand-title">✿ 初甜趣</span><span className="brand-subtitle">HANDMADE DESSERT · SINCE 2024</span></a><nav><a href="#calendar">可訂日期</a><a href="#products">商品</a><a href="#custom">客製蛋糕</a><a href="#about">品牌故事</a><a href="#contact">聯絡我們</a></nav></header>
    <main id="top">
      {settings.announcement&&<div className="announcement">📢 {settings.announcement}</div>}
      <section className="hero hero-photo"><div className="hero-copy"><p className="eyebrow">CHUTIAN BAKE · KAOHSIUNG</p><h1><span>每一口，</span><br/><span className="hero-title-line2">都是手作的溫度</span></h1><p className="lead">動物性鮮奶油、新鮮水果、日本進口麵粉與減糖配方。</p><a className="primary" href="#products">瀏覽商品 →</a><p className="note">奶油不甜膩，是客人最常給初甜趣的回饋。</p></div><div className="hero-fixed-photo"><img src="/products/fruit-season.jpeg" alt="水果季蛋糕"/></div></section>

      <section id="calendar" className="section calendar-section"><p className="eyebrow">AVAILABLE DATES</p><h2>選擇取貨日期</h2><Calendar monthNavigation={<CalendarMonthNavigation months={months} activeMonth={activeMonth} onChange={setMonthKey}/>} year={activeMonth.year} month={activeMonth.month} settings={settings} selected={selected} onSelect={chooseDate} tiramisu={productId==="baileys-tiramisu"}/>{productId==="baileys-tiramisu"&&<p className="hint">貝禮詩提拉米蘇需提前5天預訂，最早可預訂日期：{tiramisuEarliestDate()}（仍須為可接單日期）。 <button type="button" onClick={()=>setProductId("")}>查看所有蛋糕可訂日期</button></p>}<div className="legend"><span><i className="dot open"/>可預訂</span><span><i className="dot limited"/>剩少量</span><span><i className="dot closed"/>已滿單</span></div><p className="hint">點選可預訂日期填寫訂購資料；灰色日期無法選擇。當日訂單皆視為急單；每日晚上 8:00 後，隔日訂單也視為急單，請先洽官方 LINE 詢問。</p>{settings.lineUrl&&<a className="product-action" href={settings.lineUrl} target="_blank" rel="noreferrer">LINE 詢問急單 →</a>}</section>

      <section className="features">{[["♨","動物性鮮奶油","不使用植物性鮮奶油"],["♧","嚴選食材","新鮮水果與日本進口麵粉"],["♢","減糖配方","保留食材原本的香氣"],["♡","小量手作","依訂單製作每一顆蛋糕"]].map(x=><article key={x[1]}><b>{x[0]}</b><h3>{x[1]}</h3><p>{x[2]}</p></article>)}</section>

      <section id="products" className="section products"><p className="eyebrow">OUR DESSERTS</p><h2>商品一覽</h2><p>商品卡呈現照片、尺寸、價格與實際內容物。</p><div className="product-grid product-grid-photo">{PRODUCTS.filter(p=>!p.custom).map(p=><ProductCard key={p.id} p={p} onChoose={chooseProduct}/>)}</div></section>

      <section id="custom" className="section custom-section"><p className="eyebrow">CUSTOM CAKES</p><h2>客製公仔蛋糕</h2><p>公仔、道具與主題細節皆透過官方 LINE 討論。</p><div className="custom-gallery">{PRODUCTS.find(p=>p.custom).gallery.map((src,i)=><img src={src} alt={`初甜趣客製公仔蛋糕作品 ${i+1}`} key={src}/>)}</div><div className="custom-info"><div><h3>含公仔／道具</h3><p>6 吋｜NT$1,250 起</p><p>8 吋｜NT$1,550 起</p></div><div><h3>公仔自備</h3><p>6 吋｜NT$880</p><p>8 吋｜NT$1,280</p></div><div className="custom-notice"><strong>客製道具需提前 14～30 個工作天預訂</strong><p>造型、配色、文字與報價請先透過官方 LINE 確認。</p></div></div>{settings.lineUrl&&<a className="primary" href={settings.lineUrl} target="_blank" rel="noreferrer">加入 LINE 討論主題 →</a>}</section>

      <section id="about" className="about"><div className="logo-mark brand-text about-brand"><span className="brand-title">✿ 初甜趣</span><span className="brand-subtitle">HANDMADE DESSERT · SINCE 2026</span></div><div><p className="eyebrow">ABOUT CHUTIAN</p><h2>奶油不甜膩，<br/>是我們的招牌。</h2><p>客人常說：「甜而不膩」、「奶油很綿密」、「奶香很濃郁」、「蛋糕體濕潤」。</p><p>初甜趣堅持使用動物性鮮奶油、不使用植物性鮮奶油，搭配新鮮水果、日本進口麵粉、嚴選茶粉與天然食材，以減糖配方完成每一份甜點。</p></div></section>

      <section className="section faq" id="faq"><p className="eyebrow">ORDER INFORMATION</p><h2>訂購與取貨</h2><div className="faq-grid"><details><summary>取貨方式</summary><p>門市自取為主，如有配送需求，可協助安排 Lalamove，運費由顧客自行負擔。</p></details><details><summary>送出表單就代表訂單成立嗎？</summary><p>送出訂單後，請加入 LINE 客服提供訂單編號、上傳付款截圖，經店家確認後訂單才會成立。</p></details><details><summary>客製蛋糕多久前預訂？</summary><p>客製道具需至少提前 14～30 個工作天預訂，並先透過官方 LINE 討論主題、造型與報價。</p></details><details><summary>付款方式</summary><p>銀行轉帳匯款</p></details><details><summary>訂購流程</summary><p>Step 1　填寫訂購資料並送出訂單<br/>Step 2　加入官方 LINE 客服<br/>Step 3　傳送訂單編號完成綁定<br/>Step 4　上傳匯款資訊（截圖），待店家確認後訂單成立</p></details></div></section>

      <section id="contact" className="contact"><p className="eyebrow">CONTACT US</p><h2>把重要的日子，<br/>交給甜甜的我們。</h2><p><a href="tel:0976172288">0976-172-288</a>　高雄市鳳山區經武路353之1號</p><p className="service-hours">客服回覆時間：{settings.serviceHours}</p><p className="delivery-note">門市自取｜可協助安排 Lalamove，運費由顧客負擔</p><ContactActions settings={settings}/></section>
    </main>
    <footer><div className="brand-text footer-brand"><span className="brand-title">✿ 初甜趣</span><span className="brand-subtitle">HANDMADE DESSERT · SINCE 2026</span></div><small>© 2026 Chutian Bake. All Rights Reserved.</small></footer>
    {settings.lineUrl&&<a className="line-float" href={settings.lineUrl} target="_blank" rel="noreferrer">LINE 客服</a>}
    <ImportantAnnouncement notice={popupNotice} bookingOpen={open}/>

    {open&&<div className="modal" onMouseDown={e=>{if(e.target===e.currentTarget)setOpen(false)}}><div className="dialog"><button className="x" onClick={()=>setOpen(false)}>×</button>{orderId?<div className="order-success"><p className="success-icon">✓</p><p className="eyebrow">ORDER RECEIVED</p><h2>訂單已送出</h2><p>您的訂單資料已收到，請完成以下步驟。</p><div className="order-number"><span>訂單編號</span><strong>{orderId}</strong></div><div className="success-steps"><p><b>1.</b> 點下方按鈕前往 LINE</p><p><b>2.</b> LINE 會自動帶入訂單編號，請按「傳送」完成綁定</p><p><b>3.</b> 綁定成功後直接上傳匯款截圖</p><p><b>4.</b> 經店家確認款項後，訂單才正式成立</p></div><div className="success-reminder"><b>提醒您</b><br/>不需要自己輸入訂單編號；進入 LINE 後只要把已帶入的訂單編號傳送出去即可。</div>{settings.lineUrl&&<a className="line-success" href={(()=>{const m=settings.lineUrl.match(/@[A-Za-z0-9._-]+/);return m?`https://line.me/R/oaMessage/${encodeURIComponent(m[0])}/?${encodeURIComponent(orderId)}`:settings.lineUrl})()} target="_blank" rel="noreferrer">前往 LINE 綁定此訂單 →</a>}</div>:<><p className="eyebrow">ORDER FORM</p><h2>填寫訂購資料</h2><p className="selected-date">取貨日期：{selected}</p><form onSubmit={submit}>
      <label>訂購品項<select name="product" value={productId} onChange={e=>{setProductId(e.target.value);setCakeSize("");setCakeBody("");setExtraStrawberry(false)}} required><option value="">請選擇</option>{PRODUCTS.filter(p=>!p.custom&&!p.seasonalUnavailable).map(p=><option key={p.id} value={p.id} disabled={p.id==="baileys-tiramisu"&&selected<tiramisuEarliestDate()}>{p.name}{p.id==="baileys-tiramisu"?"（需提前5天預訂）":""}</option>)}</select></label>
      {selectedProduct&&<OrderProductPreview key={selectedProduct.id} product={selectedProduct} size={cakeSize}/>}
      {selected<tiramisuEarliestDate()&&<p className="hint">貝禮詩提拉米蘇需提前5天預訂，請選擇 {tiramisuEarliestDate()} 或之後的可接單日期。</p>}
      <div className="two"><label>尺寸<select name="size" required value={cakeSize} onChange={e=>{setCakeSize(e.target.value);setExtraStrawberry(false)}}><option value="">請選擇</option>{selectedProduct?.sizes.map(s=><option key={s.label} value={s.label}>{s.label}｜{money(s.price)}{s.suffix?` ${s.suffix}`:""}</option>)}</select></label><label>取貨時間<select name="pickupTime" required><option value="">請選擇</option>{PICKUP_TIMES.map(t=><option key={t} value={t}>{t}</option>)}</select></label></div>
      {hasCakeBodyChoice&&<label>蛋糕體口味<select name="cakeBody" value={chosenCakeBody} onChange={e=>setCakeBody(e.target.value)} required><option value="">請選擇蛋糕體</option>{cakeBodyOptions.map(flavor=><option key={flavor} value={flavor}>{flavor}</option>)}</select></label>}
      {["2d-cake"].includes(selectedProduct?.id)&&strawberryExtraPrice>0&&<label className="agree"><input type="checkbox" checked={extraStrawberry} onChange={e=>setExtraStrawberry(e.target.checked)}/>內餡加購｜新鮮草莓 +{money(strawberryExtraPrice)}（增加蛋糕內餡的草莓，非表面裝飾）</label>}
      {selectedBasePrice>0&&<>
        <div aria-live="polite" style={{background:"var(--milk)",border:"1px solid var(--line)",borderRadius:8,padding:"12px 15px",color:"var(--coffee)",fontSize:14,lineHeight:1.7}}>
          <strong style={{display:"block",marginBottom:4}}>蛋糕已附贈</strong>
          <div>・{includedPlateForkGroups?`叉盤 ${includedPlateForkGroups} 組（${includedPlateForkGroups*5} 人份）`:"叉盤附贈數量請洽門市確認"}</div>
          <div>・基本款生日蠟燭 1 份（單支或數字款）</div>
          <div style={{borderTop:"1px solid var(--line)",marginTop:8,paddingTop:7,fontSize:12,color:"#806b60"}}>另有特殊造型蠟燭，可於門市選購。</div>
        </div>
        <div role="group" aria-labelledby="plate-fork-label" style={{display:"grid",gap:8}}>
          <span id="plate-fork-label">叉盤加購（每組 {money(WEBSITE_PLATE_FORK_PRICE)}／5 人份）</span>
          <div style={{display:"grid",gridTemplateColumns:"52px minmax(0,1fr) 52px",alignItems:"center",gap:8}}>
            <button type="button" aria-label="減少叉盤加購數量" disabled={plateForkQuantity===0} onClick={()=>setPlateForkQuantity(q=>Math.max(0,q-1))} style={{width:"100%",height:48,padding:0,border:"1px solid var(--line)",borderRadius:6,background:"var(--milk)",color:"var(--coffee)",fontSize:24,touchAction:"manipulation",opacity:plateForkQuantity===0?0.45:1}}>−</button>
            <output aria-live="polite" aria-label="叉盤加購組數" style={{display:"grid",placeItems:"center",height:48,border:"1px solid var(--line)",background:"white",borderRadius:6,fontSize:18,fontWeight:600}}>{plateForkQuantity}</output>
            <button type="button" aria-label="增加叉盤加購數量" disabled={plateForkQuantity>=WEBSITE_PLATE_FORK_MAX} onClick={()=>setPlateForkQuantity(q=>Math.min(WEBSITE_PLATE_FORK_MAX,q+1))} style={{width:"100%",height:48,padding:0,border:"1px solid var(--line)",borderRadius:6,background:"var(--milk)",color:"var(--coffee)",fontSize:24,touchAction:"manipulation",opacity:plateForkQuantity>=WEBSITE_PLATE_FORK_MAX?0.45:1}}>+</button>
          </div>
          <input name="plateForkQuantity" type="hidden" value={plateForkQuantity}/>
          <span style={{fontSize:12,color:"#806b60"}}>{includedPlateForkGroups?`含附贈共 ${includedPlateForkGroups+plateForkQuantity} 組（${(includedPlateForkGroups+plateForkQuantity)*5} 人份）`:"每組 5 人份，僅計算額外加購數量。"}{plateForkQuantity===0&&"・不需額外加購"}</span>
        </div>
        <div className="payment-summary"><span>蛋糕及加購總金額</span><strong>{money(selectedBasePrice+(extraStrawberry?strawberryExtraPrice:0)+plateForkQuantity*WEBSITE_PLATE_FORK_PRICE)}</strong></div>
      </>}
      <input type="hidden" name="productName" value={selectedProduct?.name||""}/>
      <div className="two"><label>用途<select name="occasion"><option>生日</option><option>彌月</option><option>節慶</option><option>公司活動</option><option>其他</option></select></label></div>
      <div className="two"><label>姓名<input name="name" required/></label><label>電話<input name="phone" inputMode="tel" required/></label></div><label>LINE 顯示名稱<input name="lineName" placeholder="方便店家核對聯絡"/></label>
      <div className="payment-summary"><span>付款方式</span><strong>銀行轉帳匯款</strong></div>
      <div className="bank-card"><h3>銀行匯款資訊</h3><p><b>銀行：</b>{settings.bankName}</p><p><b>代碼：</b>{settings.bankCode}</p><p><b>帳號：</b>{settings.bankAccount}</p><button type="button" className="copy-bank" onClick={()=>navigator.clipboard?.writeText(settings.bankAccount)}>複製帳號</button><small>送出訂單後，請加入 LINE 客服並提供訂單編號、上傳付款截圖；經店家確認後訂單才會成立。</small></div>
      <label>蛋糕文字／蠟燭／盤叉／其他備註<textarea name="note" rows="4"/></label><label className="agree"><input type="checkbox" required/>我了解送出後仍須由店家確認，才算正式成立訂單。</label>{message&&<div className="form-error">{message}</div>}<button className="primary submit" disabled={sending||tiramisuTooSoon}>{sending?"傳送中…":"送出訂單"}</button>
    </form></>}</div></div>}
  </>
}
