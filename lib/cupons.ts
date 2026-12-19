/** Cupons de desconto do site (ficam nos ajustes do painel). */
export type Cupom = { codigo: string; pct: number; ativo: boolean; apelidos?: string[] };

/** "chef kaio", "Ochefkaio", "CHEFKAIO" → "CHEFKAIO" (sem espaço, acento ou símbolo). */
export function normalizarCupom(c: unknown) {
  return String(c ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 30);
}

export function acharCupom(cupons: Cupom[] | undefined, codigo: unknown): Cupom | null {
  const c = normalizarCupom(codigo);
  if (!c) return null;
  return (cupons ?? []).find((x) => x.ativo && x.pct > 0 && (normalizarCupom(x.codigo) === c || (x.apelidos ?? []).some((a) => normalizarCupom(a) === c))) ?? null;
}

/** Desconto em pence sobre os itens (não vale para a taxa de entrega). */
export const descontoCupom = (subtotal: number, pct: number) => Math.round((subtotal * Math.min(50, Math.max(0, pct))) / 100);
