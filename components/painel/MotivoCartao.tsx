"use client";

import { useState } from "react";

const MOTIVOS: Record<string, string> = {
  INSUFFICIENT_FUNDS: "saldo insuficiente no cartão",
  GENERIC_DECLINE: "o banco recusou (sem dizer o motivo)",
  ADDRESS_VERIFICATION_FAILURE: "o endereço/postcode não bate com o do cartão",
  CVV_FAILURE: "código de segurança (CVV) errado",
  INVALID_EXPIRATION: "data de validade errada",
  INVALID_CARD: "número do cartão inválido",
  CARD_EXPIRED: "cartão vencido",
  CARD_DECLINED_VERIFICATION_REQUIRED: "o banco pediu verificação e não foi concluída",
  VERIFY_CVV_FAILURE: "código de segurança (CVV) errado",
  VERIFY_AVS_FAILURE: "o endereço/postcode não bate com o do cartão",
  TRANSACTION_LIMIT: "passou do limite do cartão",
  INVALID_PIN: "PIN errado",
  PAN_FAILURE: "número do cartão inválido",
  CARD_NOT_SUPPORTED: "cartão não aceito",
};
type T = { quando: string; status: string; bandeira: string | null; final: string | null; erros: string[] };

/** Pedido aguardando cartão: mostra se o cliente chegou a tentar pagar e por que o banco recusou. */
export default function MotivoCartao({ numero }: { numero: number }) {
  const [res, setRes] = useState<T[] | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");

  async function ver() {
    setCarregando(true); setErro("");
    try {
      const r = await fetch(`/api/painel/square-tentativas?numero=${numero}`, { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      setRes(d.tentativas);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não consegui ver.");
    } finally {
      setCarregando(false);
    }
  }

  if (!res) {
    return (
      <div className="motivo-cartao">
        <button className="btn" onClick={ver} disabled={carregando}>{carregando ? "Vendo..." : "🔎 Por que não pagou?"}</button>
        {erro && <small className="erro">{erro}</small>}
      </div>
    );
  }
  const falhas = res.filter((t) => t.status === "FAILED");
  return (
    <div className="motivo-cartao">
      {res.length === 0 ? (
        <p><strong>Nenhuma tentativa de pagamento.</strong> O cliente não chegou a pôr o cartão (desistiu ou travou antes). Vale mandar o link ou os dados para transferência.</p>
      ) : falhas.length === 0 ? (
        <p>Teve tentativa aprovada nesse valor, mas pode ser de outro pedido. Confira na Square.</p>
      ) : (
        <>
          <p><strong>O banco do cliente recusou {falhas.length}×.</strong> Não é problema do site.</p>
          <ul>
            {falhas.map((t, i) => {
              const motivos = [...new Set(t.erros.map((e) => MOTIVOS[e.split(":")[0]] ?? e.split(":")[0]))];
              return (
                <li key={i}>
                  {new Date(t.quando).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })} · {t.bandeira ?? "cartão"}{t.final ? ` final ${t.final}` : ""}: {motivos.join(" e ")}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
