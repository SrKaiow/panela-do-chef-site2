/**
 * Golden Ticket de Natal 2026: 30 vouchers impressos (etiqueta na Niimbot), 50% OFF.
 * Cada código vale 1 vez e só no primeiro pedido do telefone. Os códigos mudam só no último caractere
 * (pedido do Chef: GOLD-4K7P, GOLD-4K7A, …). Sem letras que confundem (I, O) nem 0/1.
 */
export const GOLDEN = { ativo: true, pct: 50, base: "GOLD4K7", finais: "PABCDEFGHJKLMNQRSTUVWXYZ23456789" };
/** Códigos já normalizados (sem hífen), na ordem dos tickets: Nº 1 = GOLD4K7P. */
export const CODIGOS_GOLDEN = [...GOLDEN.finais].map((f) => GOLDEN.base + f);
export const ehGolden = (c: string) => GOLDEN.ativo && CODIGOS_GOLDEN.includes(c);
/** "GOLD4K7P" -> "GOLD-4K7P" (como está impresso) */
export const goldenImpresso = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;
