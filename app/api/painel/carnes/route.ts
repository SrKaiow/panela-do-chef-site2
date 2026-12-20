import { NextResponse } from "next/server";
import { logado } from "@/lib/auth";
import { exec, lerConfig, salvarConfig } from "@/lib/db";
import { ehCarneNatal, ehKitNatal } from "@/lib/natal";
import type { LinhaPedido } from "@/lib/cardapio";

export const dynamic = "force-dynamic";

/** Açougue que produz as carnes da ceia (WhatsApp para onde vai cada pedido). */
type Acougue = { nome: string; telefone: string };
/** Pedidos já mandados para o açougue: número -> quando. */
type Enviados = Record<string, string>;
/** Uma carne para produzir: kg, detalhes (recheio) e de onde veio (avulsa ou extra de kit). */
export type LinhaCarne = { nome: string; kg: number; detalhes: string[]; origem: string | null };

const PADRAO: Acougue = { nome: "Açougue", telefone: "" };

/** "2× Picanha recheada, Costela desossada recheada" -> [["Picanha recheada", 2], ["Costela desossada recheada", 1]] */
function lerLista(txt: string): [string, number][] {
  return txt.split(", ").map((p) => {
    const m = p.match(/^(\d+)× (.+)$/);
    return m ? [m[2], Number(m[1])] : [p, 1];
  });
}

/** Carnes de um pedido: as avulsas e a carne extra escolhida dentro dos kits (a carne que já vem no kit fica de fora). */
function carnesDoPedido(itens: LinhaPedido[]): LinhaCarne[] {
  const out: LinhaCarne[] = [];
  for (const l of itens) {
    if (ehCarneNatal(l.itemId)) {
      // Peça inteira (~2,5kg): o nome do item diz o peso aproximado de cada peça.
      // Ou peso sob medida no nome (ex.: "Fraldinha recheada · 1,5kg").
      const peca = l.nome.match(/peça inteira ~?([\d,.]+)\s*kg/i) ?? l.nome.match(/· ([\d,.]+)\s*kg$/i);
      out.push({ nome: l.nome, kg: peca ? l.qtd * Number(peca[1].replace(",", ".")) : l.qtd, detalhes: l.detalhes, origem: null });
    } else if (ehKitNatal(l.itemId)) {
      const extra = l.detalhes.find((d) => /mais carne/i.test(d.split(":")[0]) && d.includes(": "));
      if (!extra) continue;
      const recheio = l.detalhes.filter((d) => /^(Recheio|Como quer receber a carne\?):/.test(d));
      const kit = l.nome.split(" · ")[0];
      for (const [nome, q] of lerLista(extra.slice(extra.indexOf(": ") + 2))) {
        out.push({ nome, kg: q * l.qtd, detalhes: recheio, origem: kit });
      }
    }
  }
  return out;
}

async function dados() {
  const r = await exec(
    "SELECT numero, criado_em, nome, itens, status, pago, agendado_para FROM pedidos WHERE (itens LIKE ? OR itens LIKE ?) AND status NOT IN ('cancelado','aguardando_pagamento') ORDER BY numero DESC LIMIT 500",
    ['%"natal-recheado-%', '%"natal-kit-%'],
  );
  const pedidos = r.rows
    .map((x) => {
      const carnes = carnesDoPedido(JSON.parse(String(x.itens)) as LinhaPedido[]);
      return {
        numero: Number(x.numero),
        criadoEm: String(x.criado_em),
        nome: String(x.nome),
        status: String(x.status),
        pago: Number(x.pago) === 1,
        agendadoPara: (x.agendado_para as string) ?? null,
        carnes,
        kg: carnes.reduce((s, c) => s + c.kg, 0),
      };
    })
    .filter((p) => p.carnes.length);
  const [acougue, enviados] = await Promise.all([lerConfig<Acougue>("carnes-acougue"), lerConfig<Enviados>("carnes-enviadas")]);
  return { pedidos, acougue: acougue ?? PADRAO, enviados: enviados ?? {} };
}

export async function GET() {
  if (!(await logado("painel"))) return NextResponse.json({ erro: "Entre no painel." }, { status: 401 });
  return NextResponse.json(await dados());
}

/** { acougue: {nome, telefone} } salva o contato; { enviado: numero, sim: boolean } marca/desmarca o envio; { enviados: [numeros] } marca vários. */
export async function POST(req: Request) {
  if (!(await logado("painel"))) return NextResponse.json({ erro: "Entre no painel." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  if (b.acougue) {
    const nome = String(b.acougue.nome ?? "").trim().slice(0, 60) || PADRAO.nome;
    const telefone = String(b.acougue.telefone ?? "").replace(/[^\d+]/g, "").slice(0, 20);
    if (telefone.replace(/\D/g, "").length < 10) return NextResponse.json({ erro: "Confira o número do WhatsApp." }, { status: 400 });
    await salvarConfig("carnes-acougue", { nome, telefone });
  }
  // lista completa mandada: marca de uma vez todos os pedidos dela
  if (Array.isArray(b.enviados) && b.enviados.length) {
    const atual = (await lerConfig<Enviados>("carnes-enviadas")) ?? {};
    const agora = new Date().toISOString();
    for (const x of b.enviados.slice(0, 500)) { const n = String(Math.trunc(Number(x))); if (n !== "NaN" && !atual[n]) atual[n] = agora; }
    await salvarConfig("carnes-enviadas", atual);
  }
  if (b.enviado != null) {
    const n = String(Math.trunc(Number(b.enviado)));
    const atual = (await lerConfig<Enviados>("carnes-enviadas")) ?? {};
    if (b.sim) atual[n] = new Date().toISOString();
    else delete atual[n];
    await salvarConfig("carnes-enviadas", atual);
  }
  return NextResponse.json(await dados());
}
