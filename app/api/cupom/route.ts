import { NextResponse } from "next/server";
import { getAjustes } from "@/lib/dados";
import { acharCupom, normalizarCupom } from "@/lib/cupons";

export const dynamic = "force-dynamic";

/** Confere um cupom digitado no carrinho: { ok, codigo, pct }. */
export async function GET(req: Request) {
  const codigo = new URL(req.url).searchParams.get("codigo");
  const c = acharCupom((await getAjustes()).cupons, codigo);
  if (!c) return NextResponse.json({ ok: false, erro: normalizarCupom(codigo) ? "Cupom inválido ou expirado." : "Digite o cupom." });
  return NextResponse.json({ ok: true, codigo: normalizarCupom(c.codigo), pct: c.pct });
}
