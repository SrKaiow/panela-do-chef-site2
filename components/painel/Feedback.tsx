"use client";

import { useEffect, useState } from "react";

/**
 * Pedir avaliação: todo mundo que pediu no dia, com a mensagem pronta para o WhatsApp.
 * "Enviar para o próximo" abre o WhatsApp do próximo cliente da fila já com o texto; é só tocar em enviar e voltar.
 */
type C = { numero: number; token: string; nome: string; telefone: string; criadoEm: string; status: string; pedidos: number[]; avaliou: boolean; enviadoEm: string | null };
type Aviso = (a: { tipo: "ok" | "erro"; texto: string }) => void;

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
const diaLondres = (desloc: number) => new Date(Date.now() + desloc * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
const wa = (tel: string) => "44" + tel.replace(/\D/g, "").replace(/^0/, "");
const primeiroNome = (n: string) => { const p = n.trim().split(/\s+/)[0] ?? ""; return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase(); };

// Sem emoji: pelo link do WhatsApp no computador vários viram "?".
function mensagem(c: C, hoje: boolean) {
  return `Oi, ${primeiroNome(c.nome)}! Aqui é o Chef Kaio, da Panela do Chef.\n\n` +
    `Obrigado pelo seu pedido${hoje ? " de hoje" : ""}! O que você achou? Sua opinião ajuda demais a gente a melhorar.\n\n` +
    `Leva só 1 minutinho para avaliar (e pode mandar foto também):\nhttps://paneladochef.co.uk/pedido/${c.token}\n\nMuito obrigado!`;
}

export default function Feedback({ avisar }: { avisar: Aviso }) {
  const [desloc, setDesloc] = useState(0);
  const [lista, setLista] = useState<C[] | null>(null);
  const dia = diaLondres(desloc);

  async function carregar() {
    try {
      const r = await fetch(`/api/painel/feedback?dia=${dia}`, { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      setLista(d.clientes);
    } catch (e) {
      avisar({ tipo: "erro", texto: e instanceof Error ? e.message : "Não consegui carregar." });
    }
  }
  useEffect(() => { setLista(null); carregar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [dia]);

  async function marcar(c: C, desfazer = false) {
    const r = await fetch("/api/painel/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enviado: c.numero, dia, desfazer }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok) setLista(d.clientes);
  }
  function enviar(c: C) {
    window.open(`https://wa.me/${wa(c.telefone)}?text=${encodeURIComponent(mensagem(c, desloc === 0))}`, "_blank", "noopener");
    marcar(c);
  }

  const fila = (lista ?? []).filter((c) => !c.enviadoEm && !c.avaliou);
  const enviados = (lista ?? []).filter((c) => c.enviadoEm).length;
  const avaliaram = (lista ?? []).filter((c) => c.avaliou).length;

  return (
    <div className="sq-pagina">
      <div className="sq-cabeca">
        <div>
          <h1>Pedir avaliação</h1>
          <p className="sq-sub">Todo mundo que pediu no dia. Toque em <b>Enviar para o próximo</b>: abre o WhatsApp do cliente com a mensagem e o link da avaliação prontos. Envie, volte aqui e toque de novo para o próximo.</p>
        </div>
        <div className="sq-segmentos" role="group" aria-label="Dia">
          <button className={"sq-btn" + (desloc === 0 ? " sq-btn-ativo" : "")} aria-pressed={desloc === 0} onClick={() => setDesloc(0)}>Hoje</button>
          <button className={"sq-btn" + (desloc === -1 ? " sq-btn-ativo" : "")} aria-pressed={desloc === -1} onClick={() => setDesloc(-1)}>Ontem</button>
        </div>
      </div>

      {!lista ? <p className="sq-carregando">Carregando...</p> : (
        <>
          <section className="sq-metricas" aria-label="Resumo">
            <div className="sq-cartao"><span className="sq-rotulo">Clientes que pediram</span><strong className="num">{lista.length}</strong></div>
            <div className="sq-cartao"><span className="sq-rotulo">Mensagem enviada</span><strong className="num">{enviados}</strong><span className="sq-sub">falta mandar para {fila.length}</span></div>
            <div className="sq-cartao"><span className="sq-rotulo">Já avaliaram</span><strong className="num">{avaliaram}</strong></div>
          </section>

          {fila.length > 0 && (
            <button className="sq-btn sq-btn-primario fb-proximo" onClick={() => enviar(fila[0])}>
              💬 Enviar para o próximo: {primeiroNome(fila[0].nome)} ({fila.length} na fila)
            </button>
          )}
          {lista.length > 0 && fila.length === 0 && <p className="sq-vazio">✓ Todo mundo de {desloc === 0 ? "hoje" : "ontem"} já recebeu a mensagem ou já avaliou.</p>}
          {lista.length === 0 && <p className="sq-vazio">Ninguém pediu {desloc === 0 ? "hoje" : "ontem"} ainda.</p>}

          <div className="fb-lista">
            {lista.map((c) => (
              <article key={c.telefone} className={"sq-cartao fb-cliente" + (c.enviadoEm || c.avaliou ? " feito" : "")}>
                <div>
                  <strong>{c.nome}</strong>
                  <span className="sq-sub">{c.telefone} · pedido{c.pedidos.length > 1 ? "s" : ""} #{c.pedidos.join(", #")} · {hora(c.criadoEm)}{c.status !== "entregue" ? " · ainda não entregue" : ""}</span>
                </div>
                <div className="fb-acoes">
                  {c.avaliou ? <span className="fb-selo ok">⭐ Já avaliou</span>
                    : c.enviadoEm ? <><span className="fb-selo">✓ Enviado {hora(c.enviadoEm)}</span><button className="sq-link" onClick={() => marcar(c, true)}>Desfazer</button></>
                    : <button className="sq-btn btn-zap" onClick={() => enviar(c)}>Enviar</button>}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
