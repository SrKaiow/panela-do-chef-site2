/** Retrospectiva 2026: dados de cada cliente (gerados no painel) e os presentes. */
import { exec, lerConfig, salvarConfig } from "./db";
import { GOLDEN, ehGolden } from "./goldenTicket";
import { AJUSTES_TRAJETORIA } from "./trajetoriaAjustes";
import { normalizarCupom } from "./cupons";

export type ClienteTrajetoria = {
  telefone: string;
  nome: string;
  pedidos: number;
  valor: number; // pence
  primeiro: string;
  ultimo: string;
  favoritos: [string, number][];
  antigo: number;
  novo: number;
  cidade?: string;
  posicao?: number;
  ajustado?: boolean;
  /** Código do presente desta pessoa (ex.: PDC7K2M9Q). Só vale com o telefone dela (ou entregando no postcode dela). */
  voucher?: string;
  /** Postcodes de entrega usados nos pedidos (sem espaço, ex.: KT171JW): acha a retrospectiva de quem mudou de número. */
  postcodes?: string[];
  /** Outros números da mesma pessoa (mesmo primeiro nome no mesmo postcode): pedidos somados aqui. */
  outrosTelefones?: string[];
};

export type DadosTrajetoria = { geradoEm: string; clientes: ClienteTrajetoria[]; semTelefone: number };

/**
 * Campanha: de `inicio` a `fim` (datas de Londres, inclusive).
 * Top 5 (pódio) ganha `premioTop` (resgate pelo WhatsApp), com `dias` dias úteis a partir do dia em que abre a retrospectiva.
 * Os demais ganham `pct`% no site, válido até `ateCupom` (data fixa, inclusive).
 */
export type VoucherCfg = {
  ativo: boolean; pct: number; dias: number; inicio: string; fim: string; ateCupom: string; premioTop: string; topN: number;
  /** Lançada: a página inicial abre a retrospectiva sozinha (vídeo obrigatório) para quem ainda não viu. */
  lancada: boolean;
};
export const VOUCHER_PADRAO: VoucherCfg = {
  ativo: true, pct: 20, dias: 6, inicio: "2026-12-20", fim: "2027-01-01", ateCupom: "2027-01-01",
  premioTop: "1 Açaí 750ml + 1 Batata Recheada", topN: 5, lancada: false,
};

export const lerTrajetoria = () => lerConfig<DadosTrajetoria>("trajetoria-2026");
export async function lerVoucherCfg(): Promise<VoucherCfg> {
  return { ...VOUCHER_PADRAO, ...((await lerConfig<Partial<VoucherCfg>>("retrospectiva-voucher")) ?? {}) };
}

/** Quando cada pessoa abriu a retrospectiva (telefone → ISO). O prazo do presente conta daqui. */
export const lerResgates = async () => (await lerConfig<Record<string, string>>("retrospectiva-resgates")) ?? {};

/** Postcode britânico sem espaço e em maiúsculas ("kt17 1jw" → "KT171JW"); "" se não for um postcode. */
export const normPostcode = (p: unknown) => {
  const x = String(p ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(x) ? x : "";
};
/** Mesmo primeiro nome? ("Thay" e "Thayná" contam; sem acento, maiúsculas tanto faz) */
export function mesmoNome(a: string, b: string) {
  const f = (s: string) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z ]/g, " ").trim().split(/\s+/)[0] ?? "";
  const x = f(a), y = f(b);
  if (!x || !y) return false;
  return x === y || (Math.min(x.length, y.length) >= 3 && (x.startsWith(y) || y.startsWith(x)));
}

/** Últimos 10 dígitos (07xxx, +44 7xxx e 447xxx viram o mesmo número). */
export const chaveTel = (t: unknown) => String(t ?? "").replace(/\D/g, "").slice(-10);

/** Pessoa com dois números (ex.: Thayná): qualquer um leva ao principal. */
export function principalDe(tel10: string) {
  for (const a of AJUSTES_TRAJETORIA) if (a.numeros.includes(tel10)) return a.numeros[0];
  return tel10;
}

const ALFA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function gerarCodigo() {
  const b = crypto.getRandomValues(new Uint8Array(6));
  return "PDC" + Array.from(b, (x) => ALFA[x % ALFA.length]).join("");
}

/** Primeiro nome bonito: "PAULO GIMENEZ" → "Paulo"; "thay tamanini" → "Thay". */
export function primeiroNome(n: string) {
  const p = (n || "").trim().split(/\s+/)[0] || "";
  return p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : "";
}

/** Nome para o pódio público: primeiro nome + inicial do sobrenome ("Isabella A."). */
export function nomePodio(n: string) {
  const p = (n || "").trim().split(/\s+/).filter(Boolean).map((x) => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase());
  if (p.length < 2) return p[0] ?? "";
  if (/^j[uú]nior$/i.test(p[p.length - 1])) return `${p[0]} ${p[p.length - 1]}`;
  return `${p[0]} ${p[p.length - 1].charAt(0)}.`;
}

/* ---------- datas (Londres) e dias úteis ---------- */
export const hojeLondres = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Europe/London" });
// Feriados bancários da Inglaterra que caem na campanha
const FERIADOS = new Set(["2026-12-25", "2026-12-28", "2027-01-01", "2027-04-02", "2027-04-05"]);
const util = (iso: string) => {
  const d = new Date(iso + "T12:00:00Z").getUTCDay();
  return d !== 0 && d !== 6 && !FERIADOS.has(iso);
};
const maisUm = (iso: string) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
/** Último dia válido: conta `n` dias úteis a partir do dia (inclui o próprio dia se for útil). */
export function validoAte(diaIso: string, n: number) {
  let d = diaIso, c = 0;
  if (util(d)) c = 1;
  while (c < n) { d = maisUm(d); if (util(d)) c++; }
  return d;
}

/** Registra o primeiro desbloqueio (se ainda não tinha) e devolve a data dele. */
export async function registrarResgate(tel10: string) {
  const r = await lerResgates();
  if (!r[tel10]) { r[tel10] = new Date().toISOString(); await salvarConfig("retrospectiva-resgates", r); }
  return r[tel10];
}

export type InfoPresente = {
  codigo: string; tipo: "top" | "pct"; pct: number; premio: string; ate: string; final: string; liberado: boolean;
  /** já saiu num pedido (que não foi cancelado) */
  usado?: boolean;
};

/** O presente já saiu num pedido de verdade (pedido cancelado devolve o presente; cartão sem pagar não conta). */
export async function presenteUsado(codigo: string) {
  const r = await exec("SELECT 1 FROM pedidos WHERE cupom = ? AND status NOT IN ('cancelado', 'aguardando_pagamento') LIMIT 1", [normalizarCupom(codigo)]);
  return r.rows.length > 0;
}

/** Monta o presente de um cliente (posição 1-based). null = sem presente (fora da campanha). */
export function montarPresente(c: ClienteTrajetoria, posicao: number, cfg: VoucherCfg, desbloqueio: string | null): InfoPresente | null {
  if (!c.voucher) return null;
  const dia = desbloqueio ? hojeLondres(new Date(desbloqueio)) : hojeLondres();
  const top = posicao <= cfg.topN;
  return {
    codigo: c.voucher,
    tipo: top ? "top" : "pct",
    pct: cfg.pct,
    premio: cfg.premioTop,
    ate: top ? validoAte(dia < cfg.inicio ? cfg.inicio : dia, cfg.dias) : cfg.ateCupom,
    final: c.telefone.slice(-4),
    liberado: cfg.ativo && hojeLondres() >= cfg.inicio,
  };
}

/**
 * Confere um presente no carrinho/pedido. null = não é um código de presente.
 * telefone null = só confere o código (carrinho); com telefone = exige que seja o da pessoa (na hora do pedido).
 */
/** Golden Ticket: 1 uso por código e só para quem nunca pediu (site ou histórico do ano, que inclui a Square). */
async function acharGolden(c: string, telefone: string | null): Promise<{ codigo: string; pct: number; umItem: true } | { erro: string }> {
  if (await presenteUsado(c)) return { erro: "Esse Golden Ticket já foi usado. 🧡" };
  if (telefone !== null) {
    const t10 = chaveTel(telefone);
    if (t10.length < 10) return { erro: "Confira o seu telefone para usar o Golden Ticket." };
    const r = await exec(
      "SELECT 1 FROM pedidos WHERE status NOT IN ('cancelado', 'aguardando_pagamento') AND replace(replace(replace(replace(telefone, ' ', ''), '+', ''), '-', ''), '(', '') LIKE ? LIMIT 1",
      ["%" + t10],
    );
    const d = r.rows.length ? null : await lerTrajetoria().catch(() => null);
    const jaCliente = r.rows.length > 0 || !!d?.clientes.some((x) => x.telefone === principalDe(t10) || !!x.outrosTelefones?.includes(t10));
    if (jaCliente) return { erro: "O Golden Ticket vale só no primeiro pedido. Você já é de casa! 🧡" };
  }
  return { codigo: c, pct: GOLDEN.pct, umItem: true };
}

export async function acharVoucher(codigo: unknown, telefone: string | null, postcode: string | null = null): Promise<{ codigo: string; pct: number; premio?: string; umItem?: boolean } | { erro: string } | null> {
  const c = normalizarCupom(codigo);
  if (ehGolden(c)) return acharGolden(c, telefone);
  if (!/^PDC[A-Z0-9]{6}$/.test(c)) return null;
  const [cfg, d, resg] = await Promise.all([lerVoucherCfg(), lerTrajetoria(), lerResgates()]);
  const lista = d?.clientes ?? [];
  const i = lista.findIndex((x) => x.voucher === c);
  if (i < 0) return null;
  const cli = lista[i];
  if (!cfg.ativo || hojeLondres() < cfg.inicio) return { erro: "Esse presente ainda não foi liberado. Volta em breve! 🎁" };
  const quando = resg[cli.telefone];
  if (!quando) return { erro: "Abre a sua Retrospectiva 2026 primeiro para liberar o presente 🎁" };
  const p = montarPresente(cli, i + 1, cfg, quando)!;
  if (hojeLondres() > p.ate) return { erro: `Esse presente já venceu (valia até ${p.ate.split("-").reverse().join("/")}) 😢` };
  const pc = normPostcode(postcode);
  const t10 = chaveTel(telefone);
  const mesmoTel = principalDe(t10) === cli.telefone || !!cli.outrosTelefones?.includes(t10);
  if (telefone !== null && !mesmoTel && !(pc && cli.postcodes?.includes(pc))) {
    return { erro: "Esse presente é pessoal: use o mesmo telefone da sua retrospectiva (ou entregue no mesmo postcode)." };
  }
  if (await presenteUsado(c)) return { erro: "Esse presente já foi usado. 🧡" };
  // pódio: o prêmio (açaí + batata) sai de graça no próprio pedido do site
  if (i + 1 <= cfg.topN) return { codigo: c, pct: 0, premio: cfg.premioTop };
  return { codigo: c, pct: cfg.pct };
}

/** Dados gerais da retrospectiva (iguais para todo mundo): números do ano, carinho dos clientes e o pódio. */
export async function retrospectivaGeral() {
  const { listarAvaliacoes } = await import("./db");
  const { getAjustes } = await import("./dados");
  const { whatsappInternacional } = await import("./ajustes");
  const [dados, avs, ajustes, cfg] = await Promise.all([lerTrajetoria().catch(() => null), listarAvaliacoes(true).catch(() => []), getAjustes(), lerVoucherCfg()]);
  const cl = dados?.clientes ?? [];
  const podio = cl.slice(0, 5).map((c) => ({ nome: nomePodio(c.nome), primeiro: primeiroNome(c.nome), cidade: c.cidade || null, pedidos: c.pedidos }));
  const notas = avs.map((a) => a.nota);
  return {
    podio,
    totalPedidos: cl.reduce((s, c) => s + c.pedidos, 0),
    totalClientes: cl.length,
    clientesTxt: ajustes.clientesSatisfeitos ?? "",
    media: notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : 0,
    nAval: notas.length,
    avaliacoes: avs.filter((a) => a.texto && a.texto.trim().length >= 2).map((a) => ({ nome: a.nome, local: a.local, nota: a.nota, texto: a.texto, avatar: a.avatar })),
    whats: whatsappInternacional(ajustes.telefone),
    /** o presente da campanha (para chamar a pessoa na tela do telefone) */
    presente: cfg.ativo ? { pct: cfg.pct, premio: cfg.premioTop, topN: cfg.topN } : null,
  };
}
