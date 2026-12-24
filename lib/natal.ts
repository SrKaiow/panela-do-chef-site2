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
  /** Esgotou (20/12, de manhã): encomendas encerradas antes da hora. Em 24/12 o Chef pediu a página de volta só como vitrine (ver `vitrine`). */
  esgotada: false as boolean,
  /** Vitrine (24/12, a pedido do Chef): depois do prazo, a página /natal mostra o cardápio e o aviso do peso, sem aceitar pedido (o /api/pedidos recusa porque encomendaAberta() é falso). */
  vitrine: true as boolean,
  /** Até quando o banner "ceia esgotada" aparece na página inicial (em dezembro Londres = UTC). */
  bannerEsgotadaAte: "2026-12-26T00:00:00.000Z",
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

export const encomendaAberta = (agora = Date.now()) => !CEIA.esgotada && agora < Date.parse(CEIA.encerraEm);
/** Banner da ceia na página inicial: enquanto aceita encomendas e, depois de esgotar, até o Natal passar. */
export const mostrarBannerNatal = (agora = Date.now()) => encomendaAberta(agora) || (CEIA.esgotada && agora < Date.parse(CEIA.bannerEsgotadaAte));
/** Itens de sobremesa da ceia (feitos pela parceira de doces). */
export const ehDoceNatal = (itemId: string) => itemId.startsWith("natal-doce-");
/** Carnes avulsas da ceia (recheadas, temperadas, tradicionais): vão para o açougue produzir. */
export const ehCarneNatal = (itemId: string) => itemId.startsWith("natal-recheado-");
export const ehKitNatal = (itemId: string) => itemId.startsWith("natal-kit-");
export const ehItemNatal = (categoria: string) => categoria === CEIA.categoria;
/** Dentro do kit, cada kg de carne extra sai este tanto mais barato que avulso ("preço de kit"). */
export const DESCONTO_KG_NO_KIT = 2;

/**
 * A carne que já vem em cada kit (igual à descrição do kit no cardápio), para a lista do açougue.
 * kg = peso (peça vendida por kg); pecas = peças inteiras (kgAprox = peso aproximado de cada uma).
 * recheio = de qual opção "Recheio do …" do kit essa carne pega o recheio ("Recheio" sozinho vale para todas).
 */
export type CarneDoKit = { nome: string; kg?: number; pecas?: number; kgAprox?: number; recheio?: RegExp };
export const CARNES_DO_KIT: Record<string, CarneDoKit[]> = {
  "natal-kit-1": [{ nome: "Frango assado com batata e cebola", pecas: 1, recheio: /frango/i }],
  "natal-kit-2": [{ nome: "Chester inteiro recheado com batatas e calabresa", pecas: 1, recheio: /chester/i }],
  "natal-kit-3": [{ nome: "Chester inteiro recheado", pecas: 1, recheio: /chester/i }, { nome: "Frango inteiro recheado", pecas: 1, kgAprox: 2.5, recheio: /frango/i }],
  "natal-kit-4": [{ nome: "Pernil com osso", kg: 2, recheio: /pernil/i }, { nome: "Cupim recheado", kg: 2, recheio: /cupim/i }, { nome: "Frango inteiro recheado", pecas: 1, kgAprox: 2.5, recheio: /frango/i }],
};
