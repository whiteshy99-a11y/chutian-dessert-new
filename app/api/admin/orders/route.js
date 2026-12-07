import { NextResponse } from "next/server";
import { getOrders, getOrder, nextOrderId, redis } from "../../../../lib/orders";
import { getSettings } from "../../../../lib/settings";
import { getOnsiteProducts } from "../../../../lib/onsite-sales";
import { buildStaffOrder, staffDate } from "../../../../lib/onsite-order";
import { PRINT_STATE_KEY } from "../../../../lib/order-print-state";

export async function POST(req) {
  const { password, action, draft, requestId } = await req.json();
  if (!process.env.ADMIN_PASSWORD || password !== process.env.ADMIN_PASSWORD) {
    return NextResponse.json({ error: "後台密碼錯誤。" }, { status: 401 });
  }
  try {
    if (action === "createOnsite") {
      if (!/^[a-f0-9-]{36}$/i.test(String(requestId || "")) || !draft || typeof draft !== "object") return NextResponse.json({error:"開單資料格式不正確。"},{status:400});
      const requestKey = `chutian:onsite-order-request:${requestId}`;
      const previous = await redis(["get", requestKey]);
      if (!previous || previous.error) throw new Error("訂單資料庫未連線");
      if (previous.result) {
        const existing = await getOrder(previous.result);
        if (!existing) return NextResponse.json({error:"此開單已處理，但訂單已不存在。請重新讀取訂單。"},{status:409});
        return NextResponse.json({order:existing,replayed:true});
      }
      const now = new Date();
      const [products, settings] = await Promise.all([getOnsiteProducts(staffDate(now).today.slice(0,7)),getSettings()]);
      let order;
      try { order = buildStaffOrder(draft,products,settings,now); }
      catch(e) { return NextResponse.json({error:e.message},{status:400}); }
      order.orderId = await nextOrderId();
      // Atomic indexing and idempotency. A retry never creates an additional order.
      const script = `local existing = redis.call('GET', KEYS[1])
if existing then return existing end
if redis.call('EXISTS', KEYS[2]) == 1 then return redis.error_reply('order id collision') end
local kind = redis.call('TYPE', KEYS[3]).ok
if kind ~= 'none' and kind ~= 'list' then return redis.error_reply('invalid order index') end
redis.call('SET', KEYS[2], ARGV[1])
redis.call('LPUSH', KEYS[3], ARGV[2])
redis.call('LTRIM', KEYS[3], 0, 999)
redis.call('SET', KEYS[1], ARGV[2], 'EX', 2592000)
return ARGV[2]`;
      const saved = await redis(["eval",script,"3",requestKey,`chutian:order:${order.orderId}`,"chutian:orders",JSON.stringify(order),order.orderId]);
      if (saved?.error || !/^CT\d{12,14}$/.test(String(saved?.result||""))) throw new Error("訂單儲存未確認");
      const actual = saved.result===order.orderId ? order : await getOrder(saved.result);
      if (!actual) throw new Error("訂單讀取未確認");
      return NextResponse.json({order:actual,replayed:saved.result!==order.orderId});
    }
    const orders = await getOrders();
    const records = new Map();
    // 分批讀取，避免大量訂單造成單次 Redis 指令過大；讀取失敗不得誤顯示未列印。
    for (let i = 0; i < orders.length; i += 100) {
      const ids = orders.slice(i, i + 100).map(o => o.orderId);
      const result = await redis(["hmget", PRINT_STATE_KEY, ...ids]);
      if (!Array.isArray(result?.result) || result.result.length !== ids.length) throw new Error("列印紀錄讀取失敗");
      result.result.forEach((raw, idx) => { if (raw != null) records.set(ids[idx], typeof raw === "string" ? JSON.parse(raw) : raw); });
    }
    return NextResponse.json({ orders: orders.map(o => ({...o, printRecord:records.get(o.orderId) || null})) });
  } catch {
    return NextResponse.json({ error: action === "createOnsite" ? "現場開單結果未確認，請使用同一筆重試確認。" : "訂單讀取失敗，請確認 Upstash Redis 已完成設定。" }, { status: 500 });
  }
}
