import type { Metadata } from "next";
import Natal from "@/components/Natal";
import PessoasOnline from "@/components/PessoasOnline";
import { getAjustes, getCardapio, provedorCartao, cartaoConfigurado } from "@/lib/dados";
import { publicos, whatsappInternacional } from "@/lib/ajustes";
import { redirect } from "next/navigation";
import { CEIA, ehItemNatal, encomendaAberta } from "@/lib/natal";

export const dynamic = "force-dynamic";
export const metadata: Metadata = CEIA.esgotada
  ? {
      title: "Ceia de Natal esgotada | Panela do Chef",
      description: "A Ceia de Natal 2026 da Panela do Chef esgotou! Obrigado a todos que fizeram o seu pedido. Our Christmas Feast is sold out: thank you!",
    }
  : {
      title: "Ceia de Natal | Panela do Chef",
      description: "Christmas Feast by Panela do Chef: Brazilian Christmas dinner kits, roasts, sides and desserts delivered from 19 to 24 December. Monte o seu kit natalino. Entrega grátis.",
    };

export default async function PaginaNatal() {
  // Esgotada: a página fica no ar com o agradecimento e todos os itens aparecem como esgotados.
  // Se só passou do horário (sem esgotar), volta para o cardápio do dia.
  const esgotada = CEIA.esgotada;
  if (!esgotada && !encomendaAberta()) redirect("/");
  const [ajustes, cardapio] = await Promise.all([getAjustes(), getCardapio()]);
  const loja = publicos(ajustes, provedorCartao());
  const soNatal = {
    ...cardapio,
    categorias: cardapio.categorias.filter((c) => ehItemNatal(c.id)),
    itens: cardapio.itens.filter((i) => ehItemNatal(i.categoria)).map((i) => (esgotada ? { ...i, disponivel: false } : i)),
  };
  return (
    <>
    {!esgotada && <PessoasOnline />}
    <Natal
      cardapio={soNatal}
      datas={CEIA.datas}
      aberta={!esgotada}
      esgotada={esgotada}
      raioMilhas={CEIA.raioMilhas}
      ultimoDia={CEIA.ultimoDia}
      encerraEm={CEIA.encerraEm}
      whatsapp={whatsappInternacional(loja.telefone)}
      cartao={ajustes.pagamentos.cartao && cartaoConfigurado()}
    />
    </>
  );
}
