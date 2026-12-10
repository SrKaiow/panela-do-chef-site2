"use client";

import { useState } from "react";
import type { PedidoDoDia } from "@/lib/db";

const gbp = (p: number) => "£" + (p / 100).toFixed(2);
const hora = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }) : null);
const minutos = (iso: string | null) => (iso ? Number(new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }).replace(":", "")) : null);

/** Buscar por data (e horário): todos os pedidos do dia, com a hora do pedido, da saída e da entrega e o endereço. */
export default function BuscaPorData() {
  const [aberto, setAberto] = useState(false);
  const [dia, setDia] = useState("");
  const [hh, setHh] = useState("");
  const [lista, setLista] = useState<PedidoDoDia[] | null>(null);
  const [carregando, setCarregando] = useState(false);

  async function buscar(d: string) {
    setDia(d);
    if (!d) return setLista(null);
    setCarregando(true);
    try {
      const r = await fetch(`/api/painel/clientes?dia=${d}`, { cache: "no-store" });
      const j = await r.json();
      setLista(j.pedidos ?? []);
    } finally {
      setCarregando(false);
    }
  }

  // Horário escolhido: destaca o que estava acontecendo (entre a saída e a entrega, ou o pedido mais perto).
  const alvo = hh ? Number(hh.replace(":", "")) : null;
  const naHora = (p: PedidoDoDia) => {
    if (alvo == null) return false;
    const s = minutos(p.saiuEm), e = minutos(p.entregueEm), c = minutos(p.criadoEm);
    if (s != null && e != null && alvo >= s && alvo <= e) return true;
    return c != null && Math.abs(c - alvo) <= 30;
  };

  return (
    <section className="sq-cartao bd">
      <button type="button" className="sq-btn bd-abrir" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>🔎 {aberto ? "Fechar busca por data" : "Buscar por data e horário"}</button>
      {aberto && (
        <>
          <div className="bd-campos">
            <label className="sq-campo">Dia<input type="date" value={dia} onChange={(e) => buscar(e.target.value)} /></label>
            <label className="sq-campo">Horário (opcional)<input type="time" value={hh} onChange={(e) => setHh(e.target.value)} /></label>
          </div>
          {carregando && <p className="sq-sub">Buscando...</p>}
          {lista && !carregando && (lista.length === 0 ? <p className="sq-sub">Nenhum pedido nesse dia.</p> : (
            <ul className="bd-lista">
              {lista.map((p) => (
                <li key={p.numero} className={(naHora(p) ? "alvo " : "") + (p.status === "cancelado" ? "cancelado" : "")}>
                  <div className="bd-horas">
                    <span>Pedido <b>{hora(p.criadoEm)}</b></span>
                    {p.saiuEm && <span>Saiu <b>{hora(p.saiuEm)}</b></span>}
                    {p.entregueEm && <span>{p.retirada ? "Retirado" : "Entregue"} <b>{hora(p.entregueEm)}</b></span>}
                  </div>
                  <div className="bd-info">
                    <strong>#{p.numero} · {p.nome}</strong>
                    <span>{p.retirada ? "Coleta na porta" : `${p.endereco}, ${p.postcode}`}{p.distanciaM ? ` · ${(p.distanciaM / 1609.344).toFixed(1)} mi` : ""}</span>
                    <small>{p.itens.join(", ")} · {gbp(p.total)}{p.status === "cancelado" ? " · cancelado" : ""}</small>
                  </div>
                  {!p.retirada && p.postcode && (
                    <a className="sq-link" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.endereco}, ${p.postcode}`)}`} target="_blank" rel="noreferrer">Mapa</a>
                  )}
                </li>
              ))}
            </ul>
          ))}
        </>
      )}
    </section>
  );
}
