import { NextResponse } from "next/server";
import { logado } from "@/lib/auth";
import { exec, lerConfig, salvarConfig } from "@/lib/db";
import { carnesDoPedido } from "@/lib/carnes";
import type { LinhaPedido } from "@/lib/cardapio";

export const dynamic = "force-dynamic";

/** Açougue que produz as carnes da ceia (WhatsApp para onde vai cada pedido). */
type Acougue = { nome: string; telefone: string };
/** Pedidos já mandados para o açougue: número -> quando. */
type Enviados = Record<string, string>;

const PADRAO: Acougue = { nome: "Açougue", telefone: "" };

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
