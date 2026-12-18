/**
 * Tipos e cálculos do cardápio. Não lê dados: o cardápio vem do banco (lib/dados.ts)
 * e é passado como parâmetro, para funcionar igual no servidor e no navegador.
 */

export type Opcao = {
  nome: string;
  /** Valor extra cobrado por esta opção (libras). */
  preco?: number;
  esgotado?: boolean;
  /** Foto pequena da opção. */
  imagem?: string;
  /** Já vem marcada quando o cliente abre o item. */
  padrao?: boolean;
  /** Selo "Mais pedido" na opção. */
  destaque?: boolean;
  /** O preço desta opção é cobrado uma vez por item do carrinho, e não por unidade/kg (ex.: assar a carne). */
  porPedido?: boolean;
  /** Texto curto abaixo do nome (grupos com descrição aparecem como cartões lado a lado). */
  descricao?: string;
  /** Texto do selo de destaque no lugar de "Mais pedido" (ex.: "Recomendado"). */
  selo?: string;
};
/** Regras padrão do grupo, usadas quando ele é colocado num item (cada item pode mudar min/max). */
export type RegrasGrupo = { obrigatorio: boolean; varios: boolean; max: number; repetir: boolean };
export type GrupoAdicional = {
  /** O que o cliente vê. */
  nome: string;
  /** Nome só para você no painel (ex.: "Açaí - toppings"). */
  nomeInterno?: string;
  opcoes: Opcao[];
  regras?: RegrasGrupo;
};
export type Escolha = {
  grupo: string; min: number; max: number;
  /** Quantos adicionais (sem preço próprio) saem de graça; do próximo em diante cobra precoExtra cada. */
  gratis?: number;
  /** £ por adicional além dos grátis. */
  precoExtra?: number;
};

/** Quantos adicionais (sem preço próprio) passaram do limite grátis neste grupo. */
export function extrasPagos(cardapio: Cardapio, e: Escolha, escolhidos: string[]) {
  if (e.gratis == null || !e.precoExtra) return 0;
  const grupo = cardapio.adicionais[e.grupo];
  const semPreco = escolhidos.filter((n) => !grupo?.opcoes.find((o) => o.nome === n)?.preco).length;
  return Math.max(0, semPreco - e.gratis);
}
export type Item = {
  /** Vendido por peça inteira de mais ou menos este tanto de kg (em vez de por kg). */
  pecaKg?: number;
  /** Item feito sob medida para um cliente (ex.: 1,5kg): não aparece no site, só em pedido lançado pelo painel. */
  oculto?: boolean;
  id: string;
  nome: string;
  categoria: string;
  descricao: string;
  preco: number;
  precoAntigo?: number;
  disponivel: boolean;
  imagem?: string;
  escolhas?: Escolha[];
  /** Alergênicos do item (ids de lib/alergenicos). undefined = ainda não informado. */
  alergenicos?: string[];
  /** Aparece em "Mais pedidos", no topo do cardápio. */
  destaque?: boolean;
  /** Novidade: aparece sozinho, em destaque, no topo do cardápio (com a animação de montagem, se tiver). */
  novidade?: boolean;
  /** Em breve: aparece no site (e nas novidades) mas ainda não dá para pedir. Usar junto com disponivel: false. */
  emBreve?: boolean;
  /** Vídeo curto (sem som) mostrado no destaque da novidade, no lugar da montagem. */
  video?: string;
  /** Ex.: "Copão de 750g" (selo no destaque da novidade). */
  selo?: string;
  /** Esgotado só por hoje: no dia indicado (AAAA-MM-DD, horário de Londres) volta sozinho. */
  voltaEm?: string;
};
export type Categoria = { id: string; nome: string; /** Recado em destaque no topo da seção (ex.: "nosso açaí esgotou"). */ aviso?: string | null };
export type Cardapio = {
  categorias: Categoria[];
  adicionais: Record<string, GrupoAdicional>;
  itens: Item[];
};

/** Hoje em Londres no formato AAAA-MM-DD. */
export const hojeLondres = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Europe/London" });
export const amanhaLondres = () => hojeLondres(new Date(Date.now() + 24 * 3600_000));

/**
 * Antes os itens "volta amanhã" voltavam sozinhos no dia seguinte, mas às vezes ainda estavam sem estoque.
 * Agora "volta amanhã" é só o aviso no site: o item só volta quando o dono ligar de novo no painel.
 */
export function aplicarVoltas(c: Cardapio): Cardapio {
  return c;
}

/** (Antigo) volta automática — não é mais usada. */
export function aplicarVoltasAutomaticas(c: Cardapio): Cardapio {
  const hoje = hojeLondres();
  if (!c.itens.some((i) => !i.disponivel && i.voltaEm && i.voltaEm <= hoje)) return c;
  return { ...c, itens: c.itens.map((i) => (!i.disponivel && i.voltaEm && i.voltaEm <= hoje ? { ...i, disponivel: true, voltaEm: undefined } : i)) };
}

/** Libras (8.5) para pence (850). Todo cálculo é feito em pence para não errar centavos. */
export const emPence = (libras: number) => Math.round(libras * 100);
export const formatar = (pence: number) => "£" + (pence / 100).toFixed(2);

/** O que o navegador manda para o servidor. Preços NUNCA vêm do navegador. */
export type LinhaCarrinho = {
  itemId: string;
  qtd: number;
  selecoes: Record<string, string[]>; // grupo -> nomes escolhidos
  obs?: string;
};

export type LinhaPedido = {
  itemId: string;
  nome: string;
  qtd: number;
  unitario: number; // pence
  total: number; // pence
  detalhes: string[];
  obs?: string;
};

export function precoUnitario(cardapio: Cardapio, item: Item, selecoes: Record<string, string[]>) {
  let total = emPence(item.preco);
  for (const e of item.escolhas ?? []) {
    const grupo = cardapio.adicionais[e.grupo];
    for (const nome of selecoes[e.grupo] ?? []) {
      const op = grupo?.opcoes.find((o) => o.nome === nome);
      if (op?.preco) total += emPence(op.preco);
    }
    total += extrasPagos(cardapio, e, selecoes[e.grupo] ?? []) * emPence(e.precoExtra ?? 0);
  }
  return total;
}

/**
 * Copo de açaí sem nenhum adicional leva mais açaí (a parte mais cara): cobra uma taxinha por copo.
 * Vale para os itens que têm o grupo de toppings do açaí e vieram com tudo vazio.
 */
export const TAXA_SO_ACAI = 2;
export const GRUPO_TOPPINGS_ACAI = "toppings-acai";
export function soAcai(item: Item, selecoes: Record<string, string[]>) {
  const esc = item.escolhas ?? [];
  return esc.some((e) => e.grupo === GRUPO_TOPPINGS_ACAI) && esc.every((e) => !(selecoes[e.grupo]?.length));
}
/** Preço de uma unidade como vai no carrinho (com a taxinha do "só açaí"). */
export function precoLinha(cardapio: Cardapio, item: Item, selecoes: Record<string, string[]>) {
  return precoUnitario(cardapio, item, selecoes) + (soAcai(item, selecoes) ? emPence(TAXA_SO_ACAI) : 0);
}
export const DETALHE_SO_ACAI = `Só açaí, sem adicionais (+£${TAXA_SO_ACAI.toFixed(2)})`;

/** Soma das opções escolhidas que se cobram uma vez só, qualquer que seja a quantidade (pence). */
export function extraFixo(cardapio: Cardapio, item: Item, selecoes: Record<string, string[]>) {
  let t = 0;
  for (const e of item.escolhas ?? []) {
    const grupo = cardapio.adicionais[e.grupo];
    for (const nome of selecoes[e.grupo] ?? []) {
      const op = grupo?.opcoes.find((o) => o.nome === nome);
      if (op?.porPedido && op.preco) t += emPence(op.preco);
    }
  }
  return t;
}
/** Total de uma linha do carrinho: preço × quantidade, com as taxas "por pedido" contadas uma vez só. */
export function totalLinha(cardapio: Cardapio, item: Item, selecoes: Record<string, string[]>, qtd: number) {
  return precoLinha(cardapio, item, selecoes) * qtd - extraFixo(cardapio, item, selecoes) * Math.max(0, qtd - 1);
}

/** Confere o carrinho contra o cardápio e calcula os valores no servidor. */
export function validarCarrinho(cardapio: Cardapio, linhas: LinhaCarrinho[]): { linhas: LinhaPedido[]; subtotal: number } {
  if (!Array.isArray(linhas) || linhas.length === 0) throw new Error("Seu carrinho está vazio.");
  if (linhas.length > 50) throw new Error("Pedido grande demais. Fale com a gente pelo WhatsApp.");

  const resultado: LinhaPedido[] = [];
  for (const l of linhas) {
    const item = cardapio.itens.find((i) => i.id === l.itemId);
    if (!item) throw new Error("Um item do carrinho não existe mais. Atualize a página.");
    if (!item.disponivel) throw new Error(`${item.nome} esgotou. Tire do carrinho para continuar.`);
    const qtd = Math.floor(Number(l.qtd));
    if (!(qtd >= 1 && qtd <= 20)) throw new Error(`Quantidade inválida em ${item.nome}.`);

    const selecoes: Record<string, string[]> = {};
    const detalhes: string[] = [];
    for (const e of item.escolhas ?? []) {
      const grupo = cardapio.adicionais[e.grupo];
      if (!grupo) continue;
      const brutos = (l.selecoes?.[e.grupo] ?? []).map(String);
      // Com "repetir", a mesma opção pode vir mais de uma vez (ex.: 2× Nutella); senão, tira repetidas.
      const escolhidos = grupo.regras?.repetir ? brutos : Array.from(new Set(brutos));
      if (escolhidos.length < e.min) throw new Error(`Escolha pelo menos ${e.min} em "${grupo.nome}" (${item.nome}).`);
      if (escolhidos.length > e.max) throw new Error(`No máximo ${e.max} em "${grupo.nome}" (${item.nome}).`);
      for (const nome of escolhidos) {
        const op = grupo.opcoes.find((o) => o.nome === nome);
        if (!op) throw new Error(`Opção "${nome}" não existe mais em ${item.nome}.`);
        if (op.esgotado) throw new Error(`"${nome}" esgotou. Troque a opção em ${item.nome}.`);
      }
      selecoes[e.grupo] = escolhidos;
      if (escolhidos.length) detalhes.push(`${grupo.nome}: ${resumirEscolhas(escolhidos)}`);
      const extras = extrasPagos(cardapio, e, escolhidos);
      if (extras) detalhes.push(`${extras} adicional${extras > 1 ? "is" : ""} extra (+£${(extras * (e.precoExtra ?? 0)).toFixed(2)})`);
    }

    if (soAcai(item, selecoes)) detalhes.push(DETALHE_SO_ACAI);
    const unitario = precoLinha(cardapio, item, selecoes);
    const obs = typeof l.obs === "string" ? l.obs.trim().slice(0, 150) : "";
    resultado.push({ itemId: item.id, nome: item.nome, qtd, unitario, total: totalLinha(cardapio, item, selecoes, qtd), detalhes, obs: obs || undefined });
  }
  return { linhas: resultado, subtotal: resultado.reduce((s, l) => s + l.total, 0) };
}

/** ["Nutella","Nutella","Mel"] -> "2× Nutella, Mel" */
export function resumirEscolhas(nomes: string[]) {
  const conta = new Map<string, number>();
  for (const n of nomes) conta.set(n, (conta.get(n) ?? 0) + 1);
  return [...conta].map(([n, q]) => (q > 1 ? `${q}× ${n}` : n)).join(", ");
}

/** Cria um id simples a partir do nome: "Pastel de Carne" -> "pastel-de-carne". */
export function gerarId(nome: string) {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "item";
}
