const PRICE_TABLE = [
  ["草莓聖誕樹",{"6 吋":1480}],
  ["草莓裸蛋糕",{"5 吋":980,"7 吋":1680}],
  ["水果焦香巴斯克（水果依季節搭配）", {"6 吋":780}],
  ["水果季（水果依季節搭配）", {"4 吋":680,"6 吋":850,"8 吋":1250}],
  ["藍莓森林", {"4 吋":580,"6 吋":780,"8 吋":1180}],
  ["夏日芒果", {"4 吋":680,"6 吋":850,"8 吋":1250}],
  ["聖安娜焙茶", {"6 吋":850,"8 吋":1250}],
  ["二次元蛋糕", {"6 吋":880,"8 吋":1280}],
  ["老奶奶檸檬糖霜蛋糕", {"6 吋":380}],
  ["芋泥小花", {"4 吋":580,"6 吋":780,"8 吋":1180,"10 吋":1780,"12 吋":2100}],
  ["綠葡萄難哄", {"4 吋":580,"6 吋":780,"8 吋":1180}],
  ["綠葡萄小清新", {"4 吋":580,"6 吋":780,"8 吋":1180,"10 吋":1780}],
  ["操灰搭", {"4 吋":680,"6 吋":980,"8 吋":1280}],
  ["藍莓巧克力難哄（水果依季節搭配）", {"4 吋":680,"6 吋":980,"8 吋":1280}],
  ["蜜柑伯爵奶凍焙茶", {"4 吋":580,"6 吋":780,"8 吋":1180}],
  ["黑櫻桃巧克力裸蛋糕", {"4 吋":680,"6 吋":850,"8 吋":1250}],
  ["甘納許淋面巧克力", {"4 吋":680,"6 吋":850,"8 吋":1280}],
  ["水果裸蛋糕（水果依季節搭配）", {"5 吋":798,"7 吋":1288}],
  ["綠葡萄裸蛋糕", {"5 吋":798,"7 吋":1280}],
  ["草莓花園", {"6 吋":980,"8 吋":1380}],
  ["草莓瀑布", {"6 吋":1250,"8 吋":1680}],
  ["草莓難哄", {"4 吋":680,"6 吋":880,"8 吋":1280}],
  ["草莓新鮮香緹", {"6 吋":880,"8 吋":1330}],
  ["草莓香緹", {"6 吋":780,"8 吋":1180}],
];

function normalizeSize(size) {
  return String(size || "").replace(/\s+/g, " ").trim();
}

export function getOrderAmount(order) {
  const explicit = [order?.totalAmount, order?.total, order?.amount].map(Number).find(v=>Number.isFinite(v)&&v>0) || 0;
  if (explicit > 0) return explicit;
  const name = String(order?.product || "").trim();
  const row = PRICE_TABLE.find(([product]) => product === name);
  if (!row) return 0;
  const size = normalizeSize(order?.size);
  const extra = ["草莓香緹", "二次元蛋糕"].includes(name) && order?.extraStrawberry === true ? ({"6 吋":100,"8 吋":150}[size] || 0) : 0;
  if (!row[1][size] || ["otherAddons","extrasText","addOnsText","addonsText"].some(k=>String(order[k]||"").trim() && String(order[k]).trim()!=="無")) return 0;
  return Number(row[1][size]) + (Number(order.extraStrawberryPrice)||extra);
}

function taipeiDate(value) {
  if (!value) return "";
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Taipei",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(value));
    const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${map.year}-${map.month}-${map.day}`;
  } catch {
    return "";
  }
}

// A deposit is a separate receipt, not an additional order. Existing orders keep the old calculation.
export function orderDeposit(order) {
  const value=Number(order?.depositAmount||0),total=Number(order?.totalAmount||0);
  return order?.source==="onsite"&&Number.isSafeInteger(value)&&value>0&&Number.isSafeInteger(total)&&value<total&&order.depositReceivedAt?value:0;
}
export function paymentDisplayStatus(order) {
  return order?.status==="待付款"&&orderDeposit(order)>0?"已付訂金":order?.status;
}
export function summarizeWebsiteMonth(orders, month, overrides = {}) {
  const dayMap = new Map(), orderIds=new Set(), unpriced=[];
  let revenue=0;
  function add(order, paidAt, amount, paymentPart) {
    const date=taipeiDate(paidAt);
    if(!date.startsWith(`${month}-`))return;
    if(amount<=0)unpriced.push(order.orderId);
    revenue+=Math.max(0,amount);
    orderIds.add(order.orderId);
    if(!dayMap.has(date))dayMap.set(date,{date,revenue:0,count:0,orders:[]});
    const day=dayMap.get(date);
    day.revenue+=Math.max(0,amount);
    if(!day.orders.some(o=>o.orderId===order.orderId))day.count++;
    day.orders.push({orderId:order.orderId,source:order.source||"website",name:order.name||"",product:order.product||"",size:order.size||"",amount:Math.max(0,amount),paidAt,paymentPart,pickupDate:order.date||"",pickupTime:order.pickupTime||""});
  }
  for(const order of orders||[]) {
    if(order.status!=="待付款"&&order.status!=="已付款")continue;
    const deposit=orderDeposit(order);
    if(deposit)add(order,order.depositReceivedAt,deposit,"訂金");
    if(order.status==="已付款") {
      const total=deposit?Number(order.totalAmount):(Number(overrides[order.orderId])||getOrderAmount(order));
      add(order,order.paymentConfirmedAt||order.updatedAt||order.createdAt,total-deposit,deposit?"尾款":"全額");
    }
  }
  return {revenue,count:orderIds.size,unpriced,days:[...dayMap.values()].sort((a,b)=>a.date.localeCompare(b.date))};
}
