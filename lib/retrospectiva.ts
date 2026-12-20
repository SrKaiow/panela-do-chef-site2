/** Retrospectiva 2026: dados de cada cliente (gerados no painel) e o presente (voucher pessoal). */
import { exec, lerConfig } from "./db";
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
  /** Código do presente desta pessoa (ex.: PDC7K2M9Q). Só vale com o telefone dela. */
  voucher?: string;
};

export type DadosTrajetoria = { geradoEm: string; clientes: ClienteTrajetoria[]; semTelefone: number };

export type VoucherCfg = { ativo: boolean; pct: number; ate: string };
export const VOUCHER_PADRAO: VoucherCfg = { ativo: false, pct: 10, ate: "2027-01-31" };

export const lerTrajetoria = () => lerConfig<DadosTrajetoria>("trajetoria-2026");
export async function lerVoucherCfg(): Promise<VoucherCfg> {
  return { ...VOUCHER_PADRAO, ...((await lerConfig<Partial<VoucherCfg>>("retrospectiva-voucher")) ?? {}) };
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

/**
 * Confere um presente da retrospectiva. null = não é um código de presente.
 * telefone null = só confere o código (carrinho); com telefone = exige que seja o da pessoa (na hora do pedido).
 */
export async function acharVoucher(codigo: unknown, telefone: string | null): Promise<{ codigo: string; pct: number } | { erro: string } | null> {
  const c = normalizarCupom(codigo);
  if (!/^PDC[A-Z0-9]{6}$/.test(c)) return null;
  const [cfg, d] = await Promise.all([lerVoucherCfg(), lerTrajetoria()]);
  const cli = d?.clientes.find((x) => x.voucher === c);
  if (!cli) return null;
  if (!cfg.ativo || cfg.pct <= 0) return { erro: "Esse presente ainda não foi liberado. Volta em breve! 🎁" };
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  if (hoje > cfg.ate) return { erro: "Esse presente já venceu." };
  if (telefone !== null && principalDe(chaveTel(telefone)) !== cli.telefone) {
    return { erro: "Esse presente é pessoal: use o mesmo telefone da sua retrospectiva." };
  }
  const r = await exec("SELECT 1 FROM pedidos WHERE cupom = ? AND status NOT IN ('cancelado', 'aguardando_pagamento') LIMIT 1", [c]);
  if (r.rows.length) return { erro: "Esse presente já foi usado. 🧡" };
  return { codigo: c, pct: cfg.pct };
}
