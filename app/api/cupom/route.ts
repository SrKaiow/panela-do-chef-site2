import { NextResponse } from "next/server";
import { getAjustes } from "@/lib/dados";
import { acharCupom, normalizarCupom } from "@/lib/cupons";
import { acharVoucher } from "@/lib/retrospectiva";

export const dynamic = "force-dynamic";

/** Confere um cupom digitado no carrinho: { ok, codigo, pct } (presente do pódio: { premio }). */
export async function GET(req: Request) {
  const codigo = new URL(req.url).searchParams.get("codigo");
  const c = acharCupom((await getAjustes()).cupons, codigo);
  if (!c) {
    const v = await acharVoucher(codigo, null);
    if (v && "erro" in v) return NextResponse.json({ ok: false, erro: v.erro });
    if (v) return NextResponse.json({ ok: true, codigo: v.codigo, pct: v.pct, presente: true, premio: v.premio ?? null, umItem: !!v.umItem });
  }
  if (!c) return NextResponse.json({ ok: false, erro: normalizarCupom(codigo) ? "Cupom inválido ou expirado." : "Digite o cupom." });
  return NextResponse.json({ ok: true, codigo: normalizarCupom(c.codigo), pct: c.pct });
}
