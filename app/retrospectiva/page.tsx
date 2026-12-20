import type { Metadata } from "next";
import { retrospectivaGeral } from "@/lib/retrospectiva";
import RetrospectivaPagina from "@/components/RetrospectivaPagina";
import "./retro.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Retrospectiva 2026",
  description: "A retrospectiva 2026 da Panela do Chef: o vídeo do Chef Kaio, o carinho dos clientes, o pódio do ano e a sua retrospectiva.",
  robots: { index: false, follow: false },
  // prévia do link no WhatsApp/Instagram (senão sai a prévia genérica do site, em inglês)
  openGraph: {
    title: "Sua Retrospectiva 2026 | Panela do Chef",
    description: "Assista ao vídeo do Chef Kaio, veja quantos pedidos você fez, o seu prato queridinho e o pódio do ano. No final, um presente para os nossos clientes 🎁",
    url: "https://paneladochef.co.uk/retrospectiva",
    siteName: "Panela do Chef",
    locale: "pt_BR",
    type: "website",
    images: [{ url: "https://paneladochef.co.uk/fotos/retrospectiva-og.jpg", width: 1200, height: 630, alt: "Retrospectiva 2026 · Panela do Chef" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Sua Retrospectiva 2026 | Panela do Chef",
    description: "O vídeo do Chef Kaio, o pódio do ano e a sua retrospectiva. No final, um presente para os nossos clientes 🎁",
    images: ["https://paneladochef.co.uk/fotos/retrospectiva-og.jpg"],
  },
};

export default async function Page() {
  return <RetrospectivaPagina {...await retrospectivaGeral()} />;
}
