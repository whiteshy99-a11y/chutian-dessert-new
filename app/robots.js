export default function robots() {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: "https://chutian-dessert-new.vercel.app/sitemap.xml",
  };
}
