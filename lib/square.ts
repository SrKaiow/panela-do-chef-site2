/**
 * Pagamento online pela Square (a mesma conta da maquininha).
 * O site cria o pedido na Square e manda o cliente para a página de pagamento dela
 * (cartão, Apple Pay, Google Pay). A confirmação vem por webhook e é conferida na API.
 *
 * Variáveis (Cloudflare → Variáveis e segredos):
 *   SQUARE_ACCESS_TOKEN            token de produção do app (developer.squareup.com)
 *   SQUARE_LOCATION_ID             id da loja (Locations)
 *   SQUARE_WEBHOOK_SIGNATURE_KEY   chave de assinatura do webhook
 *   SQUARE_AMBIENTE                "sandbox" para testes (padrão: produção)
 */

import type { LinhaPedido } from "./cardapio";
import { lerConfig, salvarConfig } from "./db";

export const squareConfigurado = () => !!(process.env.SQUARE_ACCESS_TOKEN && process.env.SQUARE_LOCATION_ID);

const base = () =>
  process.env.SQUARE_API_URL || (process.env.SQUARE_AMBIENTE === "sandbox" ? "https://connect.squareupsandbox.com" : "https://connect.squareup.com");

export class ErroSquare extends Error {
  constructor(public status: number, public detalhes: unknown) {
    super(`Square ${status}`);
  }
}

async function chamar<T>(caminho: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const r = await fetch(base() + caminho, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${process.env.SQUARE_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error("[square]", caminho, r.status, JSON.stringify(d).slice(0, 800));
    throw new ErroSquare(r.status, d);
  }
  return d as T;
}

const dinheiro = (pence: number) => ({ amount: pence, currency: "GBP" });

/** 07123 456789 -> +447123456789 */
function telefoneE164(tel: string) {
  let n = tel.replace(/\D/g, "");
  if (n.startsWith("00")) n = n.slice(2);
  if (n.startsWith("0")) n = "44" + n.slice(1);
  return "+" + n;
}

/** Itens do pedido no formato da Square (com a taxa de entrega como item). */
function itensSquare(linhas: LinhaPedido[], taxa: number) {
  const itens = linhas.map((l) => ({
    name: l.nome.slice(0, 500),
    quantity: String(l.qtd),
    base_price_money: dinheiro(l.unitario),
    ...(l.detalhes.length || l.obs ? { note: [...l.detalhes, l.obs ? `Obs.: ${l.obs}` : ""].filter(Boolean).join(" | ").slice(0, 2000) } : {}),
  }));
  if (taxa) itens.push({ name: "Taxa de entrega", quantity: "1", base_price_money: dinheiro(taxa) });
  return itens;
}

/** Cria o pedido na Square e devolve o link da página de pagamento. */
export async function criarPagamentoSquare(p: {
  numero: number;
  linhas: LinhaPedido[];
  taxa: number;
  total: number;
  voltarPara: string;
  telefone?: string;
  nome?: string;
  endereco?: string;
  postcode?: string;
  /** Desconto do cupom (pence) e o código. */
  desconto?: number;
  cupom?: string | null;
}) {
  const itens = itensSquare(p.linhas, p.taxa);

  const criar = (comDados: boolean) => chamar<{ payment_link: { id: string; url: string; order_id: string } }>("/v2/online-checkout/payment-links", {
    method: "POST",
    body: {
      // Mesmo pedido nunca gera dois links (se o cliente clicar duas vezes).
      idempotency_key: `panela-pedido-${p.numero}${comDados ? "" : "-simples"}`,
      description: `Panela do Chef · pedido #${p.numero}`,
      order: {
        location_id: process.env.SQUARE_LOCATION_ID,
        reference_id: String(p.numero),
        line_items: itens,
        metadata: { numero: String(p.numero) },
        ...descontosSquare(p.desconto, p.cupom),
      },
      checkout_options: {
        redirect_url: p.voltarPara,
        ask_for_shipping_address: false,
        accepted_payment_methods: { apple_pay: true, google_pay: true },
      },
      payment_note: `Panela do Chef - pedido #${p.numero}`,
      // Dados que o cliente já digitou no site: a Square não pede de novo.
      pre_populated_data: !comDados ? undefined : {
        ...(p.telefone ? { buyer_phone_number: telefoneE164(p.telefone) } : {}),
        ...(p.endereco && p.postcode
          ? {
              buyer_address: {
                address_line_1: p.endereco.slice(0, 120),
                postal_code: p.postcode,
                country: "GB",
                ...(p.nome ? { first_name: p.nome.split(" ")[0].slice(0, 60), last_name: p.nome.split(" ").slice(1).join(" ").slice(0, 60) || undefined } : {}),
              },
            }
          : {}),
      },
    },
  });
  let d;
  try {
    d = await criar(true);
  } catch (e) {
    // Telefone ou endereço que a Square não aceitou: cria sem os dados preenchidos (o cliente digita lá).
    if (e instanceof ErroSquare && e.status === 400) d = await criar(false);
    else throw e;
  }
  return { url: d.payment_link.url, orderId: d.payment_link.order_id, linkId: d.payment_link.id };
}

type Pagamento = { id: string; status: string; order_id?: string; amount_money?: { amount: number; currency: string }; total_money?: { amount: number } };

export type InfoPedidoSquare = { numero: number | null; pagoPence: number; quitado: boolean };

/**
 * Lê um pedido da Square: de qual pedido do site ele é (reference_id / metadata) e quanto foi pago
 * em pagamentos CONCLUÍDOS. Não confia em voltar da página de pagamento.
 * (Ao pagar, a Square pode registrar o pagamento num pedido com outro id; a referência continua a mesma.)
 */
export async function infoPedidoSquare(orderId: string): Promise<InfoPedidoSquare> {
  const d = await chamar<{
    order?: {
      reference_id?: string;
      metadata?: Record<string, string>;
      location_id?: string;
      tenders?: { payment_id?: string }[];
      net_amount_due_money?: { amount?: number };
    };
  }>(
    `/v2/orders/${encodeURIComponent(orderId)}`,
  );
  const o = d.order;
  if (!o || (process.env.SQUARE_LOCATION_ID && o.location_id && o.location_id !== process.env.SQUARE_LOCATION_ID)) return { numero: null, pagoPence: 0, quitado: false };
  const ref = Number(o.metadata?.numero ?? o.reference_id);
  const ids = (o.tenders ?? []).map((t) => t.payment_id).filter(Boolean) as string[];
  let pago = 0;
  for (const id of ids) {
    const p = await chamar<{ payment: Pagamento }>(`/v2/payments/${encodeURIComponent(id)}`);
    if (p.payment.status === "COMPLETED") pago += p.payment.amount_money?.amount ?? 0;
  }
  // Quitado: a Square diz que não falta nada a pagar (já conta descontos e vouchers aplicados por ela).
  const quitado = pago > 0 && (o.net_amount_due_money?.amount ?? 1) === 0;
  return { numero: Number.isFinite(ref) && ref > 0 ? ref : null, pagoPence: pago, quitado };
}

/** true se algum dos pedidos da Square informados pertence ao pedido do site e está pago por completo. */
export async function pedidoSquarePago(orderIds: (string | null | undefined)[], numero: number, totalPence: number, idOriginal?: string | null) {
  for (const id of [...new Set(orderIds.filter(Boolean) as string[])]) {
    if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) continue;
    try {
      const info = await infoPedidoSquare(id);
      const dele = id === idOriginal || info.numero === numero;
      if (dele && (info.pagoPence >= totalPence || info.quitado)) return true;
    } catch (e) {
      console.error("[square] conferir", id, e);
    }
  }
  return false;
}

/** Confere a assinatura do webhook da Square: base64(HMAC-SHA256(chave, url + corpo)). */
export async function assinaturaSquareValida(urlNotificacao: string, corpo: string, assinatura: string | null) {
  const chave = process.env.SQUARE_WEBHOOK_SIGNATURE_KEY;
  if (!chave || !assinatura) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(chave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(urlNotificacao + corpo)));
  let bin = "";
  for (const b of mac) bin += String.fromCharCode(b);
  const esperado = btoa(bin);
  // Comparação em tempo constante.
  if (esperado.length !== assinatura.length) return false;
  let dif = 0;
  for (let i = 0; i < esperado.length; i++) dif |= esperado.charCodeAt(i) ^ assinatura.charCodeAt(i);
  return dif === 0;
}

/* ------------------- Apple Pay / Google Pay direto no site ------------------- */

/** Id do app na Square (público): a Square devolve pelo próprio token. Fica guardado no banco. */
let appIdCache: string | null = null;
export async function appIdSquare(): Promise<string | null> {
  if (process.env.SQUARE_APPLICATION_ID) return process.env.SQUARE_APPLICATION_ID;
  if (appIdCache) return appIdCache;
  const salvo = await lerConfig<{ appId: string; token: string }>("square-app").catch(() => null);
  const marca = (process.env.SQUARE_ACCESS_TOKEN || "").slice(-6);
  if (salvo?.appId && salvo.token === marca) return (appIdCache = salvo.appId);
  try {
    const d = await chamar<{ client_id?: string }>("/oauth2/token/status", { method: "POST", body: {} });
    if (d.client_id) {
      appIdCache = d.client_id;
      await salvarConfig("square-app", { appId: d.client_id, token: marca });
    }
  } catch (e) {
    console.error("[square] app id", e);
  }
  return appIdCache;
}

/**
 * Registra o domínio do site na Apple Pay pela Square (precisa do arquivo de verificação no ar).
 * Feito uma vez por domínio; se falhar, tenta de novo depois de 1 hora.
 */
export async function garantirDominioApplePay(dominio: string) {
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(dominio) || dominio.endsWith("localhost")) return;
  const chave = "applepay-dominios";
  const estado = (await lerConfig<Record<string, { ok?: boolean; em?: number }>>(chave).catch(() => null)) ?? {};
  const atual = estado[dominio];
  if (atual?.ok || (atual?.em && Date.now() - atual.em < 3600_000)) return;
  let ok = false;
  try {
    const d = await chamar<{ status?: string }>("/v2/apple-pay/domains", { method: "POST", body: { domain_name: dominio } });
    ok = d.status === "VERIFIED";
  } catch (e) {
    console.error("[square] apple pay domínio", dominio, e);
  }
  await salvarConfig(chave, { ...estado, [dominio]: { ok, em: Date.now() } });
}

/**
 * Pedido próprio na Square para o pagamento pela carteira (o pedido do link de pagamento é da página
 * da Square e não aceita pagamento de fora: a Square autorizava e devolvia na hora).
 * Mesmo pedido do site = mesmo pedido na Square (idempotente).
 */
/** Desconto de cupom no pedido da Square (valor fixo no pedido todo). */
function descontosSquare(desconto?: number, cupom?: string | null) {
  if (!desconto || desconto <= 0) return {};
  return { discounts: [{ uid: "cupom", name: `Cupom ${cupom ?? ""}`.trim(), type: "FIXED_AMOUNT", amount_money: dinheiro(desconto), scope: "ORDER" }] };
}

export async function criarPedidoCarteira(p: { numero: number; linhas: LinhaPedido[]; taxa: number; desconto?: number; cupom?: string | null }) {
  const d = await chamar<{ order: { id: string; total_money?: { amount: number } } }>("/v2/orders", {
    method: "POST",
    body: {
      idempotency_key: `panela-carteira-${p.numero}`,
      order: {
        location_id: process.env.SQUARE_LOCATION_ID,
        reference_id: String(p.numero),
        line_items: itensSquare(p.linhas, p.taxa),
        metadata: { numero: String(p.numero) },
        ...descontosSquare(p.desconto, p.cupom),
      },
    },
  });
  return d.order;
}

/** Guarda o último erro da Square (para conferir pelo painel sem precisar dos logs). */
export async function registrarErroSquare(onde: string, e: unknown) {
  const detalhes = e instanceof ErroSquare ? { status: e.status, detalhes: e.detalhes } : { erro: String(e) };
  await salvarConfig("square-ultimo-erro", { onde, em: new Date().toISOString(), ...detalhes }).catch(() => {});
}

/** Cobra com o token da carteira (Apple Pay / Google Pay) gerado no navegador. */
export async function pagarComCarteira(p: { sourceId: string; numero: number; total: number; orderId: string | null }) {
  const d = await chamar<{ payment?: { id: string; status: string; order_id?: string; amount_money?: { amount: number } } }>("/v2/payments", {
    method: "POST",
    body: {
      source_id: p.sourceId,
      idempotency_key: `panela-${p.numero}-${crypto.randomUUID()}`.slice(0, 45),
      amount_money: dinheiro(p.total),
      location_id: process.env.SQUARE_LOCATION_ID,
      ...(p.orderId ? { order_id: p.orderId } : {}),
      reference_id: String(p.numero),
      note: `Panela do Chef - pedido #${p.numero}`,
      autocomplete: true,
    },
  });
  return d.payment;
}

export type TentativaSquare = { quando: string; status: string; valor: number; origem: string | null; carteira: string | null; bandeira: string | null; final: string | null; erros: string[]; pedidoSquare: string | null };

/** Pagamentos da Square com o mesmo valor, de 5 min antes do pedido até 2 dias depois (inclui os recusados e o motivo). */
export async function tentativasSquare(criadoEm: string, totalPence: number): Promise<TentativaSquare[]> {
  const ini = new Date(new Date(criadoEm).getTime() - 5 * 60_000).toISOString();
  const fim = new Date(Math.min(Date.now(), new Date(criadoEm).getTime() + 2 * 86_400_000)).toISOString();
  const loc = process.env.SQUARE_LOCATION_ID ? `&location_id=${encodeURIComponent(process.env.SQUARE_LOCATION_ID)}` : "";
  type P = {
    created_at: string; status: string; amount_money?: { amount: number }; source_type?: string; order_id?: string;
    wallet_details?: { brand?: string }; card_details?: { status?: string; card?: { card_brand?: string; last_4?: string }; errors?: { code?: string; detail?: string }[] };
  };
  const d = await chamar<{ payments?: P[] }>(`/v2/payments?begin_time=${encodeURIComponent(ini)}&end_time=${encodeURIComponent(fim)}&sort_order=ASC&limit=100${loc}`);
  return (d.payments ?? [])
    .filter((p) => p.amount_money?.amount === totalPence)
    .map((p) => ({
      quando: p.created_at,
      status: p.card_details?.status ?? p.status,
      valor: p.amount_money?.amount ?? 0,
      origem: p.source_type ?? null,
      carteira: p.wallet_details?.brand ?? null,
      bandeira: p.card_details?.card?.card_brand ?? null,
      final: p.card_details?.card?.last_4 ?? null,
      erros: (p.card_details?.errors ?? []).map((e) => [e.code, e.detail].filter(Boolean).join(": ")),
      pedidoSquare: p.order_id ?? null,
    }));
}


type PagamentoCompleto = { id: string; status: string; order_id?: string; created_at?: string; amount_money?: { amount: number }; refunded_money?: { amount: number } };

/** Pagamentos concluídos deste pedido na Square (pelo pedido salvo e, se preciso, procurando pela referência). */
async function pagamentosDoPedido(numero: number, orderId: string | null, criadoEm: string, total: number): Promise<PagamentoCompleto[]> {
  const achados = new Map<string, PagamentoCompleto>();
  if (orderId) {
    const d = await chamar<{ order?: { tenders?: { payment_id?: string }[] } }>(`/v2/orders/${encodeURIComponent(orderId)}`).catch(() => ({ order: undefined }));
    for (const t of d.order?.tenders ?? []) {
      if (!t.payment_id) continue;
      const p = await chamar<{ payment: PagamentoCompleto }>(`/v2/payments/${encodeURIComponent(t.payment_id)}`);
      if (p.payment.status === "COMPLETED") achados.set(p.payment.id, p.payment);
    }
  }
  if (achados.size === 0) {
    // Link de pagamento: a Square pode registrar o pagamento num pedido com outro id. Procura pelo valor e confere a referência.
    const ini = new Date(new Date(criadoEm).getTime() - 5 * 60_000).toISOString();
    const fim = new Date(Math.min(Date.now(), new Date(criadoEm).getTime() + 7 * 86_400_000)).toISOString();
    const loc = process.env.SQUARE_LOCATION_ID ? `&location_id=${encodeURIComponent(process.env.SQUARE_LOCATION_ID)}` : "";
    const d = await chamar<{ payments?: PagamentoCompleto[] }>(`/v2/payments?begin_time=${encodeURIComponent(ini)}&end_time=${encodeURIComponent(fim)}&sort_order=ASC&limit=100${loc}`);
    for (const p of d.payments ?? []) {
      if (p.status !== "COMPLETED" || p.amount_money?.amount !== total || !p.order_id) continue;
      const info = await infoPedidoSquare(p.order_id).catch(() => null);
      if (info?.numero === numero) achados.set(p.id, p);
    }
  }
  return [...achados.values()];
}

/**
 * Reembolsa na Square tudo o que foi pago neste pedido (devolve no mesmo cartão / Apple Pay / Google Pay).
 * Seguro repetir: usa chave fixa por pagamento e desconta o que já foi devolvido.
 */
export async function reembolsarPedidoSquare(p: { numero: number; orderId: string | null; criadoEm: string; total: number; motivo: string }) {
  const pagamentos = await pagamentosDoPedido(p.numero, p.orderId, p.criadoEm, p.total);
  if (!pagamentos.length) throw new Error("Não achei o pagamento deste pedido na Square. Faça o reembolso pelo app da Square.");
  let valor = 0;
  const ids: string[] = [];
  let status = "COMPLETED";
  for (const pg of pagamentos) {
    const falta = (pg.amount_money?.amount ?? 0) - (pg.refunded_money?.amount ?? 0);
    if (falta <= 0) continue;
    const r = await chamar<{ refund?: { id: string; status: string; amount_money?: { amount: number } } }>("/v2/refunds", {
      method: "POST",
      body: {
        idempotency_key: `reemb-${p.numero}-${pg.id}`.slice(0, 45),
        payment_id: pg.id,
        amount_money: dinheiro(falta),
        reason: `Panela do Chef #${p.numero}: ${p.motivo}`.slice(0, 192),
      },
    });
    if (r.refund) {
      valor += r.refund.amount_money?.amount ?? falta;
      ids.push(r.refund.id);
      if (r.refund.status !== "COMPLETED") status = r.refund.status;
    }
  }
  if (!ids.length) throw new Error("Este pedido já foi reembolsado na Square.");
  return { valor, status, ids, em: new Date().toISOString() };
}

/* ---------- Histórico de pedidos (trajetória do ano) ---------- */

export type PedidoHistorico = {
  id: string;
  criado: string;
  estado: string;
  fonte: string;
  ref: string | null;
  clienteId: string | null;
  nome: string | null;
  telefone: string | null;
  /** postcode do endereço de entrega (ou do cadastro do cliente), quando houver */
  postcode: string | null;
  total: number;
  pagamentos: string[];
  itens: [string, number][];
};

type OrdemSq = {
  id: string;
  created_at: string;
  state: string;
  reference_id?: string;
  customer_id?: string;
  source?: { name?: string };
  total_money?: { amount: number };
  tenders?: { type: string }[];
  line_items?: { name?: string; quantity?: string }[];
  fulfillments?: { pickup_details?: { recipient?: RecipienteSq }; delivery_details?: { recipient?: RecipienteSq }; shipment_details?: { recipient?: RecipienteSq } }[];
};
type RecipienteSq = { display_name?: string; phone_number?: string; address?: { postal_code?: string } };
type ClienteSq = { given_name?: string; family_name?: string; phone_number?: string; address?: { postal_code?: string } };

/** Todos os pedidos da Square desde uma data (só leitura), já com nome/telefone do cliente quando houver. */
export async function historicoPedidosSquare(desde: string): Promise<PedidoHistorico[]> {
  const ordens: OrdemSq[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 20; i++) {
    const d = await chamar<{ orders?: OrdemSq[]; cursor?: string }>("/v2/orders/search", {
      method: "POST",
      body: {
        location_ids: [process.env.SQUARE_LOCATION_ID],
        limit: 1000,
        cursor,
        query: { filter: { date_time_filter: { created_at: { start_at: desde } } }, sort: { sort_field: "CREATED_AT", sort_order: "ASC" } },
      },
    });
    ordens.push(...(d.orders ?? []));
    cursor = d.cursor;
    if (!cursor) break;
  }

  // Nome e telefone de quem tem cadastro (em lotes de 100).
  const ids = [...new Set(ordens.map((o) => o.customer_id).filter(Boolean) as string[])];
  const clientes: Record<string, { nome: string | null; telefone: string | null; postcode: string | null }> = {};
  for (let i = 0; i < ids.length; i += 100) {
    const d = await chamar<{ responses?: Record<string, { customer?: ClienteSq }> }>("/v2/customers/bulk-retrieve", {
      method: "POST",
      body: { customer_ids: ids.slice(i, i + 100) },
    }).catch(() => ({ responses: {} as Record<string, { customer?: ClienteSq }> }));
    for (const [id, r] of Object.entries(d.responses ?? {})) {
      const c = r.customer;
      if (c) clientes[id] = { nome: [c.given_name, c.family_name].filter(Boolean).join(" ") || null, telefone: c.phone_number ?? null, postcode: c.address?.postal_code ?? null };
    }
  }

  return ordens.map((o) => {
    const rec = o.fulfillments?.map((f) => f.pickup_details?.recipient ?? f.delivery_details?.recipient ?? f.shipment_details?.recipient).find(Boolean);
    const c = o.customer_id ? clientes[o.customer_id] : undefined;
    return {
      id: o.id,
      criado: o.created_at,
      estado: o.state,
      fonte: o.source?.name ?? "",
      ref: o.reference_id ?? null,
      clienteId: o.customer_id ?? null,
      nome: c?.nome ?? rec?.display_name ?? null,
      telefone: c?.telefone ?? rec?.phone_number ?? null,
      postcode: rec?.address?.postal_code ?? c?.postcode ?? null,
      total: o.total_money?.amount ?? 0,
      pagamentos: (o.tenders ?? []).map((t) => t.type),
      itens: (o.line_items ?? []).map((l) => [l.name ?? "", Number(l.quantity ?? 1)] as [string, number]),
    };
  });
}
