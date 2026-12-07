// 官網付費配件：只開放叉盤；現場加購價格仍由後台設定。
export const WEBSITE_PLATE_FORK_PRICE = 10;
export const WEBSITE_PLATE_FORK_MAX = 99;
export function websitePlateFork(quantity) {
  const q = quantity === undefined || quantity === null || quantity === "" ? 0 :
    (typeof quantity === "number" || (typeof quantity === "string" && /^\d+$/.test(quantity))) ? Number(quantity) : NaN;
  if (!Number.isSafeInteger(q) || q < 0 || q > WEBSITE_PLATE_FORK_MAX) throw new Error("叉盤加購數量請輸入 0～99 的整數。");
  const addonsAmount = q * WEBSITE_PLATE_FORK_PRICE;
  return {plateForkQuantity:q, addonsAmount, addons:q ? [{id:"website-plate-fork",name:"叉盤",unitPrice:WEBSITE_PLATE_FORK_PRICE,quantity:q}] : [], otherAddons:q ? `叉盤 × ${q}（$${addonsAmount}）` : ""};
}
