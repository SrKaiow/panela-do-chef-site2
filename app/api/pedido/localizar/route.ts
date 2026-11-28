import { NextResponse } from "next/server";
import { exec } from "@/lib/db";
import { permitir } from "@/lib/seguranca";

export const dynamic = "force-dynamic";

const digitos = (t: string) => t.replace(/\D/g, "").replace(/^44/, "0").replace(/^0*/, "");
const pcLimpo = (t: string) => t.replace(/\s+/g, "").toUpperCase();

/**
 * Achar o pedido de novo (o cliente fechou a página): telefone + postcode do pedido.
 * Pedir os dois evita que alguém veja o pedido de outra pessoa só sabendo o telefone. Só os últimos 2 dias.
 */
export async function POST(req: Request) {
  if (!(await permitir(req, "localizar-pedido", 10, 15 * 60))) return NextResponse.json({ erro: "Muitas tentativas. Espere uns minutos ou chame a gente no WhatsApp." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const tel = digitos(String(b.telefone ?? ""));
  const pc = pcLimpo(String(b.postcode ?? ""));
  if (tel.length < 9) return NextResponse.json({ erro: "Coloque o telefone que você usou no pedido." }, { status: 400 });
  if (pc.length < 5) return NextResponse.json({ erro: "Coloque o postcode do pedido." }, { status: 400 });
  const desde = new Date(Date.now() - 2 * 86400_000).toISOString();
  const r = await exec("SELECT numero, token, telefone, postcode, status, criado_em, retirada FROM pedidos WHERE criado_em >= ? AND status != 'cancelado' ORDER BY numero DESC LIMIT 400", [desde]);
  const achados = r.rows
    .filter((x) => digitos(String(x.telefone ?? "")).endsWith(tel.slice(-9)) && pcLimpo(String(x.postcode ?? "")) === pc)
    .slice(0, 5)
    .map((x) => ({ numero: Number(x.numero), token: String(x.token), status: String(x.status), criadoEm: String(x.criado_em), retirada: !!Number(x.retirada) }));
  if (!achados.length) return NextResponse.json({ erro: "Não achamos pedido com esse telefone e postcode nos últimos 2 dias. Confira os dados ou chame a gente no WhatsApp." }, { status: 404 });
  return NextResponse.json({ pedidos: achados });
}
