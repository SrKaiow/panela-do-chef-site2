/**
 * Ceia de Natal: regras da encomenda (fora do cardápio do dia).
 * - Só entrega (sem coleta), grátis até 5 milhas; acima disso, fala com a loja.
 * - Só cartão (pago na hora, no site).
 * - Pedidos até o último dia; entrega na data escolhida.
 * Os kits, carnes e porções são itens do cardápio na categoria "natal" (preços editáveis no painel).
 */
export const CEIA = {
  categoria: "natal",
  /** Último dia para encomendar (Londres). */
  ultimoDia: "2026-12-20",
  /** Fecha às 17:00 de Londres do último dia (em dezembro Londres = UTC). Depois disso some o banner e a página /natal volta para o site. */
  encerraEm: "2026-12-20T17:00:00.000Z", // era 22h; antecipado em 19/12
  raioMilhas: 5, // era 7: reduzido em 19/12 pela quantidade de encomendas
  /** Dias/horários de entrega que o cliente pode escolher (valor = início da janela, ISO; usado no pedido). */
  datas: janelasEntrega(),
};

/** Janelas de 1 hora, das 15h às 23h, de 19 a 23/12; no dia 24 só das 15h às 20h (em dezembro Londres = UTC). */
function janelasEntrega() {
  const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  const out: { valor: string; rotulo: string; dia: string; hora: number }[] = [];
  for (let d = 19; d <= 24; d++) {
    const fim = d === 24 ? 20 : 23;
    for (let h = 15; h < fim; h++) {
      const inicio = new Date(Date.UTC(2026, 11, d, h));
      out.push({
        valor: inicio.toISOString(),
        dia: `2026-12-${d}`,
        hora: h,
        rotulo: `${DIAS[inicio.getUTCDay()]}, ${d}/12${d === 24 ? " (véspera de Natal)" : ""} · entre ${h}h e ${h + 1}h`,
      });
    }
  }
  return out;
}

export const encomendaAberta = (agora = Date.now()) => agora < Date.parse(CEIA.encerraEm);
/** Itens de sobremesa da ceia (feitos pela parceira de doces). */
export const ehDoceNatal = (itemId: string) => itemId.startsWith("natal-doce-");
/** Carnes avulsas da ceia (recheadas, temperadas, tradicionais): vão para o açougue produzir. */
export const ehCarneNatal = (itemId: string) => itemId.startsWith("natal-recheado-");
export const ehKitNatal = (itemId: string) => itemId.startsWith("natal-kit-");
export const ehItemNatal = (categoria: string) => categoria === CEIA.categoria;
/** Dentro do kit, cada kg de carne extra sai este tanto mais barato que avulso ("preço de kit"). */
export const DESCONTO_KG_NO_KIT = 2;
