import { NextResponse } from "next/server";
import { logado } from "@/lib/auth";
import { historicoPedidosSquare } from "@/lib/square";

export const dynamic = "force-dynamic";

/**
 * Histórico de pedidos da Square desde dez/2025 (só leitura, só para o dono logado no painel).
 * Base para a "Sua trajetória 2026". ?de=AAAA-MM-DD muda o início; ?pagina=N (500 por página).
 */
export async function GET(req: Request) {
  if (!(await logado("painel"))) return NextResponse.json({ erro: "Entre de novo." }, { status: 401 });
  const u = new URL(req.url);
  const de = u.searchParams.get("de") ?? "2025-12-01";
  const pagina = Math.max(0, Number(u.searchParams.get("pagina") ?? 0) || 0);
  try {
    const todos = await historicoPedidosSquare(`${de}T00:00:00Z`);
    return NextResponse.json({ total: todos.length, pagina, pedidos: todos.slice(pagina * 500, pagina * 500 + 500) });
  } catch (e) {
    return NextResponse.json({ erro: String(e) }, { status: 500 });
  }
}
