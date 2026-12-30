import { notFound } from "next/navigation";
import { PRODUCTS } from "../catalog";

const base = "https://chutian-dessert-new.vercel.app";
const findProduct = id => PRODUCTS.find(p => p.id === id && !p.custom);
const money = price => "NT$" + price.toLocaleString("zh-TW");
const categoryFor = p => ({
  "strawberry-christmas-tree":"草莓蛋糕",
  "strawberry-smile":"草莓蛋糕",
  "strawberry-chantilly":"草莓鮮奶油蛋糕",
  "strawberry-waterfall":"草莓蛋糕",
  "strawberry-naked":"裸蛋糕",
  "fruit-season":"水果蛋糕",
  "taro-flower":"芋泥蛋糕",
  "green-grape-smile":"水果蛋糕",
  "green-grape":"水果蛋糕",
  "2d-cake":"造型蛋糕",
  "oreo-smile":"巧克力戚風蛋糕",
  "blueberry-chocolate-smile":"巧克力蛋糕",
  "mikan-earl-grey":"焙茶戚風蛋糕",
  "black-cherry-chocolate":"巧克力裸蛋糕",
  "ganache-chocolate":"巧克力蛋糕",
  "fruit-naked":"水果裸蛋糕",
  "green-grape-naked":"裸蛋糕",
  "baileys-tiramisu":"提拉米蘇",
  "fruit-basque":"巴斯克蛋糕",
  "lemon-cake":"檸檬蛋糕",
  "blueberry-forest":"藍莓巧克力蛋糕",
  "summer-mango":"水果蛋糕",
  "saint-anna":"焙茶戚風蛋糕",
}[p.id] || "手作蛋糕");
const descriptionFor = p => `${p.name}｜高雄鳳山初甜趣手作甜點的${categoryFor(p)}。${p.ingredients.join("、")}。${p.seasonalUnavailable ? "季節限定，目前暫停預訂。" : "查看蛋糕尺寸、價格及可訂日期，線上訂購、門市自取。"}`;

export function generateStaticParams() {
  return PRODUCTS.filter(p => !p.custom).map(p => ({ id: p.id }));
}
export const dynamicParams = false;

export async function generateMetadata({ params }) {
  const p = findProduct((await params).id);
  if (!p) return {};
  const title = `${p.name}｜高雄鳳山${categoryFor(p)}・初甜趣手作甜點`;
  const description = descriptionFor(p);
  const path = "/products/" + p.id;
  return {
    title, description, alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: "初甜趣手作甜點", type: "website", locale: "zh_TW", images: [{ url: p.image, alt: p.name }] },
    twitter: { card: "summary_large_image", title, description, images: [p.image] },
  };
}

export default async function ProductPage({ params }) {
  const p = findProduct((await params).id);
  if (!p) notFound();
  const prices = p.sizes.map(s => s.price);
  const url = base + "/products/" + p.id;
  const schema = {
    "@context": "https://schema.org", "@type": "Product",
    name: p.name, image: [base + p.image], description: descriptionFor(p), url,
    brand: { "@type": "Brand", name: "初甜趣手作甜點" },
    ...(!p.seasonalUnavailable ? { offers: prices.length === 1
      ? { "@type": "Offer", price: prices[0], priceCurrency: "TWD", url }
      : { "@type": "AggregateOffer", lowPrice: Math.min(...prices), highPrice: Math.max(...prices), offerCount: prices.length, priceCurrency: "TWD", url } } : {}),
  };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
    <header>
      <a className="brand brand-text" href="/"><span className="brand-title">✿ 初甜趣</span><span className="brand-subtitle">HANDMADE DESSERT · SINCE 2024</span></a>
      <a href="/#products">所有蛋糕</a>
    </header>
    <main style={{ maxWidth: 1020, padding: "32px 18px 68px", margin: "auto" }}>
      <a href="/#products" style={{ color: "var(--coffee)" }}>← 返回商品一覽</a>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 32, marginTop: 24 }}>
        <div style={{ flex: "1 1 320px", minWidth: 0 }}>
          <img src={p.image} alt={`初甜趣手作甜點－${p.name}`} style={{ width: "100%", maxHeight: 620, objectFit: "contain", display: "block", borderRadius: 8 }} />
        </div>
        <div style={{ flex: "1 1 300px", minWidth: 0, lineHeight: 1.8 }}>
          <p className="eyebrow">初甜趣手作甜點</p>
          <h1 style={{ fontSize: "clamp(28px, 4.5vw, 42px)", lineHeight: 1.35, margin: "8px 0 16px" }}>{p.name}</h1>
          {p.vegetarian && <p>蛋奶素</p>}{p.nonVegetarian && <p>葷食</p>}
          {p.seasonalUnavailable && <p>季節限定，目前暫停預訂。</p>}
          <h2 style={{ fontSize: 20 }}>尺寸與價格</h2>
          <ul style={{ paddingLeft: 22 }}>{p.sizes.map(s => <li key={s.label}>{s.label}｜{money(s.price)}{s.suffix || ""}</li>)}</ul>
          <h2 style={{ fontSize: 20 }}>蛋糕內容</h2>
          <ul style={{ paddingLeft: 22 }}>{p.ingredients.map(i => <li key={i}>{i}</li>)}</ul>
          {p.id === "baileys-tiramisu" && <p>需提前 5 天預訂。</p>}
          {!p.seasonalUnavailable && <a className="primary" href={`/?product=${p.id}#calendar`}>選擇取貨日期 →</a>}
          <p>實際可訂日期以官網行事曆為準。</p>
          <p>門市自取｜高雄市鳳山區經武路353之1號</p>
        </div>
      </div>
    </main>
    <footer>初甜趣手作甜點 · <a href="/">返回官網</a></footer>
  </>;
}
