import { redis } from "./orders";

const LEGACY_KEY = "chutian:onsite-sales:v1";
const PRODUCTS_KEY = "chutian:onsite-products:v2";
const MONTH_KEY_PREFIX = "chutian:onsite-sales:v2:";

const CATEGORIES = ["小蛋糕", "大蛋糕", "飲品", "加購", "其他"];
const categoryOf = (value, fallback = "其他") => CATEGORIES.includes(value) ? value : fallback;
function guessExtraCategory(name) {
  if (/飲品|咖啡|拿鐵|紅茶|綠茶|奶茶|果汁|氣泡|美式/.test(name)) return "飲品";
  if (/蠟燭|盤叉|加購|餐具|提袋|保冷袋/.test(name)) return "加購";
  if (/[4-9４-９]|1[012]|１[０１２]/.test(name) && /吋|寸|inch/i.test(name)) return "大蛋糕";
  if (/小蛋糕|小戚風/.test(name)) return "小蛋糕";
  return "其他";
}
function amount(value) { const n=Number(value); return Number.isFinite(n) && n>=0 ? n : 0; }
const emptyProducts = [];
const emptyMonth = { days: {} };

function monthKey(month) {
  return `${MONTH_KEY_PREFIX}${month}`;
}

function validMonth(month) {
  return /^\d{4}-\d{2}$/.test(String(month || ""));
}

function validDate(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(date || ""));
}

function normalizeProducts(products = []) {
  return products
    .map((item, index) => ({
      id: String(item?.id || `onsite-${Date.now()}-${index}`),
      name: String(item?.name || "").trim(),
      price: amount(item?.price),
      category: categoryOf(item?.category, "小蛋糕"),
      originalName: String(item?.originalName || item?.name || "").trim(),
      ...(item?.legacyExtraName ? {legacyExtraName: String(item.legacyExtraName)} : {}),
      active: item?.active !== false,
    }))
    .filter((item) => item.name);
}

function normalizeQuantities(quantities = {}, products = []) {
  const validIds = new Set(products.map((item) => item.id));
  const clean = {};
  for (const [id, value] of Object.entries(quantities || {})) {
    if (!validIds.has(id)) continue;
    const quantity = Math.floor(amount(value));
    if (quantity > 0) clean[id] = quantity;
  }
  return clean;
}

function normalizePrices(prices = {}, products = []) {
  const productMap = new Map(products.map((item) => [item.id, item]));
  const clean = {};
  for (const [id, product] of productMap.entries()) {
    const price = Number(prices?.[id]);
    clean[id] = Number.isFinite(price) && price >= 0 ? price : Number(product.price || 0);
  }
  return clean;
}

function normalizeExtras(extras = []) {
  return (Array.isArray(extras) ? extras : [])
    .map((item, index) => ({
      id: String(item?.id || `extra-${Date.now()}-${index}`),
      name: String(item?.name || "").trim(),
      price: amount(item?.price),
      quantity: Math.floor(amount(item?.quantity)),
      ...(CATEGORIES.includes(item?.category) ? {category:item.category} : {}),
    }))
    .filter((item) => item.name && item.quantity > 0);
}

function normalizeMonthData(data = {}, products = []) {
  const days = {};
  const rawDays = data?.days && typeof data.days === "object" ? data.days : {};
  for (const [date, raw] of Object.entries(rawDays)) {
    if (!validDate(date)) continue;
    const quantities = normalizeQuantities(raw?.quantities || {}, products);
    const prices = normalizePrices(raw?.prices || {}, products);
    const extras = normalizeExtras(raw?.extras || []);
    if (Object.keys(quantities).length || extras.length) days[date] = { quantities, prices, extras, names:raw?.names || {}, categories:raw?.categories || {} };
  }
  return { days };
}

async function readJson(key) {
  const result = await redis(["get", key]);
  if (!result?.result) return null;
  try { return JSON.parse(result.result); } catch { return null; }
}

async function readLegacy() {
  const saved = await readJson(LEGACY_KEY);
  if (!saved || typeof saved !== "object") return { products: [], daily: {} };
  const products = normalizeProducts(saved.products || []);
  return { products, daily: saved.daily && typeof saved.daily === "object" ? saved.daily : {} };
}

export async function getOnsiteProducts(month) {
  const saved = await readJson(PRODUCTS_KEY);
  const products = Array.isArray(saved) ? normalizeProducts(saved) : (await readLegacy()).products || emptyProducts;
  // Keep original IDs and append old extra catalog items only once. Loading never writes Redis.
  const rawMonth = validMonth(month) ? await readJson(monthKey(month)) : null;
  const legacyExtras = await getExtraProducts(rawMonth);
  const seen = new Set(products.map(p=>p.legacyExtraName).filter(Boolean));
  const result = [...products];
  for (const item of legacyExtras) {
    const name=String(item?.name || "").trim();
    if (!name || seen.has(name)) continue;
    const id=`legacy-extra:${encodeURIComponent(name)}`;
    if (result.some(p=>p.id===id)) continue;
    result.push({id,name,originalName:name,legacyExtraName:name,price:amount(item.price),active:item.active!==false,category:categoryOf(item.category,guessExtraCategory(name))});
    seen.add(name);
  }
  // Seasonal update: seed missing checkout accessories without changing saved products.
  const defaults = [
    {id:"onsite-addon-plate-fork",name:"叉盤",price:10},
    {id:"onsite-addon-knife",name:"刀子",price:10},
    {id:"onsite-addon-gold-single",name:"金色單隻",price:10},
    {id:"onsite-addon-gold-number",name:"金色數字",price:20},
    {id:"onsite-addon-candle-set",name:"套裝蠟燭",price:50},
  ];
  for (const item of defaults) {
    const aliases = item.name === "叉盤" ? ["叉盤", "盤叉"] : [item.name];
    if (result.some(p => p.id === item.id || [p.name,p.originalName,p.legacyExtraName].some(n=>aliases.includes(n)))) continue;
    result.push({...item, originalName:item.name, category:"加購", active:true});
  }
  return result;
}

export async function getOnsiteMonth(month, providedProducts) {
  if (!validMonth(month)) throw new Error("月份格式不正確。");
  const products = providedProducts || await getOnsiteProducts(month);
  const saved = await readJson(monthKey(month));
  if (saved) return normalizeMonthData(saved, products);

  // 舊版資料仍可直接讀取；第一次儲存該月份時會自動轉成按月保存的新格式。
  const legacy = await readLegacy();
  const days = {};
  for (const [date, counts] of Object.entries(legacy.daily || {})) {
    if (!date.startsWith(`${month}-`) || !validDate(date)) continue;
    const quantities = normalizeQuantities(counts, products);
    if (!Object.keys(quantities).length) continue;
    days[date] = { quantities, prices: normalizePrices({}, products), extras: [] };
  }
  return { days };
}

export async function saveOnsiteProducts(products, month) {
  const previous = await getOnsiteProducts(month);
  const prior = new Map(previous.map(p=>[p.id,p]));
  const normalized = normalizeProducts(products).map(p=>({...p,originalName:prior.get(p.id)?.originalName || p.originalName, ...(prior.get(p.id)?.legacyExtraName ? {legacyExtraName:prior.get(p.id).legacyExtraName} : {})}));
  if(new Set(normalized.map(p=>p.id)).size!==normalized.length) throw new Error("商品編號重複。");
  // No hard deletion: retain omitted items (including historical IDs).
  const ids=new Set(normalized.map(p=>p.id));
  for(const p of previous) if(!ids.has(p.id)) normalized.push(p);
  const saved = await redis(["set", PRODUCTS_KEY, JSON.stringify(normalized)]);
  if (!saved) throw new Error("尚未設定 Redis，因此無法儲存現場商品資料。");
  return normalized;
}

export async function saveDailyOnsiteSales(date, quantities, extras = []) {
  if (!validDate(date)) throw new Error("日期格式不正確。");
  const month = date.slice(0, 7);
  const products = await getOnsiteProducts(month);
  const current = await getOnsiteMonth(month, products);
  const cleanQuantities = normalizeQuantities(quantities, products);
  const old = current.days?.[date] || {};
  const prices = {}, names = {}, categories = {};
  for (const p of products) if (cleanQuantities[p.id]) {
    const existed = Boolean(old.quantities?.[p.id]);
    prices[p.id] = existed ? (old.prices?.[p.id] ?? p.price) : p.price;
    names[p.id] = existed ? (old.names?.[p.id] || p.originalName || p.name) : p.name;
    categories[p.id] = existed ? categoryOf(old.categories?.[p.id], p.category) : p.category;
  }
  const cleanExtras = normalizeExtras(extras).map(item=>{
    const oldItem=(old.extras || []).find(x=>x.id===item.id);
    const product=products.find(p=>p.legacyExtraName===item.name);
    return {...item,category:categoryOf(oldItem?.category || item.category,product?.category || guessExtraCategory(item.name))};
  });
  const days = { ...(current.days || {}) };

  if (Object.keys(cleanQuantities).length || cleanExtras.length) {
    days[date] = { quantities: cleanQuantities, prices, extras: cleanExtras, names, categories };
  } else {
    delete days[date];
  }

  const normalized = { days };
  const saved = await redis(["set", monthKey(month), JSON.stringify(normalized)]);
  if (!saved) throw new Error("尚未設定 Redis，因此無法儲存現場銷售資料。");
  return normalized;
}

export function summarizeOnsiteMonth(data, products = []) {
  const productMap = new Map((products || []).map((item) => [item.id, item]));
  const byProduct = {};
  let fixedRevenue = 0;
  let fixedQuantity = 0;
  let extraRevenue = 0;
  let extraQuantity = 0;
  const days = [];
  const newCategories=()=>Object.fromEntries(CATEGORIES.map(c=>[c,{quantity:0,revenue:0}]));
  const categories=newCategories();
  const add=(target,line)=>{target[line.category].quantity+=line.quantity;target[line.category].revenue+=line.subtotal;};
  for (const date of Object.keys(data?.days || {}).sort()) {
    const day = data.days[date] || {};
    const fixedLines = [];
    const extraLines = [];
    const dayCategories=newCategories();
    let dayFixedRevenue = 0;
    let dayExtraRevenue = 0;

    for (const [id, rawQty] of Object.entries(day.quantities || {})) {
      const product = productMap.get(id);
      if (!product) continue;
      const quantity = Math.max(0, Math.floor(Number(rawQty || 0)));
      if (!quantity) continue;
      const unitPrice = Math.max(0, Number(day.prices?.[id] ?? product.price ?? 0));
      const subtotal = quantity * unitPrice;
      fixedQuantity += quantity;
      fixedRevenue += subtotal;
      dayFixedRevenue += subtotal;
      const line={ id, name: day.names?.[id] || product.originalName || product.name, category:categoryOf(day.categories?.[id],product.category || "小蛋糕"), quantity, unitPrice, subtotal };
      fixedLines.push(line);add(categories,line);add(dayCategories,line);
      if (!byProduct[id]) byProduct[id] = { id, name: product.name, quantity: 0, revenue: 0 };
      byProduct[id].quantity += quantity;
      byProduct[id].revenue += subtotal;
    }

    for (const item of normalizeExtras(day.extras || [])) {
      const subtotal = item.quantity * item.price;
      extraQuantity += item.quantity;
      extraRevenue += subtotal;
      dayExtraRevenue += subtotal;
      const product=products.find(p=>p.legacyExtraName===item.name);
      const line={...item,category:categoryOf(item.category,product?.category || guessExtraCategory(item.name)),unitPrice:item.price,subtotal};
      extraLines.push(line);add(categories,line);add(dayCategories,line);
      const key=product?.id || `legacy-extra:${encodeURIComponent(item.name)}`;
      if(!byProduct[key]) byProduct[key]={id:key,name:product?.name || item.name,quantity:0,revenue:0};
      byProduct[key].quantity+=item.quantity;byProduct[key].revenue+=subtotal;
    }

    if (fixedLines.length || extraLines.length) {
      days.push({
        date,
        categories:dayCategories,
        fixedLines,
        extraLines,
        fixedRevenue: dayFixedRevenue,
        extraRevenue: dayExtraRevenue,
        revenue: dayFixedRevenue + dayExtraRevenue,
      });
    }
  }

  return {
    revenue: fixedRevenue + extraRevenue,
    quantity: fixedQuantity + extraQuantity,
    fixedRevenue,
    fixedQuantity,
    extraRevenue,
    extraQuantity,
    categories,
    byProduct: Object.values(byProduct),
    days,
  };
}

export function clientMonthData(data) {
  const daily = {};
  const extrasByDate = {};
  const pricesByDate = {}, namesByDate = {}, categoriesByDate = {};
  for (const [date, day] of Object.entries(data?.days || {})) {
    daily[date] = day?.quantities || {};
    extrasByDate[date] = day?.extras || [];
    pricesByDate[date]=day?.prices || {}; namesByDate[date]=day?.names || {}; categoriesByDate[date]=day?.categories || {};
  }
  return { daily, extrasByDate, pricesByDate, namesByDate, categoriesByDate };
}

const MEMORY_KEY = "chutian:onsite-extra-products:v1";
export async function getExtraProducts(monthData) {
  const saved = await readJson(MEMORY_KEY);
  const map = new Map();
  for (const day of Object.values(monthData?.days || {})) for (const item of day.extras || []) map.set(item.name, {name:item.name,price:item.price});
  for (const item of Array.isArray(saved)?saved:[]) map.set(item.name,item);
  return [...map.values()];
}
export async function rememberExtras(extras, monthData) {
  const map = new Map((await getExtraProducts(monthData)).map(item=>[item.name,item]));
  for (const item of normalizeExtras(extras)) map.set(item.name,{name:item.name,price:item.price,active:map.get(item.name)?.active!==false});
  const result=await redis(["set",MEMORY_KEY,JSON.stringify([...map.values()])]);
  if (!result) throw new Error("商品記憶儲存失敗");
}
export async function saveExtraProducts(products) {
  const result=await redis(["set",MEMORY_KEY,JSON.stringify(normalizeProducts(products))]);
  if (!result) throw new Error("商品設定儲存失敗");
}
