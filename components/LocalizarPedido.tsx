"use client";

import { useEffect, useState } from "react";
import { guardarMeuPedido, lerMeusPedidos, type MeuPedido } from "@/lib/meusPedidos";

const ROTULO: Record<string, string> = {
  aguardando_pagamento: "Aguardando pagamento", novo: "Recebido", confirmado: "Aceito", preparando: "Na cozinha 👨‍🍳",
  saiu: "Saiu para entrega 🚗", entregue: "Entregue ✓",
};
type Achado = { numero: number; token: string; status: string; criadoEm: string; retirada: boolean };
const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

export default function LocalizarPedido() {
  const [telefone, setTelefone] = useState("");
  const [postcode, setPostcode] = useState("");
  const [erro, setErro] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [achados, setAchados] = useState<Achado[] | null>(null);
  const [neste, setNeste] = useState<MeuPedido[]>([]);

  useEffect(() => {
    setNeste(lerMeusPedidos(48));
    try {
      const c = JSON.parse(localStorage.getItem("panela-cliente") || "null");
      if (c?.telefone) setTelefone(c.telefone);
      if (c?.postcode) setPostcode(c.postcode);
    } catch {}
  }, []);

  async function buscar(e: React.FormEvent) {
    e.preventDefault();
    setErro(""); setBuscando(true); setAchados(null);
    try {
      const r = await fetch("/api/pedido/localizar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ telefone, postcode }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      for (const p of [...d.pedidos].reverse()) guardarMeuPedido(p);
      if (d.pedidos.length === 1) { window.location.href = `/pedido/${d.pedidos[0].token}`; return; }
      setAchados(d.pedidos);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não consegui buscar agora. Tente de novo.");
    } finally {
      setBuscando(false);
    }
  }

  return (
    <>
      {neste.length > 0 && (
        <section style={{ display: "grid", gap: 8 }}>
          <strong>Pedidos feitos neste celular</strong>
          {neste.map((p) => (
            <a key={p.token} className="pedido-achado" href={`/pedido/${p.token}`}>
              <span><strong>Pedido #{p.numero}</strong> · {quando(p.em)}</span><span>Acompanhar →</span>
            </a>
          ))}
        </section>
      )}
      <form className="avaliar" onSubmit={buscar}>
        <label className="campo" htmlFor="lp-tel">Telefone do pedido
          <input id="lp-tel" required inputMode="tel" autoComplete="tel" value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="07xxx xxxxxx" />
        </label>
        <label className="campo" htmlFor="lp-pc">Postcode do pedido
          <input id="lp-pc" required autoComplete="postal-code" value={postcode} onChange={(e) => setPostcode(e.target.value.toUpperCase())} placeholder="KT17 1JW" />
        </label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button className="principal" type="submit" disabled={buscando}><span>{buscando ? "Procurando..." : "Localizar meu pedido"}</span><span aria-hidden="true">🔎</span></button>
      </form>
      {achados && (
        <section style={{ display: "grid", gap: 8 }}>
          <strong>Achamos estes pedidos:</strong>
          {achados.map((p) => (
            <a key={p.token} className="pedido-achado" href={`/pedido/${p.token}`}>
              <span><strong>Pedido #{p.numero}</strong> · {quando(p.criadoEm)}<br /><small>{p.retirada && p.status === "saiu" ? "Pronto para retirar" : ROTULO[p.status] ?? p.status}</small></span>
              <span>Ver →</span>
            </a>
          ))}
        </section>
      )}
    </>
  );
}
