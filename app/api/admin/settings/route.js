import { NextResponse } from "next/server";
import { saveSettings } from "../../../../lib/settings";
import { redis } from "../../../../lib/orders";

export const dynamic = "force-dynamic";
const POPUP_KEY = "chutian:popup-announcement";
const defaultPopupAnnouncement = {
  enabled: true,
  title: "初甜趣・公休公告",
  headline: "1/21－1/26",
  body: "我們要出國旅行充電囉！\n期間暫停蛋糕製作及取貨。\n1/27 恢復正常營業\n謝謝您的體諒與支持 ♡",
  startDate: "2026-12-22",
  endDate: "2027-01-26"
};
function validDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
}
function validatePopup(value) {
  if (!value || typeof value !== "object" || typeof value.enabled !== "boolean") throw new Error("公告設定格式不正確。");
  const normalized = {enabled:value.enabled};
  for (const [key, limit] of [["title",80],["headline",80],["body",1200],["startDate",10],["endDate",10]]) {
    if (typeof value[key] !== "string" || value[key].length > limit) throw new Error("公告文字或日期格式不正確，請確認欄位內容。");
    normalized[key] = value[key].trim();
  }
  if (normalized.enabled && (!normalized.title || !normalized.body || !normalized.startDate || !normalized.endDate)) throw new Error("啟用公告前，請填寫標題、內容及顯示起訖日期。");
  if ((normalized.startDate && !validDate(normalized.startDate)) || (normalized.endDate && !validDate(normalized.endDate))) throw new Error("請輸入有效的公告日期。");
  if (normalized.startDate && normalized.endDate && normalized.startDate > normalized.endDate) throw new Error("結束日期不能早於開始日期。");
  return normalized;
}

// 此 GET 僅回傳公開公告，不回傳任何後台、訂單或付款資料。
export async function GET() {
  try {
    const r = await redis(["get", POPUP_KEY]);
    if (!r || r.error || !Object.hasOwn(r,"result")) throw new Error("公告資料暫時無法讀取。");
    const popupAnnouncement = r.result === null ? defaultPopupAnnouncement : validatePopup(JSON.parse(r.result));
    return NextResponse.json({popupAnnouncement}, {headers:{"Cache-Control":"no-store"}});
  } catch {
    return NextResponse.json({error:"公告資料暫時無法讀取，請稍後重試。"}, {status:503,headers:{"Cache-Control":"no-store"}});
  }
}

export async function POST(req) {
  try {
    const { password, settings, action, popupAnnouncement } = await req.json();
    if (!process.env.ADMIN_PASSWORD || password !== process.env.ADMIN_PASSWORD) {
      return NextResponse.json({error:"後台密碼錯誤。"}, {status:401});
    }
    // 公告使用獨立 Redis 欄位，不會覆寫行事曆、商品、匯款或既有設定。
    if (action === "save-popup-announcement") {
      let normalized;
      try { normalized = validatePopup(popupAnnouncement); }
      catch (error) { return NextResponse.json({error:error.message}, {status:400}); }
      const r = await redis(["set", POPUP_KEY, JSON.stringify(normalized)]);
      if (r?.result !== "OK") return NextResponse.json({error:"公告尚未成功儲存，請稍後重試。"}, {status:503});
      return NextResponse.json({ok:true,popupAnnouncement:normalized}, {headers:{"Cache-Control":"no-store"}});
    }
    if (!Array.isArray(settings?.closedDates) || !Array.isArray(settings?.products)) {
      return NextResponse.json({error:"資料格式不正確。"}, {status:400});
    }
    await saveSettings(settings);
    return NextResponse.json({ok:true});
  } catch (e) {
    return NextResponse.json({error:e.message || "儲存失敗。"}, {status:500});
  }
}
