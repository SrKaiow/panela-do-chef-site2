import { NextResponse } from "next/server";
import { logado } from "@/lib/auth";
import { exec, lerConfig, salvarConfig, telefoneChave } from "@/lib/db";
import { instanteLondres } from "@/lib/horario";

export const dynamic = "force-dynamic";

/** Pedidos do dia para pedir avaliação: um por cliente (o mais recente), com quem já avaliou e a quem já mandamos. */
type Enviados = Record<string, string>;

/** Início e fim (UTC) de um dia de Londres "AAAA-MM-DD". */
function limitesDia(dia: string) {
  const [a, m, d] = dia.split("-").map(Number);
  const amanha = new Date(Date.UTC(a, m - 1, d + 1));
  return {
    ini: instanteLondres(a, m, d, 0).toISOString(),
    fim: instanteLondres(amanha.getUTCFullYear(), amanha.getUTCMonth() + 1, amanha.getUTCDate(), 0).toISOString(),
  };
}
const hojeLondres = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });

async function dados(dia: string) {
  const { ini, fim } = limitesDia(dia);
  const [r, av, enviados] = await Promise.all([
    exec(
      "SELECT numero, token, nome, telefone, criado_em, total, status FROM pedidos WHERE criado_em >= ? AND criado_em < ? AND status NOT IN ('cancelado','aguardando_pagamento') ORDER BY criado_em DESC",
      [ini, fim],
    ),
    exec("SELECT DISTINCT pedido_numero FROM avaliacoes WHERE pedido_numero IS NOT NULL"),
    lerConfig<Enviados>("feedback-enviados"),
  ]);
  const avaliados = new Set(av.rows.map((x) => Number(x.pedido_numero)));
  const porCliente = new Map<string, { numero: number; token: string; nome: string; telefone: string; criadoEm: string; status: string; pedidos: number[]; avaliou: boolean }>();
  for (const x of r.rows) {
    const tel = telefoneChave(String(x.telefone));
    if (!tel) continue;
    const c = porCliente.get(tel);
    if (c) { c.pedidos.push(Number(x.numero)); if (avaliados.has(Number(x.numero))) c.avaliou = true; continue; }
    porCliente.set(tel, {
      numero: Number(x.numero), token: String(x.token), nome: String(x.nome), telefone: tel, criadoEm: String(x.criado_em), status: String(x.status),
      pedidos: [Number(x.numero)], avaliou: avaliados.has(Number(x.numero)),
    });
  }
  const env = enviados ?? {};
  return {
    dia,
    clientes: [...porCliente.values()].map((c) => ({ ...c, enviadoEm: c.pedidos.map((n) => env[n]).find(Boolean) ?? null })),
  };
}

export async function GET(req: Request) {
  if (!(await logado("painel"))) return NextResponse.json({ erro: "Entre no painel." }, { status: 401 });
  const d = new URL(req.url).searchParams.get("dia");
  return NextResponse.json(await dados(d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : hojeLondres()));
}

/** { enviado: numero, dia } marca que a mensagem de avaliação foi mandada para esse pedido. */
export async function POST(req: Request) {
  if (!(await logado("painel"))) return NextResponse.json({ erro: "Entre no painel." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const n = Math.trunc(Number(b.enviado));
  if (n > 0) {
    const atual = (await lerConfig<Enviados>("feedback-enviados")) ?? {};
    if (b.desfazer) delete atual[n]; else atual[n] = new Date().toISOString();
    await salvarConfig("feedback-enviados", atual);
  }
  const dia = typeof b.dia === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.dia) ? b.dia : hojeLondres();
  return NextResponse.json(await dados(dia));
}
