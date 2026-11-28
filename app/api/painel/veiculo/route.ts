import { NextResponse } from "next/server";
import { logado } from "@/lib/auth";
import { lerConfig, salvarConfig } from "@/lib/db";
import { VEICULO_PADRAO, type Veiculo } from "@/lib/veiculo";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await logado("painel"))) return NextResponse.json({ erro: "Entre no painel." }, { status: 401 });
  return NextResponse.json({ ...VEICULO_PADRAO, ...((await lerConfig<Veiculo>("veiculo")) ?? {}) });
}

export async function POST(req: Request) {
  if (!(await logado("painel"))) return NextResponse.json({ erro: "Entre no painel." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const n = (v: unknown, min: number, max: number, padrao: number) => { const x = Number(String(v ?? "").replace(",", ".")); return x >= min && x <= max ? x : padrao; };
  const v: Veiculo = {
    precoLitro: n(b.precoLitro, 0.5, 5, VEICULO_PADRAO.precoLitro),
    milhasPorLitro: n(b.milhasPorLitro, 3, 30, VEICULO_PADRAO.milhasPorLitro),
    desgastePorMilha: n(b.desgastePorMilha, 0, 1, VEICULO_PADRAO.desgastePorMilha),
    fatorEstrada: n(b.fatorEstrada, 1, 2, VEICULO_PADRAO.fatorEstrada),
  };
  await salvarConfig("veiculo", v);
  return NextResponse.json(v);
}
