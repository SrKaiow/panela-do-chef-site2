import PagarCarteira from "@/components/PagarCarteira";
import { notFound } from "next/navigation";
import Link from "next/link";
import Rastreio from "@/components/Rastreio";
import { buscarPorToken, carimbosDoPedido, confirmarPagamentoCartao, pedidoJaAvaliado } from "@/lib/db";
import { lerFidelidade } from "@/lib/fidelidade";
import CartaoFidelidade from "@/components/CartaoFidelidade";
import CartaoObrigado from "@/components/CartaoObrigado";
import { situacaoAoVivo } from "@/lib/rastreio";
import { formatar } from "@/lib/cardapio";
import { getAjustes } from "@/lib/dados";
import { rotuloAgendado } from "@/lib/horario";
import { telefoneBonito, whatsappInternacional } from "@/lib/ajustes";
import { stripe } from "@/lib/stripe";
import { pedidoSquarePago, squareConfigurado } from "@/lib/square";
import Recarregar from "@/components/Recarregar";
import { avisarLojaNovoPedido } from "@/lib/avisoLoja";
import { emIngles, quandoEn } from "@/lib/natalEn";
import IdiomaPedido from "@/components/IdiomaPedido";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seu pedido | Panela do Chef", robots: { index: false } };


export default async function PaginaPedido(props: { params: Promise<{ token: string }>; searchParams: Promise<{ lang?: string; sessao?: string; cancelado?: string; pago?: string; orderId?: string; transactionId?: string }> }) {
  const params = await props.params;
  const searchParams = await props.searchParams;
  let pedido = await buscarPorToken(params.token);
  if (!pedido) notFound();

  // Voltou do Stripe: confere o pagamento direto com o Stripe (não depende só do webhook).
  if (pedido.pagamento === "cartao" && !pedido.pago && searchParams.sessao && searchParams.sessao === pedido.stripeSessao) {
    try {
      const s = await (await stripe()).checkout.sessions.retrieve(searchParams.sessao);
      if (s.payment_status === "paid") {
        await confirmarPagamentoCartao(pedido.numero);
        await avisarLojaNovoPedido(pedido.numero);
        pedido = (await buscarPorToken(params.token))!;
      }
    } catch (e) { console.error("[pedido] stripe", e); }
  }

  // Pago pela Square: confere direto na Square (o aviso do webhook pode chegar alguns segundos depois).
  if (pedido.pagamento === "cartao" && !pedido.pago && pedido.squarePedido && squareConfigurado()) {
    try {
      // A Square devolve o cliente com o id do pedido pago (orderId); confere esse e o original.
      const ids = [pedido.squarePedido, searchParams.orderId, searchParams.transactionId];
      if (await pedidoSquarePago(ids, pedido.numero, pedido.total, pedido.squarePedido)) {
        if (await confirmarPagamentoCartao(pedido.numero)) await avisarLojaNovoPedido(pedido.numero);
        pedido = (await buscarPorToken(params.token))!;
      }
    } catch (e) { console.error("[pedido] square", e); }
  }

  // Ceia em inglês (veio da página /natal em EN).
  const en = searchParams.lang === "en";
  const L = (pt: string, ing: string) => (en ? ing : pt);
  const t = (x: string) => (en ? emIngles(x) : x);
  const aguardando = pedido.status === "aguardando_pagamento";
  // Voltou da página de pagamento, mas a confirmação ainda não chegou: espera um pouco.
  const confirmando = aguardando && searchParams.pago === "1";
  const cancelado = pedido.status === "cancelado";
  const aoVivo = await situacaoAoVivo(pedido);
  const jaAvaliado = await pedidoJaAvaliado(pedido.numero);
  const loja = await getAjustes();
  const cartao = !aguardando && !cancelado ? await lerFidelidade().then((f) => carimbosDoPedido(pedido, f.meta, Math.round(f.minimo * 100))).catch(() => null) : null;

  return (
    <>
      {!en && pedido.itens.some((l) => l.itemId.startsWith("natal-")) && <IdiomaPedido />}
      <header className="topo">
        <div className="miolo">
          <Link href="/" style={{ textDecoration: "none" }}><img src="/fotos/logo-panela-do-chef.png" alt={loja.nome} style={{ width: 130, height: "auto", display: "block" }} /></Link>
          <h1 style={{ margin: 0, fontSize: "1.5rem" }}>
            {cancelado ? L("Pedido cancelado", "Order cancelled") : confirmando ? L("Confirmando o pagamento...", "Confirming your payment...") : aguardando ? L(`Falta só pagar: ${formatar(pedido.total)}`, `Last step: pay ${formatar(pedido.total)}`) : pedido.agendadoPara && ["novo", "confirmado"].includes(pedido.status) ? L(`Pedido nº ${pedido.numero} reservado!`, `Order #${pedido.numero} booked!`) : L(`Pedido nº ${pedido.numero} recebido!`, `Order #${pedido.numero} received!`)}
          </h1>
          <p className="slogan" style={{ margin: 0 }}>
            {cancelado && pedido.reembolso
              ? L(`Este pedido foi cancelado e devolvemos ${formatar(pedido.reembolso.valor)} no mesmo cartão que você usou. O valor costuma aparecer na sua conta em 3 a 5 dias úteis. Desculpe o transtorno! 🙏`, `This order was cancelled and we've refunded ${formatar(pedido.reembolso.valor)} to the card you used. It usually shows in your account within 3 to 5 working days. Sorry for the trouble! 🙏`)
              : cancelado
              ? L("Este pedido foi cancelado. Se tiver dúvida, fale com a gente no WhatsApp.", "This order was cancelled. Any questions? Message us on WhatsApp.")
              : confirmando
                ? L("Só um instante: estamos confirmando com o banco. Esta página atualiza sozinha.", "Just a moment: we're confirming with your bank. This page refreshes by itself.")
                : aguardando
                ? L("Seus dados já estão com a gente. É só tocar no botão e confirmar: o pedido vai na hora para a cozinha.", "We have your details. Just tap the button and confirm: your order goes straight to the kitchen.")
                : pedido.pagamento === "dinheiro"
                  ? `Tenha ${formatar(pedido.trocoPara ?? pedido.total)} em dinheiro para pagar ${pedido.retirada ? "na coleta" : "o entregador"}${pedido.trocoPara ? ` (troco de ${formatar(pedido.trocoPara - pedido.total)})` : ""}.`
                  : L("Pagamento confirmado. Obrigado!", "Payment confirmed. Thank you!")}
          </p>
        </div>
      </header>

      <main className="miolo" style={{ display: "grid", gap: 22, paddingBlock: "24px 80px" }}>
        {confirmando ? (
          <Recarregar segundos={4} vezes={15} />
        ) : aguardando ? (
          squareConfigurado() && pedido.squarePedido ? (
            <PagarCarteira en={en} token={pedido.token} total={pedido.total} link={pedido.linkPagamento} naEntrega={loja.pagamentos.dinheiro && !pedido.itens.some((l) => l.itemId.startsWith("natal-")) ? (pedido.retirada ? "coleta" : "entrega") : null} />
          ) : pedido.linkPagamento ? (
            <a href={pedido.linkPagamento} className="principal" style={{ textDecoration: "none" }}><span>{L("Pagar agora", "Pay now")}</span><span>{formatar(pedido.total)}</span></a>
          ) : (
            <Link href="/" className="principal" style={{ textDecoration: "none" }}><span>{L("Voltar e tentar de novo", "Go back and try again")}</span><span>→</span></Link>
          )
        ) : (
          !cancelado && <Rastreio en={en} token={pedido.token} inicial={aoVivo} nome={pedido.nome} jaAvaliado={jaAvaliado} />
        )}

        {!aguardando && !cancelado && !en && <CartaoObrigado nome={pedido.nome} />}
        {cartao && cartao.ganhou && cartao.carimbos > 0 && <CartaoFidelidade carimbos={cartao.carimbos} meta={cartao.meta} />}

        <section style={{ display: "grid", gap: 6 }}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>{L("Resumo", "Summary")}</h2>
          <div className="linhas">
            {pedido.itens.map((l, i) => (
              <div className="linha" key={i}>
                <div>
                  <div className="nome">{l.qtd}× {t(l.nome)}</div>
                  {l.detalhes.map((d) => <div className="det" key={d}>{t(d)}</div>)}
                  {l.obs && <div className="det">Obs.: {l.obs}</div>}
                </div>
                <div className="preco" style={{ fontWeight: 700 }}>{formatar(l.total)}</div>
              </div>
            ))}
          </div>
          <div className="totais preco" style={{ marginTop: 8 }}>
            <div><span>Subtotal</span><span>{formatar(pedido.subtotal)}</span></div>
            <div><span>{pedido.retirada ? L("Coleta na porta", "Collection") : L("Entrega", "Delivery")}</span><span>{pedido.freteRemovido > 0 ? <><s style={{ opacity: 0.6, marginRight: 6 }}>{formatar(pedido.freteRemovido)}</s>{L("Grátis", "Free")}</> : pedido.taxa ? formatar(pedido.taxa) : L("Grátis", "Free")}</span></div>
            {pedido.desconto ? <div><span>{L("Cupom", "Coupon")} {pedido.cupom}</span><span>−{formatar(pedido.desconto)}</span></div> : null}
            <div className="total"><span>Total</span><span>{formatar(pedido.total)}</span></div>
            <div style={{ color: "var(--texto-2)" }}><span>{L("Pagamento", "Payment")}</span><span>{pedido.pagamento === "dinheiro" ? (pedido.retirada ? L("Dinheiro na coleta", "Cash on collection") : L("Dinheiro na entrega", "Cash on delivery")) : pedido.pago ? L("Pago no site", "Paid online") : L("Pagamento pendente", "Payment pending")}</span></div>
          </div>
        </section>

        <section style={{ color: "var(--texto-2)" }}>
          {en ? <>Delivery to <strong style={{ color: "var(--texto)" }}>{pedido.nome}</strong>, {pedido.endereco}, {pedido.postcode}{pedido.agendadoPara ? <>, <strong style={{ color: "var(--texto)" }}>{quandoEn(pedido.agendadoPara)}</strong></> : null}.
            <br />Questions? WhatsApp <a href={`https://wa.me/${whatsappInternacional(loja.telefone)}`} target="_blank" rel="noreferrer">{telefoneBonito(loja.telefone)}</a>.
            <br />Keep this link: it's how you follow your order live.</> : <>
          {pedido.retirada ? <>Coleta na porta para <strong style={{ color: "var(--texto)" }}>{pedido.nome}</strong> · {pedido.postcode}</> : <>Entrega para <strong style={{ color: "var(--texto)" }}>{pedido.nome}</strong>, {pedido.endereco}, {pedido.postcode}</>}
          {pedido.agendadoPara ? <>, <strong style={{ color: "var(--texto)" }}>{rotuloAgendado(pedido.agendadoPara)}</strong></> : null}.
          <br />Dúvidas? WhatsApp <a href={`https://wa.me/${whatsappInternacional(loja.telefone)}`} target="_blank" rel="noreferrer">{telefoneBonito(loja.telefone)}</a>.
          <br />Guarde este link: é por ele que você acompanha o pedido ao vivo.
          </>}
        </section>
      </main>
    </>
  );
}
