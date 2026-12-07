import { NextResponse } from "next/server";
import { nextOrderId, saveOrder, redis } from "../../../lib/orders";
import productPrices from "../../../lib/product-prices.json";
import { orderLineDetails } from "../../../lib/order-line-message";
import { websitePlateFork } from "../../../lib/website-addons";

function clean(value) {
  return String(value || "").replace(/\s+/g, "").trim();
}

async function getLineAdminUserId() {
  const direct = clean(process.env.LINE_ADMIN_USER_ID);
  if (direct) return direct;
  try {
    const result = await redis(["get", "chutian:line-admin-user-id"]);
    return String(result?.result || "").trim();
  } catch {
    return "";
  }
}

async function pushAdminLine({ token, to, text }) {
  if (!token || !to) {
    return {
      sent: false,
      reason: !token
        ? "LINE_CHANNEL_ACCESS_TOKEN 尚未設定"
        : "LINE_ADMIN_USER_ID 尚未設定",
    };
  }

  try {
    const response = await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        to,
        messages: [{ type: "text", text }],
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      const detail = await response.text();
      console.error("LINE admin push failed", response.status, detail);
      return { sent: false, reason: `LINE API ${response.status}` };
    }

    return { sent: true, reason: "" };
  } catch (error) {
    console.error("LINE admin push error", error);
    return { sent: false, reason: "LINE API 連線失敗" };
  }
}

export async function POST(req) {
  try {
    const data = await req.json();
    const required = ["date", "product", "size", "pickupTime", "name", "phone"];

    for (const key of required) {
      if (!String(data[key] || "").trim()) {
        return NextResponse.json(
          { error: "請完整填寫所有必填欄位。" },
          { status: 400 },
        );
      }
    }

    const now = new Date();
    const taipeiParts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hour12: false, hourCycle: "h23",
      }).formatToParts(now).filter(part => part.type !== "literal").map(part => [part.type, part.value]),
    );
    const taipeiToday = `${taipeiParts.year}-${taipeiParts.month}-${taipeiParts.day}`;
    const tomorrowDate = new Date(`${taipeiToday}T00:00:00+08:00`);
    tomorrowDate.setUTCDate(tomorrowDate.getUTCDate() + 1);
    const taipeiTomorrow = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(tomorrowDate);
    const requestedDate = String(data.date || "").trim();

    if (requestedDate === taipeiToday) {
      return NextResponse.json({ error: "當日訂單視為急單，請先洽官方 LINE 詢問，確認可接單後再由店家協助。" }, { status: 400 });
    }
    if (Number(taipeiParts.hour) >= 20 && requestedDate === taipeiTomorrow) {
      return NextResponse.json({ error: "每日晚上 8:00 後，隔日訂單視為急單，請先洽官方 LINE 詢問。" }, { status: 400 });
    }

    // 與官網商品尺寸／價格一致；已下架的草莓花園不可再送單。
    const productName = String(data.product || "").trim();
    const productSize = String(data.size || "").trim();
    if (productName === "貝禮詩提拉米蘇") {
      const earliest = new Date(`${taipeiToday}T00:00:00Z`);
      earliest.setUTCDate(earliest.getUTCDate() + 5);
      const earliestKey = earliest.toISOString().slice(0, 10);
      const parsed = new Date(`${requestedDate}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(requestedDate) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== requestedDate || requestedDate < earliestKey) {
        return NextResponse.json({ error: `貝禮詩提拉米蘇需提前5天預訂，最早可預訂日期為 ${earliestKey}。` }, { status: 400 });
      }
    }

    if (productName === "草莓香緹" || !productPrices[productName] || !Object.prototype.hasOwnProperty.call(productPrices[productName], productSize)) {
      return NextResponse.json({ error: "商品或尺寸已變更，請重新選擇訂購品項。" }, { status: 400 });
    }

    if (String(data.product || "").includes("夏日芒果")) {
      return NextResponse.json({ error: "夏日芒果為季節限定，目前暫停訂購。" }, { status: 400 });
    }

    const pickupTime = String(data.pickupTime || "").trim();
    const allowedPickupTimes = new Set(Array.from({ length: 13 }, (_, i) => {
      const total = 14 * 60 + i * 30;
      return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
    }));
    if (!allowedPickupTimes.has(pickupTime)) {
      return NextResponse.json({ error: "取貨時間僅開放 14:00～20:00。" }, { status: 400 });
    }

    const cakeBodyOptions = ["原味戚風蛋糕", "巧克力戚風蛋糕", "焙茶戚風蛋糕"];
    const cakeBody = String(data.cakeBody || "").trim();
    const noCakeBodyChoice = ["水果焦香巴斯克（水果依季節搭配）", "老奶奶檸檬糖霜蛋糕", "貝禮詩提拉米蘇"].includes(String(data.product || "").trim());
    if (!noCakeBodyChoice && !cakeBodyOptions.includes(cakeBody)) {
      return NextResponse.json({ error: "請選擇有效的蛋糕體口味。" }, { status: 400 });
    }
    const extraStrawberry = data.extraStrawberry === true && ["二次元蛋糕"].includes(data.product);
    const extraPrice = extraStrawberry ? ({ "4 吋":50, "6 吋":100, "8 吋":150 }[String(data.size).trim()] || 0) : 0;
    if (data.extraStrawberry === true && !extraPrice) {
      return NextResponse.json({ error: "新鮮草莓內餡加購僅適用二次元蛋糕的指定尺寸。" }, { status: 400 });
    }

    let plateFork;
    try { plateFork = websitePlateFork(data.plateForkQuantity); } catch (error) { return NextResponse.json({error:error.message},{status:400}); }
    const orderId = await nextOrderId();
    const paymentLabel = "銀行轉帳匯款";
    const order = {
      orderId,
      date: String(data.date).trim(),
      pickupTime: String(data.pickupTime).trim(),
      product: String(data.product).trim(),
      size: String(data.size).trim(),
      cakeBody,
      ...plateFork,
      totalAmount: productPrices[productName][productSize] + extraPrice + plateFork.addonsAmount,
      extraStrawberry,
      extraStrawberryPrice: extraPrice,
      occasion: String(data.occasion || "").trim(),
      paymentMethod: "bank",
      paymentLabel,
      name: String(data.name).trim(),
      phone: String(data.phone).trim(),
      lineName: String(data.lineName || "").trim(),
      note: String(data.note || "").trim(),
      status: "待付款",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // 正式後台仍使用 Redis；但 Redis 尚未完成設定時，不再直接阻擋客人送單。
    // 此時會先把完整訂單推送到店家 LINE，讓店家不會漏單。
    let savedToBackend = false;
    let storageError = "";
    try {
      savedToBackend = await saveOrder(order);
      if (!savedToBackend) storageError = "Redis 尚未設定";
    } catch (error) {
      storageError = error instanceof Error ? error.message : "Redis 儲存失敗";
      console.error("Order storage error", error);
    }

    const token = clean(process.env.LINE_CHANNEL_ACCESS_TOKEN);
    const to = await getLineAdminUserId();
    const text = [
      "🎂 初甜趣｜網站新訂單",
      "────────────",
      orderLineDetails(order),
      "狀態：🟡 待付款",
      "訂單不設匯款期限，也不會自動取消。",
      savedToBackend
        ? "✅ 已寫入網站訂單後台"
        : "⚠️ 尚未寫入網站後台，請先依此 LINE 訊息保留訂單資料。",
    ].join("\n");

    const lineNotification = await pushAdminLine({ token, to, text });

    // 至少必須成功寫入後台或成功通知店家，才向客人顯示送出成功。
    if (!savedToBackend && !lineNotification.sent) {
      return NextResponse.json(
        {
          error:
            "訂單暫時無法送出。網站後台與店家 LINE 通知皆未連線，請直接聯絡店家。",
          detail: [storageError, lineNotification.reason].filter(Boolean).join("；"),
        },
        { status: 503 },
      );
    }

    return NextResponse.json({
      ok: true,
      orderId,
      status: "待付款",
      savedToBackend,
      lineNotified: lineNotification.sent,
      warning: savedToBackend
        ? ""
        : "訂單已傳送至店家 LINE；Redis 完成設定後才會同步顯示於網站後台。",
    });
  } catch (error) {
    console.error("Order API error", error);
    return NextResponse.json(
      { error: "訂單送出失敗，請稍後再試或直接電話聯絡店家。" },
      { status: 500 },
    );
  }
}
