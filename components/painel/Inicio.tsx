"use client";

import { useEffect, useState } from "react";
import type { Cardapio } from "@/lib/cardapio";
import { DIAS, avisoAtivo, especiaisFuturos, pausaEfetiva, soColetaAtiva, type Ajustes } from "@/lib/ajustes";
import { emLondres, estadoLoja } from "@/lib/horario";
import type { Pedido } from "@/lib/db";
import type { Salvar } from "./Admin";

const gbp = (p: number) => "£" + (p / 100).toFixed(2);
const diaLondres = (d: Date) => d.toLocaleDateString("en-GB", { timeZone: "Europe/London" });

export default function Inicio({ cardapio, ajustes, salvarAjustes, ir }: { cardapio: Cardapio; ajustes: Ajustes; salvarAjustes: Salvar<Ajustes>; ir: (s: string, sub?: string) => void }) {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let vivo = true;
    const carregar = async () => {
      try {
        const r = await fetch("/api/painel/pedidos", { cache: "no-store" });
        if (r.ok && vivo) setPedidos((await r.json()).pedidos);
      } catch {}
    };
    carregar();
    const t = setInterval(carregar, 20000);
    return () => { vivo = false; clearInterval(t); };
  }, []);

  const aviso = avisoAtivo(ajustes);
  const fechadaPorVoce = pausaEfetiva(ajustes);
  const especiais = especiaisFuturos(ajustes);
  const estado = estadoLoja(ajustes.horarios, fechadaPorVoce, new Date(), aviso?.ate, especiais);
  const avisoAgendado = !aviso && ajustes.aviso?.de && Date.now() < new Date(ajustes.aviso.de).getTime() ? ajustes.aviso : null;
  const quandoAviso = (iso: string) => new Date(iso).toLocaleString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
  const hoje = diaLondres(new Date());
  const validos = pedidos.filter((p) => p.status !== "cancelado" && p.status !== "aguardando_pagamento");
  const deHoje = validos.filter((p) => diaLondres(new Date(p.criadoEm)) === hoje);
  const vendas = deHoje.reduce((s, p) => s + p.total, 0);
  const ticket = deHoje.length ? Math.round(vendas / deHoje.length) : 0;
  const ativos = validos.filter((p) => ["novo", "confirmado", "preparando", "saiu"].includes(p.status));
  const reservas = validos.filter((p) => p.agendadoPara && new Date(p.agendadoPara).getTime() > Date.now() && p.status !== "entregue");
  const semFoto = cardapio.itens.filter((i) => !i.imagem);
  const esgotados = cardapio.itens.filter((i) => !i.disponivel);

  // Mais vendidos (últimos pedidos carregados).
  const contagem = new Map<string, number>();
  for (const p of validos) for (const l of p.itens) contagem.set(l.nome, (contagem.get(l.nome) ?? 0) + l.qtd);
  const top = [...contagem.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  async function alternarPausa() {
    setSalvando(true);
    await salvarAjustes(fechadaPorVoce ? { ...ajustes, pausado: false, aviso: aviso ? null : ajustes.aviso } : { ...ajustes, pausado: true });
    setSalvando(false);
  }

  const soColeta = soColetaAtiva(ajustes);
  async function alternarSoColeta() {
    setSalvando(true);
    if (soColeta) await salvarAjustes({ ...ajustes, soColeta: null });
    else {
      // Liga até o fim do dia de hoje (meia-noite de Londres).
      const [y, m, d] = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" }).split("-").map(Number);
      const ate = new Date(Date.UTC(y, m - 1, d + 1) - londresOffsetMs());
      await salvarAjustes({ ...ajustes, soColeta: { de: new Date().toISOString(), ate: ate.toISOString() } });
    }
    setSalvando(false);
  }

  const diaHoje = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" });

  return (
    <div className="sq-pagina">
      <div className="sq-cabeca">
        <div>
          <h1>Olá, Chef</h1>
          <p className="sq-sub">{diaHoje.charAt(0).toUpperCase() + diaHoje.slice(1)}</p>
        </div>
      </div>

      <section className={"sq-cartao sq-loja " + (estado.aberto ? "aberta" : "fechada")}>
        <div>
          <span className="sq-rotulo">Loja online</span>
          <strong>{estado.aberto ? "Aberta, recebendo pedidos" : aviso ? "Fechada com aviso na tela" : fechadaPorVoce ? "Fechada por você" : "Fechada (fora do horário)"}</strong>
          {aviso && <span className="sq-sub">Aviso: “{aviso.titulo}” · sai sozinho {new Date(aviso.ate).toLocaleString("pt-BR", { weekday: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })}</span>}
          {avisoAgendado && <span className="sq-sub">Aviso agendado: “{avisoAgendado.titulo}” · entra {quandoAviso(avisoAgendado.de!)} · sai {quandoAviso(avisoAgendado.ate)}</span>}
          {Object.keys(especiais).length > 0 && (
            <span className="sq-sub">
              Horário especial: {Object.entries(especiais).map(([d, h]) => `${new Date(d + "T12:00:00Z").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" })} ${h ? `${h[0]}–${h[1]}` : "fechado"}`).join(" · ")}
            </span>
          )}
          <span className="sq-sub">
            {estado.aberto
              ? `Fecha sozinha às ${estado.fechaAs}. Depois disso o site mostra "Cozinha fechada" e aceita reservas.`
              : estado.proxima
                ? `Reabre ${estado.proxima.quando} às ${estado.proxima.abre}. Enquanto isso, os clientes podem reservar.`
                : "Nenhum horário de abertura configurado."}
          </span>
        </div>
        <button className={"sq-btn " + (fechadaPorVoce ? "sq-btn-primario" : "sq-btn-perigo")} onClick={alternarPausa} disabled={salvando}>
          {fechadaPorVoce ? (aviso ? "Tirar o aviso e reabrir" : "Reabrir a cozinha") : "Fechar a cozinha agora"}
        </button>
      </section>

      <section className={"sq-cartao sq-loja " + (soColeta ? "fechada" : "aberta")}>
        <div>
          <span className="sq-rotulo">Delivery</span>
          <strong>{soColeta ? "Hoje só coleta · delivery desligado" : "Delivery ligado"}</strong>
          <span className="sq-sub">
            {soColeta && ajustes.soColeta
              ? `O site mostra "Hoje somente coleta" e não aceita entrega até ${new Date(ajustes.soColeta.ate).toLocaleString("pt-BR", { weekday: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })}. Depois volta sozinho.`
              : "Dia de evento? Deixe só coleta: o cliente pede pelo site e retira na porta. Volta sozinho à meia-noite."}
          </span>
        </div>
        <button className={"sq-btn " + (soColeta ? "sq-btn-primario" : "sq-btn-perigo")} onClick={alternarSoColeta} disabled={salvando}>
          {soColeta ? "Ligar o delivery de novo" : "Só coleta hoje"}
        </button>
      </section>

      <section className="sq-metricas" aria-label="Resumo de hoje">
        <div className="sq-cartao"><span className="sq-rotulo">Vendas hoje</span><strong className="num">{gbp(vendas)}</strong></div>
        <div className="sq-cartao"><span className="sq-rotulo">Pedidos hoje</span><strong className="num">{deHoje.length}</strong></div>
        <div className="sq-cartao"><span className="sq-rotulo">Ticket médio</span><strong className="num">{gbp(ticket)}</strong></div>
        <button className="sq-cartao sq-clicavel" onClick={() => ir("pedidos")}><span className="sq-rotulo">Em andamento</span><strong className="num">{ativos.length}</strong></button>
      </section>

      <div className="sq-duas">
        <section className="sq-cartao">
          <h2>Reservas para depois</h2>
          {reservas.length === 0 ? (
            <p className="sq-sub">Nenhuma reserva. Quando a cozinha estiver fechada, os pedidos agendados aparecem aqui.</p>
          ) : (
            <ul className="sq-lista">
              {reservas.slice(0, 6).map((p) => (
                <li key={p.numero}>
                  <span>#{p.numero} · {p.nome}</span>
                  <span className="sq-sub">{new Date(p.agendadoPara!).toLocaleString("pt-BR", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })} · {gbp(p.total)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="sq-cartao">
          <h2>Mais pedidos</h2>
          {top.length === 0 ? <p className="sq-sub">Ainda sem pedidos para mostrar.</p> : (
            <ol className="sq-lista">
              {top.map(([nome, n]) => <li key={nome}><span>{nome}</span><span className="num">{n}</span></li>)}
            </ol>
          )}
        </section>

        <section className="sq-cartao">
          <h2>Cardápio</h2>
          <ul className="sq-lista">
            <li><span>Itens no cardápio</span><span className="num">{cardapio.itens.length}</span></li>
            <li>
              <button className="sq-link" onClick={() => ir("itens")}>Itens sem foto</button>
              <span className={"num" + (semFoto.length ? " sq-alerta" : "")}>{semFoto.length}</span>
            </li>
            <li>
              <button className="sq-link" onClick={() => ir("itens")}>Esgotados</button>
              <span className="num">{esgotados.length}</span>
            </li>
          </ul>
        </section>

        <section className="sq-cartao">
          <h2>Horários da semana</h2>
          <ul className="sq-lista">
            {ajustes.horarios.map((h, i) => (
              <li key={i} className={i === emLondres(new Date()).dow ? "sq-hoje" : ""}>
                <span>{DIAS[i]}</span>
                <span className="sq-sub">{h ? `${h[0]} – ${h[1]}` : "Fechado"}</span>
              </li>
            ))}
          </ul>
          <button className="sq-link" onClick={() => ir("horarios")}>Editar horários</button>
        </section>
      </div>
    </div>
  );
}

/** Diferença entre Londres e UTC agora (0 no inverno, 1 h no verão). */
function londresOffsetMs() {
  const agora = new Date();
  const l = new Date(agora.toLocaleString("en-US", { timeZone: "Europe/London" }));
  const u = new Date(agora.toLocaleString("en-US", { timeZone: "UTC" }));
  return l.getTime() - u.getTime();
}
