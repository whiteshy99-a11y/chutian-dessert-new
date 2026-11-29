import { NextResponse } from "next/server";
import { getOrders, redis } from "../../../../lib/orders";
import {
  clientMonthData, getExtraProducts, rememberExtras, saveExtraProducts,
  getOnsiteMonth,
  getOnsiteProducts,
  saveDailyOnsiteSales,
  saveOnsiteProducts,
  summarizeOnsiteMonth,
} from "../../../../lib/onsite-sales";
import { summarizeWebsiteMonth } from "../../../../lib/order-revenue";

function authorized(password) {
  return Boolean(process.env.ADMIN_PASSWORD) && password === process.env.ADMIN_PASSWORD;
}

function currentMonth() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${map.year}-${map.month}`;
}

async function payload(month) {
  const selectedMonth = /^\d{4}-\d{2}$/.test(String(month || "")) ? month : currentMonth();
  const products = await getOnsiteProducts();
  const [monthData, orders] = await Promise.all([getOnsiteMonth(selectedMonth, products), getOrders()]);
  const onsiteSummary = summarizeOnsiteMonth(monthData, products);
  const raw = await redis(["get", "chutian:revenue-overrides:v1"]);
  const overrides = raw?.result ? JSON.parse(raw.result) : {};
  const websiteSummary = summarizeWebsiteMonth(orders, selectedMonth, overrides);
  const clientData = clientMonthData(monthData);
  return {
    month: selectedMonth,
    products,
    extraProducts: await getExtraProducts(monthData),
    ...clientData,
    onsiteSummary,
    websiteSummary,
    totalRevenue: onsiteSummary.revenue + websiteSummary.revenue,
  };
}

export async function POST(req) {
  try {
    const body = await req.json();
    if (!authorized(body.password)) {
      return NextResponse.json({ error: "後台密碼錯誤。" }, { status: 401 });
    }
    const action = String(body.action || "load");
    if (action === "saveProducts") await saveOnsiteProducts(body.products || []);
    if (action === "saveExtraProducts") await saveExtraProducts(body.products || []);
    if (action === "saveRevenueAmount") {
      const amount=Number(body.amount);
      const order=(await getOrders()).find(o=>o.orderId===body.orderId && o.status==="已付款");
      if (!order || !Number.isFinite(amount) || amount<=0) throw new Error("請輸入有效的已付款訂單金額");
      const raw=await redis(["get","chutian:revenue-overrides:v1"]);
      const overrides=raw?.result?JSON.parse(raw.result):{};
      overrides[order.orderId]=amount;
      if (!await redis(["set","chutian:revenue-overrides:v1",JSON.stringify(overrides)])) throw new Error("金額儲存失敗");
    }
    if (action === "saveDaily") {
      const previous=await getOnsiteMonth(String(body.date).slice(0,7));
      await saveDailyOnsiteSales(String(body.date || ""), body.quantities || {}, body.extras || []);
      await rememberExtras(body.extras || [],previous);
    }
    return NextResponse.json(await payload(body.month));
  } catch (error) {
    return NextResponse.json({ error: error?.message || "現場銷售資料處理失敗。" }, { status: 500 });
  }
}
