import { CARNES_DO_KIT, ehCarneNatal, ehKitNatal } from "./natal";
import type { LinhaPedido } from "./cardapio";
import type { LinhaCarne } from "./carnesTexto";

/** "2× Picanha recheada, Costela desossada recheada" -> [["Picanha recheada", 2], ["Costela desossada recheada", 1]] */
function lerLista(txt: string): [string, number][] {
  return txt.split(", ").map((p) => {
    const m = p.match(/^(\d+)× (.+)$/);
    return m ? [m[2], Number(m[1])] : [p, 1];
  });
}

/** Carnes de um pedido: as avulsas, a carne que já vem em cada kit e a carne extra escolhida dentro dos kits. */
export function carnesDoPedido(itens: LinhaPedido[]): LinhaCarne[] {
  const out: LinhaCarne[] = [];
  for (const l of itens) {
    if (ehCarneNatal(l.itemId)) {
      // Peça inteira (~2,5kg): o nome do item diz o peso aproximado de cada peça.
      // Ou peso sob medida no nome (ex.: "Fraldinha recheada · 1,5kg").
      const peca = l.nome.match(/peça inteira ~?([\d,.]+)\s*kg/i) ?? l.nome.match(/· ([\d,.]+)\s*kg$/i);
      out.push({ nome: l.nome, kg: peca ? l.qtd * Number(peca[1].replace(",", ".")) : l.qtd, detalhes: l.detalhes, origem: null });
    } else if (ehKitNatal(l.itemId)) {
      const kit = l.nome.split(" · ")[0];
      // a carne que já vem no kit (com o recheio escolhido para ela e o jeito de receber)
      const receber = l.detalhes.filter((d) => /^Como quer receber a carne\?:/.test(d));
      for (const c of CARNES_DO_KIT[l.itemId] ?? []) {
        const recheios = l.detalhes.filter((d) => {
          const k = d.split(":")[0].trim();
          return /^recheio/i.test(k) && d.includes(": ") && (/^recheio$/i.test(k) || !!c.recheio?.test(k));
        });
        const pecas = c.pecas ? c.pecas * l.qtd : undefined;
        out.push({ nome: c.nome, kg: c.kg ? c.kg * l.qtd : (pecas ?? 0) * (c.kgAprox ?? 0), pecas, detalhes: [...recheios, ...receber], origem: kit, doKit: true });
      }
      const extra = l.detalhes.find((d) => /mais carne/i.test(d.split(":")[0]) && d.includes(": "));
      if (!extra) continue;
      const recheio = l.detalhes.filter((d) => /^(Recheio|Como quer receber a carne\?):/.test(d));
      for (const [nome, q] of lerLista(extra.slice(extra.indexOf(": ") + 2))) {
        out.push({ nome, kg: q * l.qtd, detalhes: recheio, origem: kit });
      }
    }
  }
  return out;
}

