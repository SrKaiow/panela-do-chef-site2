import { exec } from "./db";

/**
 * Presente da Retrospectiva: 1 código = 1 pedido, garantido no banco (mesmo com dois pedidos ao mesmo tempo).
 * A linha de `presente_uso` diz qual pedido está com o código; número negativo = pedido sendo feito agora.
 * - Pedido cancelado devolve o código.
 * - Pedido no cartão que não foi pago: o pedido novo fica com o código e o antigo é cancelado
 *   (assim não dá para pagar depois, nem trocar para dinheiro, e usar o presente duas vezes).
 */
const PRESO_MS = 2 * 60_000; // reserva de um pedido que caiu no meio: solta sozinha depois de 2 min
const MOTIVO = "Presente da Retrospectiva usado em outro pedido";

let tabelaPronta = false;
async function tabela() {
  if (tabelaPronta) return;
  await exec("CREATE TABLE IF NOT EXISTS presente_uso (codigo TEXT PRIMARY KEY, numero INTEGER NOT NULL, em TEXT NOT NULL)");
  tabelaPronta = true;
}

/** Reserva o código para o pedido que vai ser criado agora. Devolve a marca da reserva (para confirmar ou soltar). */
export async function reservarPresente(codigo: string): Promise<number> {
  await tabela();
  // pedidos feitos antes desta trava: o mais recente que não foi cancelado passa a ser o dono do código
  await exec(
    "INSERT OR IGNORE INTO presente_uso (codigo, numero, em) SELECT cupom, numero, criado_em FROM pedidos WHERE cupom = ? AND status != 'cancelado' ORDER BY numero DESC LIMIT 1",
    [codigo],
  );
  const marca = -(1 + Math.floor(Math.random() * 2_000_000_000));
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    const agora = new Date().toISOString();
    const ins = await exec("INSERT OR IGNORE INTO presente_uso (codigo, numero, em) VALUES (?, ?, ?)", [codigo, marca, agora]);
    if (ins.rowsAffected > 0) return marca;

    const r = await exec("SELECT numero, em FROM presente_uso WHERE codigo = ?", [codigo]);
    const dono = r.rows[0] as Record<string, unknown> | undefined;
    if (!dono) continue; // acabaram de soltar: tenta de novo
    const n = Number(dono.numero);
    if (n < 0) {
      // outro pedido com o mesmo código está sendo feito neste instante (ex.: clique duplo)
      if (Date.now() - Date.parse(String(dono.em)) < PRESO_MS) throw new Error("Já tem um pedido sendo feito com esse presente. Espere um instante e confira os seus pedidos. 🧡");
    } else {
      const p = await exec("SELECT status, pago FROM pedidos WHERE numero = ?", [n]);
      const x = p.rows[0] as Record<string, unknown> | undefined;
      const status = x ? String(x.status) : "cancelado";
      if (status === "aguardando_pagamento" && !Number(x?.pago)) {
        // pedido no cartão que ficou sem pagar: cancela (só se continuar sem pagar) e o novo fica com o presente
        const c = await exec(
          "UPDATE pedidos SET status = 'cancelado', status_em = ?, cancel_motivo = COALESCE(cancel_motivo, ?) WHERE numero = ? AND status = 'aguardando_pagamento' AND pago = 0",
          [agora, MOTIVO, n],
        );
        if (!c.rowsAffected) continue; // foi pago agora mesmo: confere de novo
      } else if (status !== "cancelado") {
        throw new Error("Esse presente já foi usado. 🧡");
      }
    }
    // troca o dono só se ninguém trocou antes (dois pedidos ao mesmo tempo: só um consegue)
    const up = await exec("UPDATE presente_uso SET numero = ?, em = ? WHERE codigo = ? AND numero = ?", [marca, agora, codigo, n]);
    if (up.rowsAffected > 0) return marca;
  }
  throw new Error("Não deu para confirmar o presente agora. Tente de novo em instantes.");
}

/** O pedido foi criado: ele passa a ser o dono do código, e nenhum outro pedido sem pagar fica com o mesmo presente. */
export async function confirmarPresente(codigo: string, marca: number, numero: number) {
  const agora = new Date().toISOString();
  await exec("UPDATE presente_uso SET numero = ?, em = ? WHERE codigo = ? AND numero = ?", [numero, agora, codigo, marca]);
  await exec(
    "UPDATE pedidos SET status = 'cancelado', status_em = ?, cancel_motivo = COALESCE(cancel_motivo, ?) WHERE cupom = ? AND numero != ? AND status = 'aguardando_pagamento' AND pago = 0",
    [agora, MOTIVO, codigo, numero],
  );
}

/** O pedido não chegou a ser criado: devolve o código. */
export async function soltarPresente(codigo: string, marca: number) {
  try { await exec("DELETE FROM presente_uso WHERE codigo = ? AND numero = ?", [codigo, marca]); } catch { /* a reserva solta sozinha em 2 min */ }
}
