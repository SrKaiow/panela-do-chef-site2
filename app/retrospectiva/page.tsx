import type { Metadata } from "next";
import { listarAvaliacoes } from "@/lib/db";
import { lerTrajetoria, nomePodio, primeiroNome } from "@/lib/retrospectiva";
import { getAjustes } from "@/lib/dados";
import { whatsappInternacional } from "@/lib/ajustes";
import Retrospectiva from "@/components/Retrospectiva";
import "./retro.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Retrospectiva 2026",
  description: "A retrospectiva 2026 da Panela do Chef: o vídeo do Chef Kaio, o carinho dos clientes, o pódio do ano e a sua retrospectiva.",
  robots: { index: false, follow: false },
};

export default async function Page() {
  const [dados, avs, ajustes] = await Promise.all([lerTrajetoria().catch(() => null), listarAvaliacoes(true).catch(() => []), getAjustes()]);
  const cl = dados?.clientes ?? [];
  const podio = cl.slice(0, 5).map((c) => ({ nome: nomePodio(c.nome), primeiro: primeiroNome(c.nome), cidade: c.cidade || null, pedidos: c.pedidos }));
  const totalPedidos = cl.reduce((s, c) => s + c.pedidos, 0);
  const notas = avs.map((a) => a.nota);
  const media = notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : 0;
  const avaliacoes = avs.filter((a) => a.texto && a.texto.trim().length >= 2)
    .map((a) => ({ nome: a.nome, local: a.local, nota: a.nota, texto: a.texto, avatar: a.avatar }));
  return <Retrospectiva podio={podio} totalPedidos={totalPedidos} totalClientes={cl.length} clientesTxt={ajustes.clientesSatisfeitos ?? ""} media={media} nAval={notas.length} avaliacoes={avaliacoes} whats={whatsappInternacional(ajustes.telefone)} />;
}
