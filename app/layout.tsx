import type { Metadata, Viewport } from "next";
import { Anton, Figtree, Yellowtail } from "next/font/google";
import "./globals.css";
import Festas from "@/components/Festas";

// Fontes baixadas na hora do build e servidas pelo próprio site (mais rápido, sem chamar o Google).
const anton = Anton({ weight: "400", subsets: ["latin"], variable: "--f-anton", display: "swap" });
const yellowtail = Yellowtail({ weight: "400", subsets: ["latin"], variable: "--f-yellowtail", display: "swap" });
const figtree = Figtree({ weight: ["400", "600", "700", "800"], subsets: ["latin"], variable: "--f-figtree", display: "swap" });

const SITE = "https://paneladochef.co.uk";
const TITULO = "Panela do Chef | Brazilian Food & Açaí Delivery in Epsom";
const DESCRICAO = "Brazilian food, açaí, giant pastéis and loaded potatoes delivered across Epsom, Ewell, Sutton, Chessington and Leatherhead. Order online from Chef Kaio. Comida brasileira com entrega em Epsom e região.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: TITULO, template: "%s | Panela do Chef Epsom" },
  description: DESCRICAO,
  keywords: [
    "brazilian food Epsom", "açaí Epsom", "acai bowl Epsom", "brazilian restaurant Surrey", "pastel brasileiro Londres",
    "comida brasileira Epsom", "comida brasileira Londres", "brazilian takeaway Sutton", "food delivery Epsom", "Panela do Chef",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website", url: SITE, siteName: "Panela do Chef", title: TITULO, description: DESCRICAO, locale: "en_GB", alternateLocale: ["pt_BR"],
    images: [{ url: "/fotos/chef-kaio-flambando.jpg", alt: "Chef Kaio at Panela do Chef, Brazilian food in Epsom" }],
  },
  twitter: { card: "summary_large_image", title: TITULO, description: DESCRICAO, images: ["/fotos/chef-kaio-flambando.jpg"] },
  robots: { index: true, follow: true },
  // Ícone e "app" na tela de início (no iPhone é o que permite o alarme com a tela bloqueada).
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
  appleWebApp: { capable: true, title: "Panela do Chef", statusBarStyle: "black" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#000000",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${anton.variable} ${yellowtail.variable} ${figtree.variable}`}>
      <body>{children}<Festas /></body>
    </html>
  );
}
