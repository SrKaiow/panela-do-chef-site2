import { NextResponse } from "next/server";
import { logado } from "@/lib/auth";
import { buscarPorNumero } from "@/lib/db";
import { tentativasSquare } from "@/lib/square";

export const dynamic = "force-dynamic";

/** Diagnóstico: as tentativas de pagamento na Square (aprovadas e recusadas) de um pedido do site, com o motivo. */
export async function GET(req: Request) {
  if (!(await logado("painel"))) return NextResponse.json({ erro: "Entre no painel." }, { status: 401 });
  const numero = Number(new URL(req.url).searchParams.get("numero"));
  const p = Number.isInteger(numero) ? await buscarPorNumero(numero) : null;
  if (!p) return NextResponse.json({ erro: "Pedido não encontrado." }, { status: 404 });
  try {
    return NextResponse.json({ numero, total: p.total, tentativas: await tentativasSquare(p.criadoEm, p.total) });
  } catch (e) {
    return NextResponse.json({ erro: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
