import type { Metadata, Viewport } from "next";
import { Anton, Figtree, Yellowtail } from "next/font/google";
import "./globals.css";
import Festas from "@/components/Festas";

// Fontes baixadas na hora do build e servidas pelo próprio site (mais rápido, sem chamar o Google).
const anton = Anton({ weight: "400", subsets: ["latin"], variable: "--f-anton", display: "swap" });
const yellowtail = Yellowtail({ weight: "400", subsets: ["latin"], variable: "--f-yellowtail", display: "swap" });
const figtree = Figtree({ weight: ["400", "600", "700", "800"], subsets: ["latin"], variable: "--f-figtree", display: "swap" });

export const metadata: Metadata = {
  title: "Panela do Chef | Comida brasileira com entrega",
  description: "Açaí, pastéis, batatas recheadas e marmitas do Chef Kaio. Peça online e pague em dinheiro na entrega ou no cartão.",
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
