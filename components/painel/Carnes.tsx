"use client";

import { useEffect, useState } from "react";

/**
 * Aba Carnes: as carnes da ceia que saíram para o açougue produzir.
 * Entra a carne avulsa (recheada, temperada ou tradicional) e a carne extra escolhida dentro dos kits.
 * A carne que já vem no kit (Chester, frango assado...) fica de fora: essa é comprada no mercado.
 */
type LinhaCarne = { nome: string; kg: number; detalhes: string[]; origem: string | null };
type PedidoCarne = { numero: number; criadoEm: string; nome: string; status: string; pago: boolean; agendadoPara: string | null; carnes: LinhaCarne[]; kg: number };
type Dados = { pedidos: PedidoCarne[]; acougue: { nome: string; telefone: string }; enviados: Record<string, string> };
type Aviso = (a: { tipo: "ok" | "erro"; texto: string }) => void;

const kg = (n: number) => `${n % 1 ? n.toFixed(1).replace(".", ",") : n}kg`;
const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
const diaEntrega = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "Europe/London" }) : "a combinar";

/** 07123 456789 -> 447123456789 (formato do wa.me) */
function wa(tel: string) {
  let n = tel.replace(/\D/g, "");
  if (n.startsWith("00")) n = n.slice(2);
  if (n.startsWith("0")) n = "44" + n.slice(1);
  return n;
}
const linhaTexto = (l: LinhaCarne) => `${kg(l.kg)} ${l.nome}${l.detalhes.length ? ` (${l.detalhes.join(", ")})` : ""}`;

// Sem emoji: o WhatsApp no computador troca vários por "?" quando vêm pelo link.
function mensagem(p: PedidoCarne) {
  return [
    `*Novo pedido de carnes · Panela do Chef*`,
    `Pedido #${p.numero}`,
    ``,
    ...p.carnes.map(linhaTexto),
    ``,
    `Total: *${kg(p.kg)}*`,
    `Entrega da ceia: ${diaEntrega(p.agendadoPara)}`,
  ].join("\n");
}

/** Soma por carne + recheio (o que o açougue tem que produzir). */
function somar(pedidos: PedidoCarne[]) {
  const m = new Map<string, { texto: string; kg: number; pedidos: number }>();
  for (const p of pedidos) for (const l of p.carnes) {
    const texto = l.nome + (l.detalhes.length ? ` (${l.detalhes.join(", ")})` : "");
    const a = m.get(texto) ?? { texto, kg: 0, pedidos: 0 };
    a.kg += l.kg; a.pedidos += 1;
    m.set(texto, a);
  }
  return [...m.values()].sort((a, b) => b.kg - a.kg);
}

export default function Carnes({ avisar }: { avisar: Aviso }) {
  const [d, setD] = useState<Dados | null>(null);
  const [filtro, setFiltro] = useState<"enviar" | "todos">("enviar");
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState("");
  const [tel, setTel] = useState("");

  async function carregar() {
    try {
      const r = await fetch("/api/painel/carnes", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erro);
      setD(j);
    } catch (e) {
      avisar({ tipo: "erro", texto: e instanceof Error ? e.message : "Não consegui carregar as carnes." });
    }
  }
  useEffect(() => {
    carregar();
    const t = setInterval(carregar, 30_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function enviarApi(corpo: unknown) {
    const r = await fetch("/api/painel/carnes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.erro);
    setD(j);
  }

  async function salvarAcougue() {
    try {
      await enviarApi({ acougue: { nome, telefone: tel } });
      setEditando(false);
      avisar({ tipo: "ok", texto: "WhatsApp do açougue salvo." });
    } catch (e) {
      avisar({ tipo: "erro", texto: e instanceof Error ? e.message : "Não consegui salvar." });
    }
  }

  function mandar(p: PedidoCarne) {
    if (!d?.acougue.telefone) { setEditando(true); avisar({ tipo: "erro", texto: "Coloque primeiro o WhatsApp do açougue." }); return; }
    window.open(`https://wa.me/${wa(d.acougue.telefone)}?text=${encodeURIComponent(mensagem(p))}`, "_blank", "noopener");
    enviarApi({ enviado: p.numero, sim: true }).catch(() => {});
  }
  function mandarLista() {
    if (!d?.acougue.telefone) { setEditando(true); return; }
    const t = [
      `*Lista de carnes · Panela do Chef*`,
      `(todos os pedidos até ${quando(new Date().toISOString())})`,
      ``,
      ...somar(d.pedidos).map((s) => `${kg(s.kg)} ${s.texto}`),
      ``,
      `Total: *${kg(d.pedidos.reduce((s, p) => s + p.kg, 0))}* em ${d.pedidos.length} pedido(s)`,
    ].join("\n");
    window.open(`https://wa.me/${wa(d.acougue.telefone)}?text=${encodeURIComponent(t)}`, "_blank", "noopener");
  }

  if (!d) return <div className="sq-pagina"><p className="sq-carregando">Carregando...</p></div>;

  const aEnviar = d.pedidos.filter((p) => !d.enviados[p.numero]);
  const lista = filtro === "enviar" ? aEnviar : d.pedidos;
  const totalKg = d.pedidos.reduce((s, p) => s + p.kg, 0);
  const resumo = somar(d.pedidos);
  const semNumero = !d.acougue.telefone;

  return (
    <div className="sq-pagina">
      <div className="sq-cabeca">
        <div>
          <h1>Carnes 🥩</h1>
          <p className="sq-sub">As carnes da Ceia de Natal para o açougue produzir: as avulsas (recheadas, temperadas, tradicionais) e a carne extra que o cliente põe no kit. A carne que já vem no kit (Chester, frango...) não entra aqui.</p>
        </div>
        {d.pedidos.length > 0 && <button className="sq-btn" onClick={mandarLista}>📋 Mandar lista total para o açougue</button>}
      </div>

      <section className="sq-cartao">
        {semNumero || editando ? (
          <>
            <h2>WhatsApp do açougue</h2>
            <div className="sq-linha2">
              <label className="sq-campo">Nome<input value={nome} placeholder={d.acougue.nome} onChange={(e) => setNome(e.target.value)} /></label>
              <label className="sq-campo">WhatsApp<input inputMode="tel" value={tel} placeholder="07xxx xxxxxx" onChange={(e) => setTel(e.target.value)} /></label>
            </div>
            <span style={{ display: "flex", gap: 8 }}>
              <button className="sq-btn sq-btn-primario" disabled={!tel} onClick={salvarAcougue}>Salvar</button>
              {!semNumero && <button className="sq-btn" onClick={() => setEditando(false)}>Cancelar</button>}
            </span>
          </>
        ) : (
          <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <span>Os pedidos vão para <strong>{d.acougue.nome}</strong> · {d.acougue.telefone}</span>
            <button className="sq-btn" onClick={() => { setNome(d.acougue.nome); setTel(d.acougue.telefone); setEditando(true); }}>Trocar número</button>
          </span>
        )}
      </section>

      <section className="sq-metricas" aria-label="Resumo">
        <div className="sq-cartao"><span className="sq-rotulo">Pedidos com carne</span><strong className="num">{d.pedidos.length}</strong><span className="sq-sub">avulsa ou extra no kit</span></div>
        <div className="sq-cartao"><span className="sq-rotulo">Total para produzir</span><strong className="num">{kg(totalKg)}</strong><span className="sq-sub">somando todos os pedidos</span></div>
        <div className="sq-cartao"><span className="sq-rotulo">Falta mandar para o açougue</span><strong className={"num" + (aEnviar.length ? " doces-alerta" : "")}>{aEnviar.length}</strong><span className="sq-sub">{aEnviar.length ? "toque em \"Mandar no WhatsApp\"" : "tudo enviado"}</span></div>
      </section>

      {resumo.length > 0 && (
        <section className="sq-cartao">
          <h2>O que saiu (para produzir)</h2>
          <div className="sq-tabela-caixa">
            <table className="sq-tabela">
              <thead><tr><th>Carne</th><th className="direita">Kg</th><th className="direita">Pedidos</th></tr></thead>
              <tbody>
                {resumo.map((s) => (
                  <tr key={s.texto}><td>{s.texto}</td><td className="direita num">{kg(s.kg)}</td><td className="direita num">{s.pedidos}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="sq-segmentos" role="group" aria-label="Filtro">
        <button className={"sq-btn" + (filtro === "enviar" ? " sq-btn-ativo" : "")} aria-pressed={filtro === "enviar"} onClick={() => setFiltro("enviar")}>A mandar ({aEnviar.length})</button>
        <button className={"sq-btn" + (filtro === "todos" ? " sq-btn-ativo" : "")} aria-pressed={filtro === "todos"} onClick={() => setFiltro("todos")}>Todos ({d.pedidos.length})</button>
      </div>

      {lista.length === 0 && (
        <p className="sq-vazio">{d.pedidos.length ? "Tudo já foi mandado para o açougue." : "Ainda não saiu nenhuma carne. Quando um cliente pedir carne na Ceia (avulsa ou extra no kit), aparece aqui."}</p>
      )}

      <div className="doces-lista">
        {lista.map((p) => {
          const enviadoEm = d.enviados[p.numero];
          return (
            <article key={p.numero} className={"sq-cartao doces-pedido" + (enviadoEm ? " enviado" : "")}>
              <header>
                <div>
                  <h2>Pedido #{p.numero} · {p.nome}</h2>
                  <span className="sq-sub">Feito em {quando(p.criadoEm)} · entrega {diaEntrega(p.agendadoPara)}</span>
                </div>
                <span className={"doces-selo " + (p.pago ? "pago" : "pendente")}>{p.pago ? "Pago" : "Pagamento pendente"}</span>
              </header>
              <ul className="sq-lista">
                {p.carnes.map((l, i) => (
                  <li key={i}><span>{linhaTexto(l)}{l.origem && <em className="sq-sub"> · extra do {l.origem}</em>}</span><span className="num">{kg(l.kg)}</span></li>
                ))}
                <li><strong>Total de carne</strong><strong className="num">{kg(p.kg)}</strong></li>
              </ul>
              <footer>
                {enviadoEm ? (
                  <>
                    <span className="doces-ok">✓ Mandado para o {d.acougue.nome} em {quando(enviadoEm)}</span>
                    <button className="sq-btn" onClick={() => mandar(p)}>Mandar de novo</button>
                    <button className="sq-link" onClick={() => enviarApi({ enviado: p.numero, sim: false })}>Desmarcar</button>
                  </>
                ) : (
                  <button className="sq-btn doces-wa" onClick={() => mandar(p)}>
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2zm0 18.2a8.2 8.2 0 01-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1112 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 01-3.3-2.9c-.3-.4.3-.4.7-1.4a.5.5 0 000-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 00-.7.3 3 3 0 00-.9 2.2 5.1 5.1 0 001.1 2.7 11.7 11.7 0 004.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 001.8-1.2 2.2 2.2 0 00.2-1.2c-.1-.1-.3-.2-.5-.3z" /></svg>
                    Mandar no WhatsApp para o açougue
                  </button>
                )}
              </footer>
            </article>
          );
        })}
      </div>
    </div>
  );
}
