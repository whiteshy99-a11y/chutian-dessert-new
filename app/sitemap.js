import { PRODUCTS } from "./products/catalog";
const base = "https://chutian-dessert-new.vercel.app";

export default function sitemap() {
  return [
    { url: base + "/" },
    ...PRODUCTS.filter(p => !p.custom && !p.seasonalUnavailable).map(p => ({
      url: base + "/products/" + p.id,
      images: [base + p.image],
    })),
  ];
}
