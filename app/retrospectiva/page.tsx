import type { Metadata } from "next";
import { retrospectivaGeral } from "@/lib/retrospectiva";
import RetrospectivaPagina from "@/components/RetrospectivaPagina";
import "./retro.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Retrospectiva 2026",
  description: "A retrospectiva 2026 da Panela do Chef: o vídeo do Chef Kaio, o carinho dos clientes, o pódio do ano e a sua retrospectiva.",
  robots: { index: false, follow: false },
};

export default async function Page() {
  return <RetrospectivaPagina {...await retrospectivaGeral()} />;
}
