// Shared, deterministic validation/pricing for staff-only preorders.
import productPrices from "./product-prices.json";
import productIngredients from "./product-ingredients.json";

const hidden = new Set(["草莓香緹", "夏日芒果", "草莓花園"]);
const first = ["草莓聖誕樹", "草莓裸蛋糕", "草莓新鮮香緹", "草莓難哄", "草莓瀑布"];
export const staffProducts = [...first, ...Object.keys(productPrices).filter(n=>!first.includes(n))].filter(n=>!hidden.has(n)&&Object.hasOwn(productPrices,n));
export const staffSizes = product => staffProducts.includes(product) ? Object.keys(productPrices[product]) : [];
export const staffCakeBodies = ["原味戚風蛋糕", "巧克力戚風蛋糕", "焙茶戚風蛋糕"];
const noBody = ["水果焦香巴斯克（水果依季節搭配）", "老奶奶檸檬糖霜蛋糕", "貝禮詩提拉米蘇"];
export const staffNeedsBody = product => !noBody.includes(product);
export const staffDefaultBody = product => (productIngredients[product]||[]).find(x=>staffCakeBodies.includes(x)) || "";
export const staffIngredients = (product,body) => (productIngredients[product]||[]).filter(x=>!body||![...staffCakeBodies,"可可戚風蛋糕","原味蛋糕"].includes(x));
export const staffPickupTimes = Array.from({length:13},(_,i)=>`${14+Math.floor(i/2)}:${i%2?"30":"00"}`);
export const staffStrawberryPrice = (product,size) => product==="二次元蛋糕" ? ({"6 吋":100,"8 吋":150}[size]||0) : 0;
export const staffAddons = products => (products||[]).filter(p=>p.active!==false&&p.category==="加購"&&Number.isSafeInteger(Number(p.price))&&Number(p.price)>=0);
export function staffQuote(d, products) {
  if(!staffSizes(d.product).includes(d.size)) throw new Error("請選擇有效的商品及尺寸。");
  const basePrice=productPrices[d.product][d.size];
  const extraStrawberryPrice=d.extraStrawberry===true?staffStrawberryPrice(d.product,d.size):0;
  if(d.extraStrawberry===true&&!extraStrawberryPrice) throw new Error("此商品不適用草莓內餡加購。");
  const available=new Map(staffAddons(products).map(p=>[p.id,p]));
  const quantities=d.addonQuantities||{};
  if(typeof quantities!=="object"||Array.isArray(quantities)) throw new Error("加購格式錯誤。");
  const addons=[];
  for(const [id,value] of Object.entries(quantities)) {
    const q=Number(value);
    if(!Number.isSafeInteger(q)||q<0||q>99) throw new Error("加購數量請輸入 0～99 的整數。");
    if(!q)continue;
    const item=available.get(id);
    if(!item)throw new Error("加購品項已變更，請重新整理營收後再開單。");
    addons.push({id,name:item.name,unitPrice:Number(item.price),quantity:q});
  }
  const addonsAmount=addons.reduce((s,a)=>s+a.unitPrice*a.quantity,0);
  const totalAmount=basePrice+extraStrawberryPrice+addonsAmount;
  if(!Number.isSafeInteger(totalAmount)||totalAmount<=0)throw new Error("訂單金額無效。");
  return {basePrice,extraStrawberryPrice,addons,addonsAmount,totalAmount};
}
export function staffDate(now=new Date()) {
  const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"}).formatToParts(now).map(x=>[x.type,x.value]));
  return {today:`${p.year}-${p.month}-${p.day}`,hour:Number(p.hour)};
}
function plusDays(date,n){const d=new Date(`${date}T00:00:00Z`);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export function staffWarnings(d,settings,now=new Date()) {
  const {today,hour}=staffDate(now);const warnings=[];
  if(d.date===today)warnings.push("今日急單");
  if(hour>=20&&d.date===plusDays(today,1))warnings.push("隔日急單");
  if((settings?.closedDates||[]).includes(d.date))warnings.push("此日已標記滿單");
  if(d.product==="貝禮詩提拉米蘇"&&d.date<plusDays(today,5))warnings.push("貝禮詩提拉米蘇未滿提前5天");
  return warnings;
}
export function buildStaffOrder(d,products,settings,now=new Date()){
  const text=(v,max)=>String(v??"").trim().slice(0,max);
  const name=text(d.name,80),phone=text(d.phone,40),date=text(d.date,10),pickupTime=text(d.pickupTime,5);
  if(!name||!/^09\d{8}$/.test(phone.replace(/[\s-]/g,"")))throw new Error("請填寫姓名與有效的台灣手機號碼。");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date<staffDate(now).today)throw new Error("請選擇今天或之後的有效取貨日期。");
  if(!staffPickupTimes.includes(pickupTime))throw new Error("請選擇 14:00～20:00 的取貨時間。");
  const q=staffQuote(d,products);
  if(d.expectedTotal!==q.totalAmount)throw new Error("商品價格已變更，請重新整理營收並核對金額。");
  const cakeBody=staffNeedsBody(d.product)?text(d.cakeBody,40):"";
  if(staffNeedsBody(d.product)&&!staffCakeBodies.includes(cakeBody))throw new Error("請選擇蛋糕體口味。");
  const warnings=staffWarnings({...d,date},settings,now);
  if(warnings.length&&d.override!==true)throw new Error(`${warnings.join("、")}，請先確認店家可接單。`);
  if(!["待付款","已付訂金","已付款"].includes(d.status))throw new Error("請確認付款狀態。");
  const depositAmount=d.status==="已付訂金"?Number(d.depositAmount):0;
  if(d.status==="已付訂金"&&(!["string","number"].includes(typeof d.depositAmount)||!/^\d+$/.test(String(d.depositAmount))||!Number.isSafeInteger(depositAmount)||depositAmount<=0||depositAmount>=q.totalAmount))throw new Error("訂金須為大於 0 且小於訂單總額的整數；全額收款請選已付款。");
  if(!["cash","bank"].includes(d.paymentMethod))throw new Error("請選擇付款方式。");
  const time=now.toISOString();
  return {source:"onsite",name,phone:phone.replace(/[\s-]/g,""),date,pickupTime,product:d.product,size:d.size,cakeBody,
    filling:staffIngredients(d.product,cakeBody).join("、"),extraStrawberry:q.extraStrawberryPrice>0,extraStrawberryPrice:q.extraStrawberryPrice,
    basePrice:q.basePrice,addons:q.addons,addonsAmount:q.addonsAmount,totalAmount:q.totalAmount,
    otherAddons:q.addons.map(a=>`${a.name} × ${a.quantity}（$${a.unitPrice*a.quantity}）`).join("、"),
    note:text(d.note,1000),occasion:text(d.occasion,80),lineName:"",paymentMethod:d.paymentMethod,paymentLabel:d.paymentMethod==="cash"?"門市現金付款":"銀行轉帳匯款",
    status:d.status==="已付訂金"?"待付款":d.status,createdAt:time,updatedAt:time,...(depositAmount>0?{depositAmount,depositReceivedAt:time}:{}),...(d.status==="已付款"?{paymentConfirmedAt:time}:{})};
}
