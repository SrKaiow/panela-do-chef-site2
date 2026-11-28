/** Pedidos feitos neste aparelho (para achar de novo se o cliente fechar a página). */
export const CHAVE_MEUS_PEDIDOS = "panela-meus-pedidos";
export type MeuPedido = { token: string; numero: number; em: string };

export function guardarMeuPedido(p: { token?: string; numero?: number }) {
  if (!p.token || !p.numero) return;
  try {
    const lista = (JSON.parse(localStorage.getItem(CHAVE_MEUS_PEDIDOS) || "[]") as MeuPedido[]).filter((x) => x.token !== p.token);
    lista.unshift({ token: p.token, numero: p.numero, em: new Date().toISOString() });
    localStorage.setItem(CHAVE_MEUS_PEDIDOS, JSON.stringify(lista.slice(0, 10)));
  } catch {}
}

export function lerMeusPedidos(horas = 36): MeuPedido[] {
  try {
    const lista = JSON.parse(localStorage.getItem(CHAVE_MEUS_PEDIDOS) || "[]") as MeuPedido[];
    return lista.filter((x) => Date.now() - Date.parse(x.em) < horas * 3600_000);
  } catch {
    return [];
  }
}
