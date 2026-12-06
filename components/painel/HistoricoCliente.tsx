"use client";

import { useState } from "react";
import type { PedidoDoCliente } from "@/lib/db";

const gbp = (p: number) => "£" + (p / 100).toFixed(2);
const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "Europe/London" }).replace(".", "");
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
/** Segunda-feira (Londres) da semana de uma data, para agrupar. */
function segunda(iso: string) {
  const d = new Date(new Date(iso).toLocaleString("en-US", { timeZone: "Europe/London" }));
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}
function pagamento(p: PedidoDoCliente) {
  if (p.status === "cancelado") return { txt: "Cancelado", cls: "cancelado" };
  if (p.naConta) return { txt: "Na conta", cls: "conta" };
  if (p.pagamento === "cartao") return p.pago ? { txt: "Pago no site", cls: "pago" } : { txt: "Cartão pendente", cls: "pendente" };
  return { txt: "Dinheiro", cls: "pago" };
}

/** Botão "Ver pedidos": abre a lista com o dia e a hora exatos de cada pedido do cliente, separada por semana. */
export default function HistoricoCliente({ telefone }: { telefone: string }) {
  const [aberto, setAberto] = useState(false);
  const [pedidos, setPedidos] = useState<PedidoDoCliente[] | null>(null);
  const [erro, setErro] = useState("");

  async function alternar() {
    const abrir = !aberto;
    setAberto(abrir);
    if (!abrir || pedidos) return;
    try {
      const r = await fetch(`/api/painel/clientes?historico=${encodeURIComponent(telefone)}`, { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      setPedidos(d.pedidos);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não consegui carregar.");
    }
  }

  const semanas: [string, PedidoDoCliente[]][] = [];
  for (const p of pedidos ?? []) {
    const s = segunda(p.criadoEm);
    const g = semanas.find((x) => x[0] === s);
    if (g) g[1].push(p); else semanas.push([s, [p]]);
  }

  return (
    <div className="hc">
      <button type="button" className="sq-btn hc-botao" aria-expanded={aberto} onClick={alternar}>
        📅 {aberto ? "Esconder pedidos" : "Ver dias e horários dos pedidos"}
      </button>
      {aberto && (
        <div className="hc-lista">
          {erro && <p className="sq-erro">{erro}</p>}
          {!pedidos && !erro && <p className="sq-sub">Carregando...</p>}
          {pedidos && pedidos.length === 0 && <p className="sq-sub">Nenhum pedido encontrado.</p>}
          {semanas.map(([s, ps]) => {
            const valendo = ps.filter((p) => p.status !== "cancelado");
            return (
              <section key={s}>
                <h4>Semana de {s} <span>{valendo.length} pedido{valendo.length === 1 ? "" : "s"} · {gbp(valendo.reduce((t, p) => t + p.total, 0))}</span></h4>
                <ul>
                  {ps.map((p) => {
                    const pg = pagamento(p);
                    return (
                      <li key={p.numero} className={p.status === "cancelado" ? "cancelado" : ""}>
                        <div className="hc-quando"><b>{dia(p.criadoEm)}</b><span>{hora(p.criadoEm)}</span></div>
                        <div className="hc-info">
                          <a href={`/pedido/${p.token}`} target="_blank" rel="noreferrer">#{p.numero}</a> · {p.itens.join(", ")}
                          {p.agendadoPara && <small> · agendado p/ {dia(p.agendadoPara)} {hora(p.agendadoPara)}</small>}
                        </div>
                        <div className="hc-valor"><b>{gbp(p.total)}</b><span className={"hc-pg " + pg.cls}>{pg.txt}</span></div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
