import { NextResponse } from "next/server";
import { logado } from "@/lib/auth";
import { criarPedido, salvarPagamentoSquare } from "@/lib/db";
import { criarPagamentoSquare } from "@/lib/square";
import { getCardapio } from "@/lib/dados";
import { validarCarrinho, type LinhaCarrinho } from "@/lib/cardapio";

export const dynamic = "force-dynamic";

/**
 * Pedido lançado pela loja (cliente pediu pelo WhatsApp): mesmo cardápio e preços do site,
 * aceita item esgotado e coleta/agendamento livres. Pagamento fica pendente até você marcar pago.
 */
export async function POST(req: Request) {
  if (!(await logado("painel"))) return NextResponse.json({ erro: "Entre no painel." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const nome = String(b.nome ?? "").trim().slice(0, 80);
  const telefone = String(b.telefone ?? "").trim().slice(0, 20);
  const digitos = telefone.replace(/\D/g, "").length;
  if (!nome || (digitos > 0 && digitos < 10)) return NextResponse.json({ erro: "Nome e telefone." }, { status: 400 });
  const cartao = b.pagamento === "cartao";
  const cardapio = await getCardapio();
  const livre = { ...cardapio, itens: cardapio.itens.map((i) => ({ ...i, disponivel: true })) };
  let r;
  try {
    r = validarCarrinho(livre, (b.itens ?? []) as LinhaCarrinho[]);
  } catch (e) {
    return NextResponse.json({ erro: e instanceof Error ? e.message : "Itens inválidos." }, { status: 400 });
  }
  const retirada = !!b.retirada;
  const taxa = retirada ? 0 : Math.max(0, Math.round(Number(b.taxa ?? 0)));
  const agendadoPara = typeof b.agendadoPara === "string" && !isNaN(Date.parse(b.agendadoPara)) ? new Date(b.agendadoPara).toISOString() : null;
  const { numero, token } = await criarPedido({
    nome, telefone,
    endereco: retirada ? "Coleta na loja" : String(b.endereco ?? "").slice(0, 120),
    postcode: retirada ? "" : String(b.postcode ?? "").toUpperCase().slice(0, 10),
    observacao: String(b.observacao ?? "").slice(0, 300) || null,
    itens: r.linhas, subtotal: r.subtotal, taxa, total: r.subtotal + taxa,
    pagamento: cartao ? "cartao" : "dinheiro", trocoPara: null, pago: !!b.pago,
    status: cartao && !b.pago ? "aguardando_pagamento" : "novo", lat: null, lng: null, agendadoPara, distanciaM: null, retirada,
  });
  // Cartão: link de pagamento da Square; quando a pessoa pagar, o pedido confirma sozinho (como no site).
  let link: string | null = null;
  if (cartao && !b.pago) {
    const origem = new URL(req.url).origin;
    const sq = await criarPagamentoSquare({ numero, linhas: r.linhas, taxa, total: r.subtotal + taxa, voltarPara: `${origem}/pedido/${token}?pago=1`, telefone: telefone || undefined, nome });
    await salvarPagamentoSquare(numero, sq.orderId, sq.url);
    link = sq.url;
  }
  return NextResponse.json({ numero, token, total: r.subtotal + taxa, itens: r.linhas, link });
}
