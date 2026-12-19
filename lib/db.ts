import { createClient, type Client } from "@libsql/client";
import { randomBytes } from "crypto";
import type { LinhaPedido } from "./cardapio";

let client: Client | null = null;

async function preparar(c: Client) {
  await c.execute(`CREATE TABLE IF NOT EXISTS pedidos (
    numero INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT NOT NULL UNIQUE,
    criado_em TEXT NOT NULL,
    nome TEXT NOT NULL,
    telefone TEXT NOT NULL,
    endereco TEXT NOT NULL,
    postcode TEXT NOT NULL,
    observacao TEXT,
    itens TEXT NOT NULL,
    subtotal INTEGER NOT NULL,
    taxa INTEGER NOT NULL,
    total INTEGER NOT NULL,
    pagamento TEXT NOT NULL,
    troco_para INTEGER,
    pago INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'novo',
    stripe_sessao TEXT
  )`);
  // Colunas novas (rastreio). ALTER falha se já existir; ignoramos.
  for (const col of [
    "lat REAL", "lng REAL", "status_em TEXT",
    "avisado_saiu INTEGER NOT NULL DEFAULT 0", "avisado_chegando INTEGER NOT NULL DEFAULT 0",
    "agendado_para TEXT", "distancia_m INTEGER", "aceito_em TEXT", "preparo_em TEXT", "saiu_em TEXT", "entregue_em TEXT",
    "avisado_loja INTEGER NOT NULL DEFAULT 0",
    "square_pedido TEXT", "link_pagamento TEXT",
    "a_caminho_em TEXT",
    "retirada INTEGER NOT NULL DEFAULT 0",
    "imprimir_pedido TEXT",
    "push_chegando INTEGER NOT NULL DEFAULT 0",
    "atraso_min INTEGER NOT NULL DEFAULT 0", "atraso_motivo TEXT", "atraso_em TEXT", "atraso_lat REAL", "atraso_lng REAL",
    // Frete tirado pela loja (pence): o pedido fica com entrega grátis e o ticket mostra o valor riscado.
    "frete_removido INTEGER NOT NULL DEFAULT 0",
    // Cancelamento: motivo escolhido no painel e o reembolso feito na Square (JSON).
    "cancel_motivo TEXT", "reembolso TEXT",
    // Cupom usado no pedido e o desconto (pence) já descontado do total.
    "cupom TEXT", "desconto INTEGER NOT NULL DEFAULT 0",
  ]) {
    try { await c.execute(`ALTER TABLE pedidos ADD COLUMN ${col}`); } catch {}
  }
  await c.execute(`CREATE TABLE IF NOT EXISTS avaliacoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    criado_em TEXT NOT NULL,
    nome TEXT NOT NULL,
    local TEXT,
    nota INTEGER NOT NULL,
    texto TEXT NOT NULL,
    pedido_numero INTEGER,
    status TEXT NOT NULL DEFAULT 'pendente',
    foto TEXT
  )`);
  // Avaliações criadas antes da foto do pedido.
  try { await c.execute("ALTER TABLE avaliacoes ADD COLUMN foto TEXT"); } catch {}
  // Foto de perfil do cliente na avaliação.
  try { await c.execute("ALTER TABLE avaliacoes ADD COLUMN avatar TEXT"); } catch {}
  // Do que é a avaliação quando não é pedido do site (ex.: "Almoço · Costela no bafo").
  try { await c.execute("ALTER TABLE avaliacoes ADD COLUMN assunto TEXT"); } catch {}
  await c.execute(`CREATE TABLE IF NOT EXISTS config (
    chave TEXT PRIMARY KEY,
    valor TEXT NOT NULL,
    atualizado_em TEXT NOT NULL
  )`);
  await c.execute(`CREATE TABLE IF NOT EXISTS fotos (
    id TEXT PRIMARY KEY,
    tipo TEXT NOT NULL,
    dados BLOB NOT NULL,
    criado_em TEXT NOT NULL
  )`);
  await c.execute(`CREATE TABLE IF NOT EXISTS entregador_local (
    id INTEGER PRIMARY KEY,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    precisao REAL,
    atualizado_em TEXT NOT NULL
  )`);
  await c.execute(`CREATE TABLE IF NOT EXISTS limites (
    chave TEXT NOT NULL,
    janela INTEGER NOT NULL,
    n INTEGER NOT NULL,
    expira INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (chave, janela)
  )`);
  // Quem está com o site aberto agora (id anônimo do navegador + último sinal, em ms).
  await c.execute(`CREATE TABLE IF NOT EXISTS online (
    visitante TEXT PRIMARY KEY,
    visto_em INTEGER NOT NULL
  )`);
  // Visitas ao site: um registro por visitante (id anônimo do navegador) por dia.
  await c.execute(`CREATE TABLE IF NOT EXISTS visitas (
    dia TEXT NOT NULL,
    visitante TEXT NOT NULL,
    vezes INTEGER NOT NULL DEFAULT 1,
    primeira TEXT NOT NULL,
    ultima TEXT NOT NULL,
    PRIMARY KEY (dia, visitante)
  )`);
  // Gastos da semana (mercado, combustível...) para o relatório semanal.
  await c.execute(`CREATE TABLE IF NOT EXISTS gastos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    data TEXT NOT NULL,
    categoria TEXT NOT NULL,
    descricao TEXT NOT NULL DEFAULT '',
    valor INTEGER NOT NULL,
    criado_em TEXT NOT NULL
  )`);
  // Notificação no celular do cliente (Web Push): um aparelho por linha, ligado a um pedido.
  await c.execute(`CREATE TABLE IF NOT EXISTS push_inscricoes (
    endpoint TEXT PRIMARY KEY,
    numero INTEGER NOT NULL,
    criado_em TEXT NOT NULL,
    titulo TEXT,
    corpo TEXT,
    url TEXT
  )`);
  // Clientes a pagar (fiado / semanal): cada cliente tem uma conta com lançamentos.
  await c.execute(`CREATE TABLE IF NOT EXISTS contas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    telefone TEXT NOT NULL DEFAULT '',
    obs TEXT NOT NULL DEFAULT '',
    semanal INTEGER NOT NULL DEFAULT 0,
    criado_em TEXT NOT NULL,
    arquivado INTEGER NOT NULL DEFAULT 0
  )`);
  await c.execute(`CREATE TABLE IF NOT EXISTS contas_lancamentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conta_id INTEGER NOT NULL,
    tipo TEXT NOT NULL,
    valor INTEGER NOT NULL,
    descricao TEXT NOT NULL DEFAULT '',
    data TEXT NOT NULL,
    criado_em TEXT NOT NULL,
    pedido INTEGER
  )`);
  try { await c.execute("ALTER TABLE contas_lancamentos ADD COLUMN pedido INTEGER"); } catch {}
  // Frete tirado de um pedido na conta (ex.: dois pedidos para o mesmo lugar), em pence.
  try { await c.execute("ALTER TABLE contas_lancamentos ADD COLUMN frete_removido INTEGER NOT NULL DEFAULT 0"); } catch {}
  // Cartão fidelidade: quantos brindes o cliente (pelo telefone) já resgatou.
  await c.execute(`CREATE TABLE IF NOT EXISTS fidelidade (
    telefone TEXT PRIMARY KEY,
    resgatados INTEGER NOT NULL DEFAULT 0,
    atualizado_em TEXT NOT NULL
  )`);
}

/**
 * Versão do esquema do banco. Quando mudar algo em preparar() (tabela ou coluna nova), troque este valor.
 * Com a versão em dia, um servidor novo da Cloudflare só faz 1 consulta para começar (antes eram ~30,
 * e o "Error 1102 - Worker exceeded resource limits" aparecia quando muitos começavam ao mesmo tempo).
 */
const VERSAO_ESQUEMA = "2026-12-19-cupom-cancelamento";

async function prepararRapido(c: Client) {
  try {
    const r = await c.execute("SELECT valor FROM config WHERE chave = 'esquema'");
    if (r.rows[0]?.valor === VERSAO_ESQUEMA) return;
  } catch {
    /* banco novo: segue para o preparo completo */
  }
  await preparar(c);
  await c.execute({
    sql: "INSERT INTO config (chave, valor, atualizado_em) VALUES ('esquema', ?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor, atualizado_em = excluded.atualizado_em",
    args: [VERSAO_ESQUEMA, new Date().toISOString()],
  });
}

/**
 * Na Cloudflare um mesmo servidor atende muitos pedidos. Nada de promessa compartilhada entre eles:
 * se o celular de um cliente cai no meio (4G), a consulta dele pode ficar pendurada para sempre e
 * travar todo mundo que esperasse a mesma promessa ("Worker threw exception" em todo o site).
 * Por isso: cada consulta tem prazo; se travar, o cliente do banco é recriado e tenta de novo uma vez.
 */
let preparado = false;
function cliente() {
  if (!client) {
    client = createClient({
      url: process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL || "file:pedidos.db",
      authToken: process.env.DATABASE_AUTH_TOKEN || process.env.DATABASE_TOKEN || process.env.TURSO_AUTH_TOKEN || undefined,
    });
  }
  return client;
}
function comPrazo<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<T>((_, falha) => { t = setTimeout(() => falha(new Error("banco demorou")), ms); })]).finally(() => clearTimeout(t));
}
async function rodar(sql: string, args: (string | number | null | Uint8Array)[]) {
  for (let tentativa = 0; ; tentativa++) {
    try {
      const c = cliente();
      if (!preparado) {
        await comPrazo(prepararRapido(c), 15000);
        preparado = true;
      }
      return await comPrazo(c.execute({ sql, args }), 10000);
    } catch (e) {
      // Só repete leitura (ou o preparo): uma gravação que travou pode ter entrado, e repetir duplicaria o pedido.
      const leitura = /^\s*select/i.test(sql) || !preparado;
      if (tentativa >= 1 || !leitura) {
        if (!leitura) { try { client?.close(); } catch { /* já fechado */ } client = null; }
        throw e;
      }
      console.error("[db] recriando conexão:", e instanceof Error ? e.message : e);
      try { client?.close(); } catch { /* já fechado */ }
      client = null;
    }
  }
}

export async function exec(sql: string, args: (string | number | null)[] = []) {
  return rodar(sql, args);
}

/* ------------------------------ Pedidos ------------------------------ */

export const STATUS = ["aguardando_pagamento", "novo", "confirmado", "preparando", "saiu", "entregue", "cancelado"] as const;
export type Status = (typeof STATUS)[number];

export type Reembolso = { valor: number; status: string; em: string; ids: string[] };

export type Pedido = {
  cupom?: string | null;
  desconto?: number;
  cancelMotivo?: string | null;
  reembolso?: Reembolso | null;
  numero: number;
  token: string;
  criadoEm: string;
  nome: string;
  telefone: string;
  endereco: string;
  postcode: string;
  observacao: string | null;
  itens: LinhaPedido[];
  subtotal: number;
  taxa: number;
  /** Frete que a loja tirou deste pedido (pence); 0 = cobrado normal. */
  freteRemovido: number;
  total: number;
  pagamento: "dinheiro" | "cartao";
  trocoPara: number | null;
  pago: boolean;
  status: Status;
  statusEm: string | null;
  stripeSessao: string | null;
  /** Id do pedido na Square, quando o pagamento online é pela Square. */
  squarePedido: string | null;
  /** Link da página de pagamento (para tentar de novo). */
  linkPagamento: string | null;
  lat: number | null;
  lng: number | null;
  avisadoSaiu: boolean;
  avisadoChegando: boolean;
  agendadoPara: string | null;
  distanciaM: number | null;
  aceitoEm: string | null;
  preparoEm: string | null;
  saiuEm: string | null;
  entregueEm: string | null;
  /** Quando o entregador tocou "Ir para este cliente" (a entrega que está sendo feita agora). */
  aCaminhoEm: string | null;
  /** Imprevisto avisado pelo entregador (trânsito, acidente...): minutos a mais, motivo e onde foi. */
  atraso: { minutos: number; motivo: string; em: string; lat: number | null; lng: number | null } | null;
  /** Cliente vem buscar na porta (sem entrega e sem taxa). */
  retirada: boolean;
  /** Pedido de impressão feito pelo celular/Telegram: o computador da loja imprime quando vê. */
  imprimirPedido: string | null;
  /** Lançado em "Clientes a pagar" (só no painel/entregador). */
  naConta?: boolean;
};

const numOuNull = (v: unknown) => (v == null ? null : Number(v));

function linhaParaPedido(r: Record<string, unknown>): Pedido {
  return {
    numero: Number(r.numero),
    token: String(r.token),
    criadoEm: String(r.criado_em),
    nome: String(r.nome),
    telefone: String(r.telefone),
    endereco: String(r.endereco),
    postcode: String(r.postcode),
    observacao: (r.observacao as string) ?? null,
    itens: JSON.parse(String(r.itens)),
    subtotal: Number(r.subtotal),
    taxa: Number(r.taxa),
    freteRemovido: Number(r.frete_removido ?? 0),
    total: Number(r.total),
    pagamento: r.pagamento as Pedido["pagamento"],
    trocoPara: numOuNull(r.troco_para),
    pago: Number(r.pago) === 1,
    status: r.status as Status,
    statusEm: (r.status_em as string) ?? null,
    stripeSessao: (r.stripe_sessao as string) ?? null,
    squarePedido: (r.square_pedido as string) ?? null,
    cancelMotivo: (r.cancel_motivo as string) ?? null,
    cupom: (r.cupom as string) ?? null,
    desconto: Number(r.desconto ?? 0),
    reembolso: r.reembolso ? (JSON.parse(String(r.reembolso)) as Reembolso) : null,
    linkPagamento: (r.link_pagamento as string) ?? null,
    lat: numOuNull(r.lat),
    lng: numOuNull(r.lng),
    avisadoSaiu: Number(r.avisado_saiu) === 1,
    avisadoChegando: Number(r.avisado_chegando) === 1,
    agendadoPara: (r.agendado_para as string) ?? null,
    distanciaM: numOuNull(r.distancia_m),
    aceitoEm: (r.aceito_em as string) ?? null,
    preparoEm: (r.preparo_em as string) ?? null,
    saiuEm: (r.saiu_em as string) ?? null,
    entregueEm: (r.entregue_em as string) ?? null,
    aCaminhoEm: (r.a_caminho_em as string) ?? null,
    retirada: Number(r.retirada ?? 0) === 1,
    imprimirPedido: (r.imprimir_pedido as string) ?? null,
    atraso: r.atraso_em
      ? { minutos: Number(r.atraso_min) || 0, motivo: String(r.atraso_motivo ?? "transito"), em: String(r.atraso_em), lat: numOuNull(r.atraso_lat), lng: numOuNull(r.atraso_lng) }
      : null,
  };
}

type NovoPedido = Omit<Pedido, "cupom" | "desconto" | "cancelMotivo" | "reembolso" | "numero" | "token" | "criadoEm" | "stripeSessao" | "squarePedido" | "linkPagamento" | "statusEm" | "avisadoSaiu" | "avisadoChegando" | "aceitoEm" | "preparoEm" | "saiuEm" | "entregueEm" | "aCaminhoEm" | "atraso" | "imprimirPedido" | "naConta" | "freteRemovido">;

export async function criarPedido(p: NovoPedido) {
  const token = randomBytes(12).toString("base64url");
  const agora = new Date().toISOString();
  const r = await exec(
    `INSERT INTO pedidos (token, criado_em, nome, telefone, endereco, postcode, observacao, itens, subtotal, taxa, total, pagamento, troco_para, pago, status, status_em, lat, lng, agendado_para, distancia_m, retirada)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING numero`,
    [token, agora, p.nome, p.telefone, p.endereco, p.postcode, p.observacao, JSON.stringify(p.itens),
      p.subtotal, p.taxa, p.total, p.pagamento, p.trocoPara, p.pago ? 1 : 0, p.status, agora, p.lat, p.lng, p.agendadoPara, p.distanciaM, p.retirada ? 1 : 0],
  );
  return { numero: Number(r.rows[0].numero), token };
}

export async function buscarPorToken(token: string) {
  const r = await exec("SELECT * FROM pedidos WHERE token = ?", [token]);
  return r.rows[0] ? linhaParaPedido(r.rows[0] as Record<string, unknown>) : null;
}

export async function buscarPorNumero(numero: number) {
  const r = await exec("SELECT * FROM pedidos WHERE numero = ?", [numero]);
  return r.rows[0] ? linhaParaPedido(r.rows[0] as Record<string, unknown>) : null;
}

export async function listarPedidos(limite = 200) {
  const r = await exec("SELECT * FROM pedidos ORDER BY numero DESC LIMIT ?", [limite]);
  return r.rows.map((x) => linhaParaPedido(x as Record<string, unknown>));
}

export async function listarPorStatus(status: Status[]) {
  const r = await exec(`SELECT * FROM pedidos WHERE status IN (${status.map(() => "?").join(",")}) ORDER BY numero ASC`, status);
  return r.rows.map((x) => linhaParaPedido(x as Record<string, unknown>));
}

const COLUNA_DO_STATUS: Partial<Record<Status, string>> = {
  confirmado: "aceito_em",
  preparando: "preparo_em",
  saiu: "saiu_em",
  entregue: "entregue_em",
};

export async function registrarCupom(numero: number, cupom: string, desconto: number) {
  await exec("UPDATE pedidos SET cupom = ?, desconto = ? WHERE numero = ?", [cupom, desconto, numero]);
}

/** Guarda o motivo do cancelamento e o reembolso feito (se houve). */
export async function registrarCancelamento(numero: number, motivo: string, reembolso: Reembolso | null) {
  await exec("UPDATE pedidos SET cancel_motivo = ?, reembolso = COALESCE(?, reembolso) WHERE numero = ?", [motivo.slice(0, 200), reembolso ? JSON.stringify(reembolso) : null, numero]);
}

export async function mudarStatus(numero: number, status: Status) {
  const agora = new Date().toISOString();
  const col = COLUNA_DO_STATUS[status];
  await exec(
    `UPDATE pedidos SET status = ?, status_em = ?${col ? `, ${col} = COALESCE(${col}, ?)` : ""} WHERE numero = ?`,
    col ? [status, agora, agora, numero] : [status, agora, numero],
  );
}

/**
 * Quantos pedidos estão na frente deste na cozinha: os que chegaram antes e ainda não saíram.
 * Pedidos agendados para mais tarde só entram na fila quando chega a hora deles.
 */
/** Pedidos na frente na cozinha. Encomendas da Ceia de Natal não entram na conta (são para outro dia). */
export async function pedidosNaFrente(p: Pedido) {
  const agora = new Date().toISOString();
  const r = await exec(
    `SELECT COUNT(*) AS n FROM pedidos
     WHERE status IN ('novo','confirmado','preparando')
       AND numero <> ?
       AND COALESCE(agendado_para, criado_em) < ?
       AND COALESCE(agendado_para, criado_em) <= ?
       AND itens NOT LIKE '%"itemId":"natal-%'`,
    [p.numero, p.agendadoPara ?? p.criadoEm, agora],
  );
  return Number(r.rows[0]?.n ?? 0);
}

/* ------------------------------ Configurações ------------------------------ */

export async function lerConfig<T>(chave: string): Promise<T | null> {
  const r = await exec("SELECT valor FROM config WHERE chave = ?", [chave]);
  return r.rows[0] ? (JSON.parse(String(r.rows[0].valor)) as T) : null;
}

export async function salvarConfig(chave: string, valor: unknown) {
  await exec(
    `INSERT INTO config (chave, valor, atualizado_em) VALUES (?, ?, ?)
     ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor, atualizado_em = excluded.atualizado_em`,
    [chave, JSON.stringify(valor), new Date().toISOString()],
  );
}

/* ---------------------------------- Fotos ---------------------------------- */

export async function salvarFoto(tipo: string, dados: Uint8Array) {
  const id = randomBytes(9).toString("base64url");
  await rodar("INSERT INTO fotos (id, tipo, dados, criado_em) VALUES (?, ?, ?, ?)", [id, tipo, dados, new Date().toISOString()]);
  return id;
}

export async function lerFoto(id: string) {
  const r = await exec("SELECT tipo, dados FROM fotos WHERE id = ?", [id]);
  const x = r.rows[0];
  if (!x) return null;
  const d = x.dados as unknown;
  const bytes = d instanceof ArrayBuffer ? new Uint8Array(d) : (d as Uint8Array);
  return { tipo: String(x.tipo), dados: bytes };
}

export async function apagarFoto(id: string) {
  await exec("DELETE FROM fotos WHERE id = ?", [id]);
}

/**
 * Tira (ou devolve) o frete de um pedido de entrega: total vira só o valor dos itens.
 * Pedido já pago no cartão não muda (o dinheiro já foi cobrado; aí é reembolso na Square).
 * Se o pedido estiver na conta de um cliente a pagar, o lançamento acompanha.
 */
export async function fretePedido(numero: number, tirar: boolean) {
  const r = await exec("SELECT taxa, frete_removido, retirada, pagamento, pago FROM pedidos WHERE numero = ?", [numero]);
  const p = r.rows[0];
  if (!p) throw new Error("Pedido não encontrado.");
  if (p.pagamento === "cartao" && Number(p.pago) === 1) throw new Error("Esse pedido já foi pago no cartão. Para devolver o frete, faça um reembolso parcial na Square.");
  const taxa = Number(p.taxa), ja = Number(p.frete_removido ?? 0);
  if (tirar) {
    if (Number(p.retirada) === 1 || taxa <= 0) throw new Error("Esse pedido não tem frete.");
    await exec("UPDATE pedidos SET frete_removido = ?, taxa = 0, total = total - ? WHERE numero = ? AND frete_removido = 0", [taxa, taxa, numero]);
    await exec("UPDATE contas_lancamentos SET valor = valor - ? WHERE pedido = ? AND tipo = 'compra' AND frete_removido = 0 AND valor > ?", [taxa, numero, taxa]).catch(() => {});
  } else if (ja > 0) {
    await exec("UPDATE pedidos SET taxa = ?, total = total + ?, frete_removido = 0 WHERE numero = ? AND frete_removido = ?", [ja, ja, numero, ja]);
    await exec("UPDATE contas_lancamentos SET valor = valor + ? WHERE pedido = ? AND tipo = 'compra' AND frete_removido = 0", [ja, numero]).catch(() => {});
  }
}

/**
 * Edita os itens de um pedido em aberto (pedido por telefone depois de fechar no site).
 * - Dinheiro / na conta: soma ou tira itens do próprio pedido e recalcula o total.
 * - Já pago no cartão: o que for adicionado vira um pedido complementar "a pagar na entrega", ligado a este.
 * Devolve o pedido mexido (ou o complemento criado).
 */
/** Troca só as observações de uma linha (ex.: recheio especial combinado com o cliente). Preço não muda. */
export async function trocarDetalhesLinha(numero: number, indice: number, detalhes: string[]) {
  const p = await buscarPorNumero(numero);
  if (!p) throw new Error("Pedido não encontrado.");
  if (!p.itens[indice]) throw new Error("Item não encontrado no pedido.");
  const itens = p.itens.map((l, i) => (i === indice ? { ...l, detalhes: detalhes.map((d) => String(d).slice(0, 160)).slice(0, 12) } : l));
  await exec("UPDATE pedidos SET itens = ? WHERE numero = ?", [JSON.stringify(itens), numero]);
  return itens[indice];
}

export async function editarItensPedido(numero: number, adicionar: LinhaPedido[], remover: number[]) {
  const p = await buscarPorNumero(numero);
  if (!p) throw new Error("Pedido não encontrado.");
  if (p.status === "entregue" || p.status === "cancelado") throw new Error("Esse pedido já foi finalizado. Faça um pedido novo.");
  if (p.status === "aguardando_pagamento") throw new Error("Esse pedido ainda está esperando o pagamento no cartão: o link tem o valor fixo. Cancele e faça de novo, ou espere pagar.");
  const somaAdic = adicionar.reduce((s, l) => s + l.total, 0);
  const resumo = adicionar.map((l) => `${l.qtd}× ${l.nome}`).join(", ");

  if (p.pagamento === "cartao" && p.pago) {
    if (remover.length) throw new Error("Esse pedido já foi pago no cartão: para tirar item, faça um reembolso parcial na Square.");
    if (!adicionar.length) throw new Error("Nada para adicionar.");
    const c = await criarPedido({
      nome: p.nome, telefone: p.telefone, endereco: p.endereco, postcode: p.postcode,
      observacao: `➕ COMPLEMENTO DO PEDIDO #${p.numero} · entregar junto · cobrar em dinheiro`,
      itens: adicionar, subtotal: somaAdic, taxa: 0, total: somaAdic, pagamento: "dinheiro", trocoPara: null, pago: false,
      status: p.status === "novo" ? "novo" : "confirmado", lat: p.lat, lng: p.lng, agendadoPara: p.agendadoPara, distanciaM: p.distanciaM, retirada: p.retirada,
    });
    await exec("UPDATE pedidos SET observacao = CASE WHEN observacao IS NULL OR observacao = '' THEN ? ELSE observacao || ' · ' || ? END WHERE numero = ?",
      [`➕ Tem complemento: pedido #${c.numero} (${resumo})`, `➕ Tem complemento: pedido #${c.numero} (${resumo})`, numero]);
    return { complemento: c.numero, total: somaAdic };
  }

  const tirados = p.itens.filter((_, i) => remover.includes(i));
  const itens = [...p.itens.filter((_, i) => !remover.includes(i)), ...adicionar];
  if (!itens.length) throw new Error("O pedido não pode ficar sem nenhum item. Se for o caso, cancele o pedido.");
  const subtotal = itens.reduce((s, l) => s + l.total, 0);
  const total = subtotal + p.taxa;
  const delta = total - p.total;
  const partes = [adicionar.length ? `+ ${resumo}` : "", tirados.length ? `− ${tirados.map((l) => `${l.qtd}× ${l.nome}`).join(", ")}` : ""].filter(Boolean).join(" · ");
  const nota = `✏️ Editado no painel: ${partes}`;
  // Troco antigo não serve mais se o total passou do valor que o cliente ia dar.
  const troco = p.trocoPara != null && p.trocoPara < total ? null : p.trocoPara;
  await exec(
    `UPDATE pedidos SET itens = ?, subtotal = ?, total = ?, troco_para = ?,
       observacao = CASE WHEN observacao IS NULL OR observacao = '' THEN ? ELSE observacao || ' · ' || ? END
     WHERE numero = ?`,
    [JSON.stringify(itens), subtotal, total, troco, nota, nota, numero],
  );
  if (delta) await exec("UPDATE contas_lancamentos SET valor = valor + ? WHERE pedido = ? AND tipo = 'compra'", [delta, numero]).catch(() => {});
  return { numero, total, delta };
}

export async function marcarPago(numero: number, pago: boolean) {
  await exec("UPDATE pedidos SET pago = ? WHERE numero = ?", [pago ? 1 : 0, numero]);
}

/** Cartão não passou: o cliente paga na entrega/coleta e o pedido vai para a cozinha. true se trocou. */
export async function trocarParaDinheiro(numero: number) {
  const r = await exec(
    `UPDATE pedidos SET pagamento = 'dinheiro', status = 'novo', status_em = ?,
       observacao = CASE WHEN observacao IS NULL OR observacao = '' THEN ? ELSE observacao || ' · ' || ? END
     WHERE numero = ? AND status = 'aguardando_pagamento' AND pagamento = 'cartao' AND pago = 0`,
    [new Date().toISOString(), "💵 CARTÃO NÃO PASSOU · vai pagar na entrega", "💵 CARTÃO NÃO PASSOU · vai pagar na entrega", numero],
  );
  return (r.rowsAffected ?? 0) > 0;
}

/** O cliente não conseguiu pagar no site e transferiu: marca pago e manda o pedido para a cozinha. true se mudou. */
export const MARCA_PAGO_TRANSFERENCIA = "🏦 PAGO POR TRANSFERÊNCIA";
export async function pagoPorTransferencia(numero: number) {
  const r = await exec(
    `UPDATE pedidos SET pago = 1,
       status = CASE WHEN status = 'aguardando_pagamento' THEN 'novo' ELSE status END,
       status_em = CASE WHEN status = 'aguardando_pagamento' THEN ? ELSE status_em END,
       observacao = CASE
         WHEN observacao LIKE '%PAGAMENTO POR TRANSFERÊNCIA (aguardando)%' THEN REPLACE(observacao, '🏦 PAGAMENTO POR TRANSFERÊNCIA (aguardando)', ?)
         WHEN observacao IS NULL OR observacao = '' THEN ? ELSE observacao || ' · ' || ? END
     WHERE numero = ? AND pago = 0 AND status != 'cancelado'`,
    [new Date().toISOString(), MARCA_PAGO_TRANSFERENCIA, MARCA_PAGO_TRANSFERENCIA, MARCA_PAGO_TRANSFERENCIA, numero],
  );
  return (r.rowsAffected ?? 0) > 0;
}

/** Marca na observação do pedido que o cliente vai pagar por transferência (aparece no painel e na tela de entregas). */
export const MARCA_TRANSFERENCIA = "🏦 VAI PAGAR POR TRANSFERÊNCIA (dados enviados)";
export async function marcarTransferencia(numero: number) {
  await exec(
    `UPDATE pedidos SET observacao = CASE WHEN observacao IS NULL OR observacao = '' THEN ? ELSE observacao || ' · ' || ? END
     WHERE numero = ? AND (observacao IS NULL OR instr(observacao, ?) = 0)`,
    [MARCA_TRANSFERENCIA, MARCA_TRANSFERENCIA, numero, MARCA_TRANSFERENCIA],
  );
}

/** O entregador vai para este cliente agora: só ele vê o carro no mapa e recebe o aviso de 1 minuto. */
export async function iniciarEntrega(numero: number) {
  await exec(`UPDATE pedidos SET a_caminho_em = NULL WHERE status = 'saiu' AND numero != ?`, [numero]);
  await exec(`UPDATE pedidos SET a_caminho_em = ? WHERE numero = ? AND status = 'saiu'`, [new Date().toISOString(), numero]);
}

/**
 * Qual entrega está sendo feita agora: a que o entregador iniciou;
 * se só tem um pedido no carro, é ele (não precisa tocar em nada).
 */
export async function entregaAtual(): Promise<number | null> {
  return entregaAtualDe(await listarPorStatus(["saiu"]));
}

/** Mesma regra de entregaAtual(), a partir de uma lista de pedidos já carregada (sem ir ao banco de novo). */
export function entregaAtualDe(lista: Pedido[]): number | null {
  // "saiu" na coleta é "pronto para coletar": não está no carro, não conta aqui.
  const noCarro = lista.filter((p) => p.status === "saiu" && !p.retirada);
  const iniciada = noCarro.filter((p) => p.aCaminhoEm).sort((a, b) => b.aCaminhoEm!.localeCompare(a.aCaminhoEm!))[0];
  if (iniciada) return iniciada.numero;
  return noCarro.length === 1 ? noCarro[0].numero : null;
}

/**
 * Ordem das paradas do carro (como "your stop" da Amazon): a entrega atual é a parada 1;
 * as outras seguem pela mais perto da anterior. Sem localização vão para o fim.
 */
export function ordemParadas(lista: Pedido[], partida: { lat: number; lng: number } | null): Map<number, number> {
  const noCarro = lista.filter((p) => p.status === "saiu" && !p.retirada);
  const atual = entregaAtualDe(noCarro);
  const ordem: Pedido[] = [];
  let resto = [...noCarro].sort((a, b) => a.numero - b.numero);
  let ponto = partida;
  if (atual != null) {
    const a = resto.find((p) => p.numero === atual)!;
    ordem.push(a);
    resto = resto.filter((p) => p !== a);
    if (a.lat != null && a.lng != null) ponto = { lat: a.lat, lng: a.lng };
  }
  const d = (x: { lat: number; lng: number }, y: { lat: number; lng: number }) => {
    const r = Math.PI / 180, k = Math.cos(((x.lat + y.lat) / 2) * r);
    return ((x.lat - y.lat) ** 2 + ((x.lng - y.lng) * k) ** 2);
  };
  const comLocal = resto.filter((p) => p.lat != null && p.lng != null);
  const semLocal = resto.filter((p) => p.lat == null || p.lng == null);
  while (comLocal.length) {
    let i = 0;
    if (ponto) {
      let melhor = Infinity;
      comLocal.forEach((p, j) => { const v = d(ponto!, { lat: p.lat!, lng: p.lng! }); if (v < melhor) { melhor = v; i = j; } });
    }
    const [p] = comLocal.splice(i, 1);
    ordem.push(p);
    ponto = { lat: p.lat!, lng: p.lng! };
  }
  ordem.push(...semLocal);
  return new Map(ordem.map((p, i) => [p.numero, i + 1]));
}

/** Imprevisto no caminho: soma minutos em todos os pedidos que estão no carro (todos vão atrasar). */
export async function registrarAtraso(minutos: number, motivo: string, onde: { lat: number; lng: number } | null) {
  await exec(
    `UPDATE pedidos SET atraso_min = MIN(60, atraso_min + ?), atraso_motivo = ?, atraso_em = ?, atraso_lat = ?, atraso_lng = ? WHERE status = 'saiu'`,
    [minutos, motivo, new Date().toISOString(), onde?.lat ?? null, onde?.lng ?? null],
  );
}

export async function limparAtraso() {
  await exec(`UPDATE pedidos SET atraso_min = 0, atraso_motivo = NULL, atraso_em = NULL, atraso_lat = NULL, atraso_lng = NULL WHERE status = 'saiu'`);
}

export async function marcarAviso(numero: number, qual: "saiu" | "chegando") {
  await exec(`UPDATE pedidos SET ${qual === "saiu" ? "avisado_saiu" : "avisado_chegando"} = 1 WHERE numero = ?`, [numero]);
}

export async function salvarPagamentoSquare(numero: number, orderId: string, link: string) {
  await exec("UPDATE pedidos SET square_pedido = ?, link_pagamento = ? WHERE numero = ?", [orderId, link, numero]);
}

export async function buscarPorPedidoSquare(orderId: string) {
  const r = await exec("SELECT * FROM pedidos WHERE square_pedido = ?", [orderId]);
  return r.rows[0] ? linhaParaPedido(r.rows[0] as Record<string, unknown>) : null;
}

export async function salvarSessaoStripe(numero: number, sessao: string) {
  await exec("UPDATE pedidos SET stripe_sessao = ? WHERE numero = ?", [sessao, numero]);
}

/** Chamado quando o Stripe confirma: marca pago e libera o pedido para a cozinha. */
/** Marca que a loja já foi avisada deste pedido. Devolve true só na primeira vez (evita aviso duplicado). */
export async function marcarAvisoLoja(numero: number) {
  const r = await exec("UPDATE pedidos SET avisado_loja = 1 WHERE numero = ? AND avisado_loja = 0", [numero]);
  return r.rowsAffected > 0;
}

/** Marca como pago. Devolve true só para quem marcou (evita avisar/imprimir duas vezes). */
export async function confirmarPagamentoCartao(numero: number) {
  const r = await exec(
    "UPDATE pedidos SET pago = 1, status = CASE WHEN status = 'aguardando_pagamento' THEN 'novo' ELSE status END, status_em = CASE WHEN status = 'aguardando_pagamento' THEN ? ELSE status_em END WHERE numero = ? AND pago = 0",
    [new Date().toISOString(), numero],
  );
  return r.rowsAffected > 0;
}

/* ------------------------- Limite de tentativas ------------------------- */

/**
 * Conta tentativas por chave (ex.: "login:1.2.3.4") numa janela de tempo, guardado no banco,
 * então vale para todos os servidores ao mesmo tempo. Devolve true se ainda está dentro do limite.
 */
export async function dentroDoLimite(chave: string, max: number, janelaSeg: number) {
  const agora = Math.floor(Date.now() / 1000);
  const janela = Math.floor(agora / janelaSeg);
  const r = await exec(
    "INSERT INTO limites (chave, janela, n, expira) VALUES (?, ?, 1, ?) ON CONFLICT(chave, janela) DO UPDATE SET n = n + 1 RETURNING n",
    [chave.slice(0, 120), janela, (janela + 1) * janelaSeg],
  );
  if (Math.random() < 0.02) {
    // Limpeza de vez em quando: contagens que já venceram.
    await exec("DELETE FROM limites WHERE expira < ?", [agora]).catch(() => {});
  }
  return Number(r.rows[0]?.n ?? 1) <= max;
}

/** Apaga as contagens de uma chave (ex.: depois de entrar com a senha certa). */
export async function zerarLimite(chave: string) {
  await exec("DELETE FROM limites WHERE chave = ?", [chave.slice(0, 120)]);
}

/* ------------------------- Localização do entregador ------------------------- */

export type Local = { lat: number; lng: number; precisao: number | null; atualizadoEm: string };

export async function salvarLocal(lat: number, lng: number, precisao: number | null) {
  await exec(
    `INSERT INTO entregador_local (id, lat, lng, precisao, atualizado_em) VALUES (1, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET lat = excluded.lat, lng = excluded.lng, precisao = excluded.precisao, atualizado_em = excluded.atualizado_em`,
    [lat, lng, precisao, new Date().toISOString()],
  );
}

export async function lerLocal(): Promise<Local | null> {
  const r = await exec("SELECT * FROM entregador_local WHERE id = 1");
  const x = r.rows[0];
  return x ? { lat: Number(x.lat), lng: Number(x.lng), precisao: numOuNull(x.precisao), atualizadoEm: String(x.atualizado_em) } : null;
}

/* ------------------------------ Avaliações ------------------------------ */

export type Avaliacao = {
  id: number;
  criadoEm: string;
  nome: string;
  local: string | null;
  nota: number;
  texto: string;
  pedidoNumero: number | null;
  status: "pendente" | "aprovada" | "oculta";
  /** Foto de como o pedido chegou (enviada pelo cliente). */
  foto: string | null;
  /** Foto de perfil do cliente (aparece na bolinha ao lado do nome). */
  avatar: string | null;
  /** Do que é a avaliação quando veio de um link de almoço (ex.: "Almoço · Costela no bafo"). */
  assunto: string | null;
};

function linhaParaAvaliacao(r: Record<string, unknown>): Avaliacao {
  return {
    id: Number(r.id),
    criadoEm: String(r.criado_em),
    nome: String(r.nome),
    local: (r.local as string) ?? null,
    nota: Number(r.nota),
    texto: String(r.texto),
    pedidoNumero: numOuNull(r.pedido_numero),
    status: r.status as Avaliacao["status"],
    foto: (r.foto as string) ?? null,
    avatar: (r.avatar as string) ?? null,
    assunto: (r.assunto as string) ?? null,
  };
}

/** Troca a foto de uma avaliação (ex.: versão com o endereço escondido) e apaga a original do banco. */
export async function trocarFotoAvaliacao(id: number, url: string) {
  const r = await exec("SELECT foto FROM avaliacoes WHERE id = ?", [id]);
  const antiga = r.rows[0]?.foto ? String(r.rows[0].foto) : null;
  await exec("UPDATE avaliacoes SET foto = ? WHERE id = ?", [url, id]);
  const m = antiga?.match(/^\/api\/fotos\/([A-Za-z0-9_-]{6,40})$/);
  if (m && antiga !== url) await apagarFoto(m[1]);
}

export async function criarAvaliacao(a: { nome: string; local: string | null; nota: number; texto: string; pedidoNumero: number | null; foto?: string | null; avatar?: string | null; assunto?: string | null }) {
  await exec("INSERT INTO avaliacoes (criado_em, nome, local, nota, texto, pedido_numero, status, foto, avatar, assunto) VALUES (?, ?, ?, ?, ?, ?, 'pendente', ?, ?, ?)",
    [new Date().toISOString(), a.nome, a.local, a.nota, a.texto, a.pedidoNumero, a.foto ?? null, a.avatar ?? null, a.assunto ?? null]);
}

export async function listarAvaliacoes(somenteAprovadas: boolean) {
  const r = await exec(
    somenteAprovadas ? "SELECT * FROM avaliacoes WHERE status = 'aprovada' ORDER BY id DESC LIMIT 60" : "SELECT * FROM avaliacoes ORDER BY id DESC LIMIT 300",
  );
  return r.rows.map((x) => linhaParaAvaliacao(x as Record<string, unknown>));
}

export async function mudarStatusAvaliacao(id: number, status: Avaliacao["status"]) {
  await exec("UPDATE avaliacoes SET status = ? WHERE id = ?", [status, id]);
}

export async function identidadeAvaliacao(id: number, nome: string, local: string | null) {
  await exec("UPDATE avaliacoes SET nome = ?, local = ? WHERE id = ?", [nome, local, id]);
}

export async function pedidoJaAvaliado(numero: number) {
  const r = await exec("SELECT 1 FROM avaliacoes WHERE pedido_numero = ? LIMIT 1", [numero]);
  return r.rows.length > 0;
}

/* ------------------------- Visitas e clientes ------------------------- */

const diaLondres = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Europe/London" });
const diasAtras = (n: number) => diaLondres(new Date(Date.now() - n * 86400_000));

/** Janela do "online agora": quem mandou sinal nos últimos 70s (o site manda a cada 25s). */
const JANELA_ONLINE_MS = 70_000;

/** O visitante fechou o site: sai da contagem na hora. */
export async function sairOnline(visitante: string) {
  await exec("DELETE FROM online WHERE visitante = ?", [visitante]);
}

/** Marca o visitante como online (se vier id) e devolve quantas pessoas estão com o site aberto agora. */
export async function pessoasOnline(visitante?: string) {
  const agora = Date.now();
  if (visitante) {
    await exec("INSERT INTO online (visitante, visto_em) VALUES (?, ?) ON CONFLICT(visitante) DO UPDATE SET visto_em = excluded.visto_em", [visitante, agora]);
    if (Math.random() < 0.05) await exec("DELETE FROM online WHERE visto_em < ?", [agora - 10 * 60_000]).catch(() => {});
  }
  const r = await exec("SELECT COUNT(*) AS n FROM online WHERE visto_em > ?", [agora - JANELA_ONLINE_MS]);
  return Number(r.rows[0]?.n ?? 0);
}

export async function registrarVisita(visitante: string) {
  const agora = new Date().toISOString();
  await exec(
    `INSERT INTO visitas (dia, visitante, vezes, primeira, ultima) VALUES (?, ?, 1, ?, ?)
     ON CONFLICT(dia, visitante) DO UPDATE SET vezes = vezes + 1, ultima = excluded.ultima`,
    [diaLondres(), visitante, agora, agora],
  );
  if (Math.random() < 0.01) await exec("DELETE FROM visitas WHERE dia < ?", [diasAtras(400)]).catch(() => {});
}

export type EstatisticasVisitas = {
  dias: number;
  acessos: number;
  visitantes: number;
  voltaram: number;
  novos: number;
  pedidos: number;
  porDia: { dia: string; acessos: number; visitantes: number; pedidos: number }[];
};

/** Resumo dos últimos `dias` dias (contando hoje). */
export async function estatisticasVisitas(dias: number): Promise<EstatisticasVisitas> {
  const desde = diasAtras(dias - 1);
  const [tot, volta, novos, porDia, peds] = await Promise.all([
    exec("SELECT COALESCE(SUM(vezes),0) AS acessos, COUNT(DISTINCT visitante) AS visitantes FROM visitas WHERE dia >= ?", [desde]),
    // Voltaram: vieram em mais de um dia no período, ou abriram o site mais de uma vez no mesmo dia (com intervalo).
    exec(
      `SELECT COUNT(*) AS n FROM (SELECT visitante FROM visitas WHERE dia >= ? GROUP BY visitante HAVING COUNT(*) > 1 OR SUM(vezes) > 1)`,
      [desde],
    ),
    // Novos: a primeira visita de todas caiu dentro do período.
    exec("SELECT COUNT(*) AS n FROM (SELECT MIN(dia) AS m FROM visitas GROUP BY visitante) WHERE m >= ?", [desde]),
    exec("SELECT dia, SUM(vezes) AS acessos, COUNT(*) AS visitantes FROM visitas WHERE dia >= ? GROUP BY dia ORDER BY dia", [desde]),
    exec(
      `SELECT substr(criado_em, 1, 10) AS dia, COUNT(*) AS n FROM pedidos
       WHERE criado_em >= ? AND status NOT IN ('cancelado', 'aguardando_pagamento') GROUP BY dia`,
      [desde],
    ),
  ]);
  const pedPorDia = new Map(peds.rows.map((r) => [String(r.dia), Number(r.n)]));
  const visPorDia = new Map(porDia.rows.map((r) => [String(r.dia), r]));
  const lista: EstatisticasVisitas["porDia"] = [];
  for (let i = dias - 1; i >= 0; i--) {
    const d = diasAtras(i);
    const v = visPorDia.get(d);
    lista.push({ dia: d, acessos: Number(v?.acessos ?? 0), visitantes: Number(v?.visitantes ?? 0), pedidos: pedPorDia.get(d) ?? 0 });
  }
  return {
    dias,
    acessos: Number(tot.rows[0]?.acessos ?? 0),
    visitantes: Number(tot.rows[0]?.visitantes ?? 0),
    voltaram: Number(volta.rows[0]?.n ?? 0),
    novos: Number(novos.rows[0]?.n ?? 0),
    pedidos: lista.reduce((s, d) => s + d.pedidos, 0),
    porDia: lista,
  };
}

/** Telefone só com números, no formato do Reino Unido (07...). */
export function telefoneChave(tel: string) {
  let n = tel.replace(/\D/g, "");
  if (n.startsWith("0044")) n = n.slice(4);
  if (n.startsWith("44") && n.length >= 12) n = n.slice(2);
  if (n.length === 10 && n.startsWith("7")) n = "0" + n;
  return n;
}

export type Cliente = {
  telefone: string;
  nome: string;
  postcode: string;
  pedidos: number;
  pedidosSemana: number;
  pedidosMes: number;
  gasto: number;
  primeiro: string;
  ultimo: string;
  resgatados: number;
  /** Pedidos que valem carimbo (subtotal a partir do mínimo). */
  carimbos: number;
};

/** Clientes a partir dos pedidos (não conta cancelados nem cartão não pago). */
export async function listarClientes(minimoPence = 0): Promise<Cliente[]> {
  const [r, f] = await Promise.all([
    exec(
      `SELECT telefone, nome, postcode, total, subtotal, criado_em FROM pedidos
       WHERE status NOT IN ('cancelado', 'aguardando_pagamento') ORDER BY criado_em DESC LIMIT 20000`,
    ),
    exec("SELECT telefone, resgatados FROM fidelidade"),
  ]);
  const resg = new Map(f.rows.map((x) => [String(x.telefone), Number(x.resgatados)]));
  const semana = Date.now() - 7 * 86400_000;
  const mes = Date.now() - 30 * 86400_000;
  const mapa = new Map<string, Cliente>();
  for (const x of r.rows) {
    const tel = telefoneChave(String(x.telefone));
    if (!tel) continue;
    const quando = String(x.criado_em);
    const t = new Date(quando).getTime();
    let c = mapa.get(tel);
    if (!c) {
      // Pedidos vêm do mais novo para o mais antigo: o primeiro visto tem o nome e o postcode mais recentes.
      c = { telefone: tel, nome: String(x.nome), postcode: String(x.postcode), pedidos: 0, pedidosSemana: 0, pedidosMes: 0, gasto: 0, primeiro: quando, ultimo: quando, resgatados: resg.get(tel) ?? 0, carimbos: 0 };
      mapa.set(tel, c);
    }
    c.pedidos++;
    if (Number(x.subtotal) >= minimoPence) c.carimbos++;
    c.gasto += Number(x.total);
    if (t >= semana) c.pedidosSemana++;
    if (t >= mes) c.pedidosMes++;
    c.primeiro = quando;
  }
  return [...mapa.values()];
}

export async function registrarResgate(telefone: string, delta: 1 | -1) {
  await exec(
    `INSERT INTO fidelidade (telefone, resgatados, atualizado_em) VALUES (?, MAX(0, ?), ?)
     ON CONFLICT(telefone) DO UPDATE SET resgatados = MAX(0, resgatados + ?), atualizado_em = excluded.atualizado_em`,
    [telefoneChave(telefone), delta, new Date().toISOString(), delta],
  );
}

/** Cartão fidelidade de um pedido: quantos carimbos o cliente tem contando até este pedido. */
export async function carimbosDoPedido(p: Pedido, meta: number, minimoPence = 0) {
  const tel = telefoneChave(p.telefone);
  const fim = tel.slice(-9);
  if (fim.length < 9) return null;
  const [r, f] = await Promise.all([
    exec(
      `SELECT telefone FROM pedidos WHERE criado_em <= ? AND subtotal >= ? AND status NOT IN ('cancelado', 'aguardando_pagamento')
       AND replace(replace(replace(telefone, ' ', ''), '-', ''), '+', '') LIKE ?`,
      [p.criadoEm, minimoPence, "%" + fim],
    ),
    exec("SELECT resgatados FROM fidelidade WHERE telefone = ?", [tel]),
  ]);
  const pedidos = r.rows.filter((x) => telefoneChave(String(x.telefone)) === tel).length;
  const resgatados = Number(f.rows[0]?.resgatados ?? 0);
  return { carimbos: Math.max(0, pedidos - resgatados * meta), meta, ganhou: p.subtotal >= minimoPence };
}

/* ------------------------- Clientes a pagar (fiado / semanal) ------------------------- */

export type Lancamento = {
  id: number; tipo: "compra" | "pagamento"; valor: number; descricao: string; data: string;
  /** Pedido do site lançado aqui, a taxa de entrega dele e quanto de frete já foi tirado (pence). */
  pedido: number | null; taxaPedido: number; freteRemovido: number;
};
export type Conta = { id: number; nome: string; telefone: string; obs: string; semanal: boolean; criadoEm: string; saldo: number; ultimo: string | null; lancamentos: Lancamento[] };

/** Contas com saldo (compras - pagamentos, em pence) e os lançamentos, mais recentes primeiro. */
export async function listarContas(): Promise<Conta[]> {
  const contas = await exec("SELECT * FROM contas WHERE arquivado = 0 ORDER BY nome COLLATE NOCASE");
  const lanc = await exec("SELECT l.*, p.taxa AS taxa_pedido FROM contas_lancamentos l LEFT JOIN pedidos p ON p.numero = l.pedido ORDER BY l.data DESC, l.id DESC");
  const porConta = new Map<number, Lancamento[]>();
  for (const r of lanc.rows) {
    const id = Number(r.conta_id);
    const l: Lancamento = {
      id: Number(r.id), tipo: r.tipo === "pagamento" ? "pagamento" : "compra", valor: Number(r.valor), descricao: String(r.descricao ?? ""), data: String(r.data),
      pedido: r.pedido == null ? null : Number(r.pedido), taxaPedido: Number(r.taxa_pedido ?? 0), freteRemovido: Number(r.frete_removido ?? 0),
    };
    porConta.set(id, [...(porConta.get(id) ?? []), l]);
  }
  return contas.rows.map((r) => {
    const id = Number(r.id);
    const ls = porConta.get(id) ?? [];
    const saldo = ls.reduce((s, l) => s + (l.tipo === "compra" ? l.valor : -l.valor), 0);
    return { id, nome: String(r.nome), telefone: String(r.telefone ?? ""), obs: String(r.obs ?? ""), semanal: Number(r.semanal) === 1, criadoEm: String(r.criado_em), saldo, ultimo: ls[0]?.data ?? null, lancamentos: ls };
  });
}

export async function salvarConta(c: { id?: number; nome: string; telefone: string; obs: string; semanal: boolean }) {
  if (c.id) {
    await exec("UPDATE contas SET nome = ?, telefone = ?, obs = ?, semanal = ? WHERE id = ?", [c.nome, c.telefone, c.obs, c.semanal ? 1 : 0, c.id]);
    return c.id;
  }
  const r = await exec("INSERT INTO contas (nome, telefone, obs, semanal, criado_em) VALUES (?, ?, ?, ?, ?) RETURNING id", [c.nome, c.telefone, c.obs, c.semanal ? 1 : 0, new Date().toISOString()]);
  return Number(r.rows[0].id);
}

export async function arquivarConta(id: number) {
  await exec("UPDATE contas SET arquivado = 1 WHERE id = ?", [id]);
}

export async function lancarConta(l: { contaId: number; tipo: "compra" | "pagamento"; valor: number; descricao: string; data: string }) {
  await exec("INSERT INTO contas_lancamentos (conta_id, tipo, valor, descricao, data, criado_em) VALUES (?, ?, ?, ?, ?, ?)", [l.contaId, l.tipo, l.valor, l.descricao, l.data, new Date().toISOString()]);
}

/**
 * Tira (ou devolve) o frete de uma compra na conta. Pedido do site: tira a taxa de entrega dele.
 * Compra anotada à mão: tira o valor informado. `valor` 0 = desfaz.
 */
export async function freteLancamento(id: number, tirar: boolean, valorManual?: number) {
  const r = await exec("SELECT l.valor, l.frete_removido, l.tipo, p.taxa FROM contas_lancamentos l LEFT JOIN pedidos p ON p.numero = l.pedido WHERE l.id = ?", [id]);
  const l = r.rows[0];
  if (!l || l.tipo !== "compra") throw new Error("Lançamento não encontrado.");
  const valor = Number(l.valor), ja = Number(l.frete_removido ?? 0);
  if (!tirar) {
    if (ja) await exec("UPDATE contas_lancamentos SET valor = ?, frete_removido = 0 WHERE id = ?", [valor + ja, id]);
    return;
  }
  if (ja) return;
  const frete = Number(l.taxa ?? 0) || valorManual || 0;
  if (!(frete > 0 && frete < valor)) throw new Error("Esse pedido não tem frete para tirar.");
  await exec("UPDATE contas_lancamentos SET valor = ?, frete_removido = ? WHERE id = ?", [valor - frete, frete, id]);
}

export async function apagarLancamento(id: number) {
  await exec("DELETE FROM contas_lancamentos WHERE id = ?", [id]);
}

/** Números dos pedidos do site que já foram lançados em alguma conta. */
export async function pedidosNaConta(): Promise<Set<number>> {
  const r = await exec("SELECT DISTINCT pedido FROM contas_lancamentos WHERE pedido IS NOT NULL");
  return new Set(r.rows.map((x) => Number(x.pedido)));
}

/**
 * Joga um pedido do site na conta do cliente (acha pelo telefone; se não existir, cria).
 * Não lança o mesmo pedido duas vezes.
 */
export async function pedidoParaConta(numero: number) {
  const p = await buscarPorNumero(numero);
  if (!p) throw new Error("Pedido não encontrado.");
  if ((await pedidosNaConta()).has(numero)) return { jaEstava: true, nome: p.nome };
  const chave = telefoneChave(p.telefone);
  const contas = await exec("SELECT id, telefone FROM contas WHERE arquivado = 0");
  let id = Number(contas.rows.find((r) => chave && telefoneChave(String(r.telefone ?? "")) === chave)?.id ?? 0);
  if (!id) id = await salvarConta({ nome: p.nome, telefone: p.telefone, obs: "", semanal: false });
  const itens = p.itens.map((l) => `${l.qtd}x ${l.nome}`).join(", ");
  const data = new Date(p.criadoEm).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  await exec("INSERT INTO contas_lancamentos (conta_id, tipo, valor, descricao, data, criado_em, pedido) VALUES (?, 'compra', ?, ?, ?, ?, ?)", [id, p.total, `Pedido #${numero}: ${itens}`.slice(0, 160), data, new Date().toISOString(), numero]);
  return { jaEstava: false, nome: p.nome };
}

/** Pede para o computador da loja imprimir este pedido (botão no celular ou no Telegram). */
export async function pedirImpressao(numero: number) {
  await exec("UPDATE pedidos SET imprimir_pedido = ? WHERE numero = ?", [new Date().toISOString(), numero]);
}

/** Marca que o push de "chegando" já foi mandado (uma vez por pedido). Devolve true só na primeira vez. */
export async function marcarPushChegando(numero: number) {
  const r = await exec("UPDATE pedidos SET push_chegando = 1 WHERE numero = ? AND push_chegando = 0", [numero]);
  return r.rowsAffected > 0;
}

/* ------------------------------ Relatório semanal ------------------------------ */

export type Gasto = { id: number; data: string; categoria: string; descricao: string; valor: number };
export type DiaRelatorio = { data: string; pedidos: number; total: number; cartao: number; dinheiro: number; naConta: number; taxas: number };
export type Relatorio = {
  inicio: string;
  fim: string;
  dias: DiaRelatorio[];
  gastos: Gasto[];
  recebidoContas: number;
  /** Entregas da semana (sem as retiradas), para a conta de combustível. milhas = linha reta da cozinha até o cliente. */
  entregas: { numero: number; data: string; milhas: number; taxa: number; lat: number | null; lng: number | null; saiuEm: string | null; entregueEm: string | null }[];
  /** Pedidos de coleta (cliente busca na porta): não usam o carro. */
  coletas: number;
  /** Ponto de partida das entregas (preenchido pela rota do painel). */
  cozinha?: { lat: number; lng: number };
  totais: { pedidos: number; vendas: number; cartao: number; dinheiro: number; naConta: number; taxas: number; gastos: number; entrou: number; resultado: number; ticketMedio: number };
};

const diaDeLondres = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/London" });

/** Semana de segunda (inicio) a domingo. Vendas pelo dia do pedido (horário de Londres). */
export async function relatorioSemana(inicio: string): Promise<Relatorio> {
  const d0 = new Date(inicio + "T12:00:00Z");
  const datas = Array.from({ length: 7 }, (_, i) => new Date(d0.getTime() + i * 86400000).toISOString().slice(0, 10));
  const fim = datas[6];
  // Janela larga em UTC (Londres pode estar +1h) e o filtro fino pelo dia de Londres.
  const de = new Date(d0.getTime() - 36 * 3600000).toISOString();
  const ate = new Date(d0.getTime() + 8 * 86400000).toISOString();
  const [ped, gas, naConta, rec] = await Promise.all([
    exec("SELECT numero, criado_em, total, taxa, pagamento, status, distancia_m, retirada, lat, lng, saiu_em, entregue_em FROM pedidos WHERE criado_em >= ? AND criado_em < ? AND status NOT IN ('cancelado', 'aguardando_pagamento')", [de, ate]),
    exec("SELECT * FROM gastos WHERE data >= ? AND data <= ? ORDER BY data, id", [inicio, fim]),
    pedidosNaConta(),
    exec("SELECT COALESCE(SUM(valor), 0) AS v FROM contas_lancamentos WHERE tipo = 'pagamento' AND data >= ? AND data <= ?", [inicio, fim]),
  ]);
  const dias: DiaRelatorio[] = datas.map((data) => ({ data, pedidos: 0, total: 0, cartao: 0, dinheiro: 0, naConta: 0, taxas: 0 }));
  const entregas: Relatorio["entregas"] = [];
  let coletas = 0;
  for (const r of ped.rows) {
    const d = dias.find((x) => x.data === diaDeLondres(String(r.criado_em)));
    if (!d) continue;
    if (Number(r.retirada)) coletas++;
    else if (r.distancia_m != null) entregas.push({
      numero: Number(r.numero), data: d.data, milhas: Math.round((Number(r.distancia_m) / 1609.344) * 100) / 100, taxa: Number(r.taxa),
      lat: r.lat == null ? null : Number(r.lat), lng: r.lng == null ? null : Number(r.lng),
      saiuEm: (r.saiu_em as string) ?? null, entregueEm: (r.entregue_em as string) ?? null,
    });
    const total = Number(r.total);
    d.pedidos++;
    d.total += total;
    d.taxas += Number(r.taxa);
    if (naConta.has(Number(r.numero))) d.naConta += total;
    else if (r.pagamento === "cartao") d.cartao += total;
    else d.dinheiro += total;
  }
  const gastos: Gasto[] = gas.rows.map((r) => ({ id: Number(r.id), data: String(r.data), categoria: String(r.categoria), descricao: String(r.descricao ?? ""), valor: Number(r.valor) }));
  const soma = (k: keyof DiaRelatorio) => dias.reduce((s, d) => s + Number(d[k]), 0);
  const recebidoContas = Number(rec.rows[0]?.v ?? 0);
  const vendas = soma("total");
  const totalGastos = gastos.reduce((s, g) => s + g.valor, 0);
  // "Entrou" = o que de fato entrou no caixa: cartão + dinheiro + o que os clientes a pagar acertaram.
  const entrou = soma("cartao") + soma("dinheiro") + recebidoContas;
  const pedidos = soma("pedidos");
  return {
    inicio, fim, dias, gastos, recebidoContas, entregas: entregas.sort((a, b) => a.numero - b.numero), coletas,
    totais: { pedidos, vendas, cartao: soma("cartao"), dinheiro: soma("dinheiro"), naConta: soma("naConta"), taxas: soma("taxas"), gastos: totalGastos, entrou, resultado: entrou - totalGastos, ticketMedio: pedidos ? Math.round(vendas / pedidos) : 0 },
  };
}

/* ------------------------------ Meta da semana ------------------------------ */

/** Ritmo padrão da semana (seg..dom): começo fraco, quinta a domingo forte. */
const RITMO_PADRAO = [0.06, 0.06, 0.1, 0.14, 0.18, 0.26, 0.2];

export type SemanaMeta = { inicio: string; fim: string; vendas: number; pedidos: number; meta: number; batida: boolean; porDia: number[] };
export type InfoMeta = {
  meta: number;
  hoje: string;
  atual: SemanaMeta;
  /** Quanto o ritmo diz que já devia ter vendido até o fim de hoje, e o alvo só de hoje. */
  esperadoAteHoje: number;
  alvoHoje: number;
  ritmo: number[];
  historico: SemanaMeta[];
};

/**
 * Meta semanal (segunda a domingo): soma as vendas (pedidos não cancelados, como no relatório)
 * da semana atual e das 8 anteriores. O ritmo de cada dia vem das semanas passadas,
 * misturado meio a meio com o padrão, para não oscilar demais.
 */
export async function infoMeta(): Promise<InfoMeta> {
  const cfg = (await lerConfig<{ valor: number; porSemana?: Record<string, number> }>("meta-semanal")) ?? { valor: 150000 };
  const hoje = diaDeLondres(new Date().toISOString());
  const seg = segundaDe(hoje);
  const semanas = Array.from({ length: 9 }, (_, i) => new Date(new Date(seg + "T12:00:00Z").getTime() - (8 - i) * 7 * 86400000).toISOString().slice(0, 10));
  const de = new Date(new Date(semanas[0] + "T12:00:00Z").getTime() - 36 * 3600000).toISOString();
  const r = await exec("SELECT criado_em, total FROM pedidos WHERE criado_em >= ? AND status NOT IN ('cancelado', 'aguardando_pagamento')", [de]);
  const porSemana = new Map<string, SemanaMeta>();
  for (const ini of semanas) {
    const fim = new Date(new Date(ini + "T12:00:00Z").getTime() + 6 * 86400000).toISOString().slice(0, 10);
    const meta = cfg.porSemana?.[ini] ?? cfg.valor;
    porSemana.set(ini, { inicio: ini, fim, vendas: 0, pedidos: 0, meta, batida: false, porDia: [0, 0, 0, 0, 0, 0, 0] });
  }
  for (const row of r.rows) {
    const dia = diaDeLondres(String(row.criado_em));
    const s = porSemana.get(segundaDe(dia));
    if (!s) continue;
    const i = Math.round((new Date(dia + "T12:00:00Z").getTime() - new Date(s.inicio + "T12:00:00Z").getTime()) / 86400000);
    if (i < 0 || i > 6) continue;
    s.porDia[i] += Number(row.total);
    s.vendas += Number(row.total);
    s.pedidos++;
  }
  for (const s of porSemana.values()) s.batida = s.vendas >= s.meta;
  const atual = porSemana.get(seg)!;
  // Semanas quase vazias (antes do site começar, pedidos de teste) não contam: nem no ritmo nem no histórico.
  const valeu = (s: SemanaMeta) => s.vendas >= s.meta * 0.1;
  const passadas = [...porSemana.values()].filter((s) => s.inicio < seg && valeu(s));
  // Ritmo: média das proporções de cada dia nas semanas passadas, meio a meio com o padrão.
  const ritmo = RITMO_PADRAO.map((p, i) => {
    if (!passadas.length) return p;
    const media = passadas.reduce((t, s) => t + s.porDia[i] / s.vendas, 0) / passadas.length;
    return 0.5 * p + 0.5 * media;
  });
  const soma = ritmo.reduce((a, b) => a + b, 0);
  const norm = ritmo.map((x) => x / soma);
  const idxHoje = Math.round((new Date(hoje + "T12:00:00Z").getTime() - new Date(seg + "T12:00:00Z").getTime()) / 86400000);
  const esperadoAteHoje = Math.round(atual.meta * norm.slice(0, idxHoje + 1).reduce((a, b) => a + b, 0));
  const alvoHoje = Math.round(atual.meta * norm[idxHoje]);
  const historico = [...porSemana.values()].filter((s) => s.inicio < seg && valeu(s)).reverse();
  return { meta: atual.meta, hoje, atual, esperadoAteHoje, alvoHoje, ritmo: norm, historico };
}

/** Muda a meta (vale para a semana atual e as próximas; as passadas guardam a meta que tinham). */
export async function salvarMeta(valor: number) {
  const cfg = (await lerConfig<{ valor: number; porSemana?: Record<string, number> }>("meta-semanal")) ?? { valor: 150000 };
  const info = await infoMeta();
  const porSemana = { ...(cfg.porSemana ?? {}) };
  for (const s of info.historico) if (porSemana[s.inicio] == null) porSemana[s.inicio] = s.meta;
  await salvarConfig("meta-semanal", { valor, porSemana });
}

/* ------------------------------ Caixa Square ------------------------------ */

/** Taxa da Square por venda online no cartão: 1.4% + £0.25 (em pence, arredondada como a Square faz). */
export const taxaSquare = (total: number) => Math.round(total * 0.014) + 25;

export type VendaSquare = { numero: number; nome: string; hora: string; total: number; taxa: number; liquido: number };
export type DiaSquare = { data: string; vendas: VendaSquare[]; bruto: number; taxas: number; liquido: number };

/** Vendas pagas no cartão pelo site, dia a dia (segunda a domingo), com a taxa da Square já descontada. */
export async function caixaSquare(inicio: string): Promise<{ inicio: string; fim: string; dias: DiaSquare[]; bruto: number; taxas: number; liquido: number; vendas: number }> {
  const d0 = new Date(inicio + "T12:00:00Z");
  const datas = Array.from({ length: 7 }, (_, i) => new Date(d0.getTime() + i * 86400000).toISOString().slice(0, 10));
  const de = new Date(d0.getTime() - 36 * 3600000).toISOString();
  const ate = new Date(d0.getTime() + 8 * 86400000).toISOString();
  const [ped, naConta] = await Promise.all([
    exec("SELECT numero, nome, criado_em, total FROM pedidos WHERE pagamento = 'cartao' AND criado_em >= ? AND criado_em < ? AND status NOT IN ('cancelado', 'aguardando_pagamento') ORDER BY criado_em", [de, ate]),
    pedidosNaConta(),
  ]);
  const dias: DiaSquare[] = datas.map((data) => ({ data, vendas: [], bruto: 0, taxas: 0, liquido: 0 }));
  for (const r of ped.rows) {
    const numero = Number(r.numero);
    if (naConta.has(numero)) continue;
    const d = dias.find((x) => x.data === diaDeLondres(String(r.criado_em)));
    if (!d) continue;
    const total = Number(r.total);
    const taxa = taxaSquare(total);
    const hora = new Date(String(r.criado_em)).toLocaleTimeString("pt-BR", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" });
    d.vendas.push({ numero, nome: String(r.nome), hora, total, taxa, liquido: total - taxa });
    d.bruto += total;
    d.taxas += taxa;
    d.liquido += total - taxa;
  }
  const soma = (k: "bruto" | "taxas" | "liquido") => dias.reduce((s, d) => s + d[k], 0);
  return { inicio, fim: datas[6], dias, bruto: soma("bruto"), taxas: soma("taxas"), liquido: soma("liquido"), vendas: dias.reduce((s, d) => s + d.vendas.length, 0) };
}

export async function salvarGasto(g: { data: string; categoria: string; descricao: string; valor: number }) {
  await exec("INSERT INTO gastos (data, categoria, descricao, valor, criado_em) VALUES (?, ?, ?, ?, ?)", [g.data, g.categoria, g.descricao, g.valor, new Date().toISOString()]);
}

export async function mudarCategoriaGasto(id: number, categoria: string) {
  await exec("UPDATE gastos SET categoria = ? WHERE id = ?", [categoria, id]);
}

export async function apagarGasto(id: number) {
  await exec("DELETE FROM gastos WHERE id = ?", [id]);
}

/** Segunda-feira da semana de uma data (AAAA-MM-DD), no horário de Londres. */
export function segundaDe(data?: string | null) {
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const d = new Date((data && /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : hoje) + "T12:00:00Z");
  const dia = (d.getUTCDay() + 6) % 7; // segunda = 0
  return new Date(d.getTime() - dia * 86400000).toISOString().slice(0, 10);
}

export type PedidoDoCliente = { numero: number; token: string; criadoEm: string; agendadoPara: string | null; status: string; total: number; pagamento: string; pago: boolean; naConta: boolean; itens: string[] };

/** Todos os pedidos de um cliente (pelo telefone), do mais novo para o mais antigo. */
export async function pedidosDoCliente(telefone: string): Promise<PedidoDoCliente[]> {
  const chave = telefoneChave(telefone);
  if (chave.length < 6) return [];
  // O telefone vem gravado de vários jeitos (+44, espaços invisíveis do WhatsApp...): compara já normalizado.
  const todos = await exec("SELECT numero, telefone FROM pedidos WHERE status != 'aguardando_pagamento' ORDER BY criado_em DESC LIMIT 20000");
  const numeros = todos.rows.filter((x) => telefoneChave(String(x.telefone)) === chave).map((x) => Number(x.numero)).slice(0, 500);
  if (!numeros.length) return [];
  const [r, conta] = await Promise.all([
    exec(`SELECT * FROM pedidos WHERE numero IN (${numeros.map(() => "?").join(",")}) ORDER BY criado_em DESC`, numeros),
    pedidosNaConta(),
  ]);
  return r.rows
    .map((x) => linhaParaPedido(x as Record<string, unknown>))
    .map((p) => ({
      numero: p.numero, token: p.token, criadoEm: p.criadoEm, agendadoPara: p.agendadoPara ?? null, status: p.status, total: p.total,
      pagamento: p.pagamento, pago: p.pago, naConta: conta.has(p.numero) || !!p.naConta,
      itens: p.itens.map((l) => `${l.qtd}× ${l.nome}`),
    }));
}

export type PedidoDoDia = { numero: number; token: string; nome: string; telefone: string; endereco: string; postcode: string; retirada: boolean; status: string; total: number; criadoEm: string; saiuEm: string | null; entregueEm: string | null; agendadoPara: string | null; distanciaM: number | null; itens: string[] };

/** Pedidos de um intervalo (feitos, saídos ou entregues nele), em ordem de horário. */
export async function pedidosNoIntervalo(ini: string, fim: string): Promise<PedidoDoDia[]> {
  const r = await exec(
    `SELECT * FROM pedidos WHERE status != 'aguardando_pagamento' AND (
       (criado_em >= ? AND criado_em < ?) OR (saiu_em >= ? AND saiu_em < ?) OR (entregue_em >= ? AND entregue_em < ?) OR (agendado_para >= ? AND agendado_para < ?)
     ) ORDER BY criado_em ASC LIMIT 300`,
    [ini, fim, ini, fim, ini, fim, ini, fim],
  );
  return r.rows.map((x) => linhaParaPedido(x as Record<string, unknown>)).map((p) => ({
    numero: p.numero, token: p.token, nome: p.nome, telefone: p.telefone, endereco: p.endereco, postcode: p.postcode, retirada: !!p.retirada,
    status: p.status, total: p.total, criadoEm: p.criadoEm, saiuEm: p.saiuEm ?? null, entregueEm: p.entregueEm ?? null,
    agendadoPara: p.agendadoPara ?? null, distanciaM: p.distanciaM ?? null, itens: p.itens.map((l) => `${l.qtd}× ${l.nome}`),
  }));
}
