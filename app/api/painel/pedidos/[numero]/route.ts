import { siteUrl } from "@/lib/site";
import { NextResponse } from "next/server";
import { logado } from "@/lib/auth";
import { STATUS, mudarStatus, registrarCancelamento, buscarPorNumero, marcarPago, marcarAviso, type Status, pedirImpressao, fretePedido, editarItensPedido, pagoPorTransferencia, exec, trocarDetalhesLinha } from "@/lib/db";
import { getCardapio } from "@/lib/dados";
import { validarCarrinho } from "@/lib/cardapio";
import { aoMudarStatus } from "@/lib/avisos";
import { coordenadasDoPostcode } from "@/lib/entrega";
import { reembolsarPedidoSquare, registrarErroSquare, ErroSquare } from "@/lib/square";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ numero: string }> }) {
  const params = await ctx.params;
  if (!(await logado("painel"))) return NextResponse.json({ erro: "Entre no painel de novo." }, { status: 401 });
  const numero = Number(params.numero);
  if (!Number.isInteger(numero)) return NextResponse.json({ erro: "Pedido inválido." }, { status: 400 });

  const b = await req.json();
  // Editar itens: { editarItens: { adicionar: LinhaCarrinho[], remover: number[] } } (preços calculados aqui, pelo cardápio).
  if (b.editarItens) {
    try {
      const adic = Array.isArray(b.editarItens.adicionar) ? b.editarItens.adicionar : [];
      const remover = (Array.isArray(b.editarItens.remover) ? b.editarItens.remover : []).map(Number).filter((n: number) => Number.isInteger(n) && n >= 0);
      // No painel pode pôr item marcado como esgotado no site (você pode ter na cozinha).
      const c = await getCardapio();
      const livre = {
        ...c,
        itens: c.itens.map((i) => ({ ...i, disponivel: true })),
        adicionais: Object.fromEntries(Object.entries(c.adicionais).map(([k, g]) => [k, { ...g, opcoes: g.opcoes.map((o) => ({ ...o, esgotado: false })) }])),
      };
      const linhas = adic.length ? validarCarrinho(livre, adic).linhas : [];
      const r = await editarItensPedido(numero, linhas, remover);
      return NextResponse.json({ ok: true, ...r });
    } catch (e) {
      return NextResponse.json({ erro: e instanceof Error ? e.message : "Não consegui editar o pedido." }, { status: 400 });
    }
  }
  // Trocar as observações de uma linha (recheio especial etc.): { detalhesLinha: { indice, detalhes: string[] } }.
  if (b.detalhesLinha && Array.isArray(b.detalhesLinha.detalhes)) {
    try {
      const linha = await trocarDetalhesLinha(numero, Number(b.detalhesLinha.indice), b.detalhesLinha.detalhes);
      return NextResponse.json({ ok: true, linha });
    } catch (e) {
      return NextResponse.json({ erro: e instanceof Error ? e.message : "Não consegui mudar." }, { status: 400 });
    }
  }
  if (b.frete === "tirar" || b.frete === "devolver") {
    try {
      await fretePedido(numero, b.frete === "tirar");
    } catch (e) {
      return NextResponse.json({ erro: e instanceof Error ? e.message : "Não consegui mudar o frete." }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  }
  // Cancelar com motivo e, se pago no cartão, reembolsar na Square primeiro (se o reembolso falhar, nada é cancelado).
  if (b.cancelar && typeof b.cancelar === "object") {
    const motivo = String(b.cancelar.motivo ?? "").trim().slice(0, 200) || "Sem motivo informado";
    const p = await buscarPorNumero(numero);
    if (!p) return NextResponse.json({ erro: "Pedido não encontrado." }, { status: 404 });
    let reembolso = null;
    if (b.cancelar.reembolsar === true && p.pagamento === "cartao" && p.pago) {
      try {
        reembolso = await reembolsarPedidoSquare({ numero, orderId: p.squarePedido, criadoEm: p.criadoEm, total: p.total, motivo });
      } catch (e) {
        await registrarErroSquare("reembolso", e);
        const det = e instanceof ErroSquare ? (e.detalhes as { errors?: { detail?: string }[] })?.errors?.[0]?.detail : null;
        const msg = e instanceof ErroSquare ? `A Square recusou o reembolso${det ? `: ${det}` : ""}.` : e instanceof Error ? e.message : "Não consegui reembolsar.";
        return NextResponse.json({ erro: `${msg} O pedido NÃO foi cancelado.` }, { status: 400 });
      }
    }
    await registrarCancelamento(numero, motivo, reembolso);
    await mudarStatus(numero, "cancelado");
    await aoMudarStatus(numero, "cancelado", siteUrl(req));
    return NextResponse.json({ ok: true, reembolso });
  }
  // Mudar entrega/coleta, endereço e dia combinado depois (pedido lançado pelo painel).
  if (b.entrega && typeof b.entrega === "object") {
    const e = b.entrega;
    const retirada = !!e.retirada;
    const postcode = retirada ? "" : String(e.postcode ?? "").toUpperCase().trim().slice(0, 10);
    const pos = retirada || !postcode ? null : await coordenadasDoPostcode(postcode).catch(() => null);
    const agendado = typeof e.agendadoPara === "string" && !isNaN(Date.parse(e.agendadoPara)) ? new Date(e.agendadoPara).toISOString() : null;
    await exec(
      "UPDATE pedidos SET retirada = ?, endereco = ?, postcode = ?, lat = ?, lng = ?, agendado_para = COALESCE(?, agendado_para), observacao = COALESCE(?, observacao) WHERE numero = ?",
      [retirada ? 1 : 0, retirada ? "Coleta na loja" : String(e.endereco ?? "").slice(0, 120), postcode, pos?.lat ?? null, pos?.lng ?? null, agendado,
        typeof e.observacao === "string" ? e.observacao.slice(0, 300) : null, numero],
    );
    if (typeof e.telefone === "string" && e.telefone.trim()) await exec("UPDATE pedidos SET telefone = ? WHERE numero = ?", [e.telefone.trim().slice(0, 20), numero]);
    return NextResponse.json({ ok: true, pos });
  }
  if (b.status !== undefined) {
    if (!STATUS.includes(b.status)) return NextResponse.json({ erro: "Status inválido." }, { status: 400 });
    await mudarStatus(numero, b.status as Status);
    await aoMudarStatus(numero, b.status as Status, siteUrl(req));
  }
  if (typeof b.pago === "boolean") await marcarPago(numero, b.pago);
  if (typeof b.nome === "string" && b.nome.trim()) await exec("UPDATE pedidos SET nome = ? WHERE numero = ?", [b.nome.trim().slice(0, 80), numero]);
  if (b.pagoTransferencia === true) await pagoPorTransferencia(numero);
  if (b.imprimirNaLoja === true) await pedirImpressao(numero);
  if (b.avisoManual === "saiu" || b.avisoManual === "chegando") await marcarAviso(numero, b.avisoManual);
  return NextResponse.json({ ok: true });
}
