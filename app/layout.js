import "./globals.css";

const siteUrl = "https://chutian-dessert-new.vercel.app";
const title = "初甜趣手作甜點｜高雄鳳山蛋糕・切片蛋糕・生日蛋糕・線上訂購";
const description = "高雄鳳山蛋糕店初甜趣手作甜點，提供生日蛋糕、草莓蛋糕、水果蛋糕及客製造型蛋糕預訂，門市亦有切片蛋糕、小蛋糕與外帶甜點（依當日現場品項為準）。使用動物性鮮奶油、新鮮水果、日本進口麵粉與減糖配方，可線上蛋糕訂購、查看價格及可訂日期，門市自取。";

export const metadata = {
  metadataBase: new URL(siteUrl),
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", siteName: "初甜趣手作甜點", locale: "zh_TW", type: "website",
    images: [{ url: "/products/strawberry-waterfall-new.png", width: 1087, height: 1447, alt: "初甜趣草莓瀑布生日蛋糕" }] },
  twitter: { card: "summary_large_image", title, description, images: ["/products/strawberry-waterfall-new.png"] },
};

export default function RootLayout({ children }) {
  return (
    <html lang="zh-Hant">
      <body>{children}</body>
    </html>
  );
}
