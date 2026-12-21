import { emPence, type Cardapio } from "./cardapio";

/**
 * Presente do pódio da Retrospectiva 2026: 1 Açaí no Copo 750ml + 1 Batata Recheada por nossa conta.
 * Sai de graça o preço base de cada um (adicionais pagos continuam sendo cobrados). Precisa ter os dois no carrinho.
 */
export const PREMIO_ACAI = "acai-750";
export const PREMIO_CATEGORIA_BATATA = "batatas";

export function descontoPremio(cardapio: Cardapio, linhas: { itemId: string; qtd: number }[]) {
  let acai = 0, batata = 0;
  for (const l of linhas) {
    if (!(Number(l.qtd) >= 1)) continue;
    const it = cardapio.itens.find((i) => i.id === l.itemId);
    if (!it) continue;
    const base = emPence(it.preco);
    if (it.id === PREMIO_ACAI) acai = Math.max(acai, base);
    else if (it.categoria === PREMIO_CATEGORIA_BATATA) batata = Math.max(batata, base);
  }
  const falta = [acai ? null : "1 Açaí no Copo 750ml", batata ? null : "1 Batata Recheada"].filter((x): x is string => !!x);
  return { desconto: falta.length ? 0 : acai + batata, falta };
}

/**
 * Golden Ticket: o desconto vale em 1 produto só — o de maior valor no carrinho, com os adicionais dele.
 * Ex.: açaí de £10 com 50% sai por £5. Os outros itens e a entrega são cobrados normalmente.
 */
export function descontoUmItem(precosUnitarios: number[], pct: number) {
  const maior = Math.max(0, ...precosUnitarios.filter((n) => Number.isFinite(n)));
  return Math.round((maior * pct) / 100);
}
