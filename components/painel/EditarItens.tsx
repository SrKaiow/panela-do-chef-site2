"use client";

import { useEffect, useMemo, useState } from "react";
import type { Pedido } from "@/lib/db";
import { formatar, precoLinha, totalLinha, resumirEscolhas, soAcai, DETALHE_SO_ACAI, type Cardapio, type Item, type LinhaCarrinho } from "@/lib/cardapio";
import { FolhaItem } from "../Loja";

/**
 * Editar os itens de um pedido em aberto (cliente ligou pedindo mais uma coisa).
 * Dinheiro / na conta: muda o próprio pedido. Pago no cartão: vira um complemento "cobrar na entrega".
 */
type Novo = LinhaCarrinho & { chave: string };

export default function EditarItens({ pedido, onFechar, onSalvo }: { pedido: Pedido; onFechar: () => void; onSalvo: (msg: string) => void }) {
  const [cardapio, setCardapio] = useState<Cardapio | null>(null);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<Item | null>(null);
  const [novos, setNovos] = useState<Novo[]>([]);
  const [remover, setRemover] = useState<number[]>([]);
  const [salvando, setSalvando] = useState(false);
  const pagoCartao = pedido.pagamento === "cartao" && pedido.pago;

  useEffect(() => {
    fetch("/api/painel/cardapio", { cache: "no-store" }).then((r) => r.json()).then(setCardapio).catch(() => setErro("Não consegui carregar o cardápio."));
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !aberto && onFechar();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [aberto, onFechar]);

  const itensVisiveis = useMemo(() => {
    if (!cardapio) return [];
    const q = busca.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    return cardapio.itens.filter((i) => !i.id.startsWith("natal-") && (!q || i.nome.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(q)));
  }, [cardapio, busca]);

  const itemPorId = (id: string) => cardapio?.itens.find((i) => i.id === id);
  const precoNovo = (l: LinhaCarrinho) => { const it = itemPorId(l.itemId); return it && cardapio ? totalLinha(cardapio, it, l.selecoes, l.qtd) : 0; };
  const detalhe = (l: LinhaCarrinho) => {
    const it = itemPorId(l.itemId);
    if (!it) return "";
    return [...(it.escolhas ?? []).map((e) => (l.selecoes[e.grupo]?.length ? resumirEscolhas(l.selecoes[e.grupo]) : "")).filter(Boolean), ...(soAcai(it, l.selecoes) ? [DETALHE_SO_ACAI] : []), ...(l.obs ? [`Obs.: ${l.obs}`] : [])].join(" · ");
  };
  const somaNovos = novos.reduce((s, l) => s + precoNovo(l), 0);
  const somaTirados = pedido.itens.filter((_, i) => remover.includes(i)).reduce((s, l) => s + l.total, 0);
  const novoTotal = pedido.total + somaNovos - somaTirados;
  const mudou = novos.length > 0 || remover.length > 0;

  async function salvar() {
    setSalvando(true); setErro("");
    try {
      const r = await fetch(`/api/painel/pedidos/${pedido.numero}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ editarItens: { adicionar: novos.map(({ itemId, qtd, selecoes, obs }) => ({ itemId, qtd, selecoes, obs })), remover } }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      onSalvo(d.complemento
        ? `Criado o pedido #${d.complemento} (complemento do #${pedido.numero}) · cobrar ${formatar(d.total)} em dinheiro na entrega.`
        : `Pedido #${pedido.numero} atualizado · novo total ${formatar(d.total)}.`);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não consegui salvar.");
      setSalvando(false);
    }
  }

  return (
    <div className="ei-fundo" role="dialog" aria-modal="true" aria-labelledby="ei-titulo" onClick={(e) => e.target === e.currentTarget && onFechar()}>
      <div className="ei-caixa">
        <header className="ei-cab">
          <div>
            <h2 id="ei-titulo">Editar pedido #{pedido.numero}</h2>
            <span className="ei-sub">{pedido.nome} · {pedido.pagamento === "dinheiro" ? (pedido.naConta ? "na conta" : "dinheiro") : pedido.pago ? "pago no cartão" : "cartão"}</span>
          </div>
          <button className="ei-x" onClick={onFechar} aria-label="Fechar">×</button>
        </header>

        {pagoCartao && (
          <p className="ei-aviso">💳 Esse pedido já foi <strong>pago no cartão</strong>. O que você adicionar vira um <strong>pedido complementar</strong> (cobrar em dinheiro na entrega), que sai junto com este.</p>
        )}

        <section className="ei-bloco">
          <h3>No pedido agora</h3>
          <ul className="ei-lista">
            {pedido.itens.map((l, i) => {
              const tirado = remover.includes(i);
              return (
                <li key={i} className={tirado ? "tirado" : ""}>
                  <span><strong>{l.qtd}× {l.nome}</strong>{l.detalhes.length > 0 && <small>{l.detalhes.join(" · ")}</small>}</span>
                  <span className="ei-preco">{formatar(l.total)}</span>
                  {!pagoCartao && (
                    <button className="ei-mini" onClick={() => setRemover((r) => (tirado ? r.filter((x) => x !== i) : [...r, i]))}>
                      {tirado ? "Desfazer" : "Tirar"}
                    </button>
                  )}
                </li>
              );
            })}
            {novos.map((l) => (
              <li key={l.chave} className="novo">
                <span><strong>➕ {l.qtd}× {itemPorId(l.itemId)?.nome}</strong>{detalhe(l) && <small>{detalhe(l)}</small>}</span>
                <span className="ei-preco">{formatar(precoNovo(l))}</span>
                <button className="ei-mini" onClick={() => setNovos((n) => n.filter((x) => x.chave !== l.chave))}>Tirar</button>
              </li>
            ))}
          </ul>
        </section>

        <section className="ei-bloco">
          <h3>Adicionar item</h3>
          <input className="ei-busca" placeholder="🔎 Procurar no cardápio (ex.: batata, pastel, açaí)" value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
          {!cardapio && !erro && <p className="ei-sub">Carregando cardápio...</p>}
          <div className="ei-cardapio">
            {cardapio && cardapio.categorias.map((cat) => {
              const its = itensVisiveis.filter((i) => i.categoria === cat.id);
              if (!its.length) return null;
              return (
                <div key={cat.id}>
                  <h4>{cat.nome}</h4>
                  <div className="ei-itens">
                    {its.map((it) => (
                      <button key={it.id} className="ei-item" onClick={() => setAberto(it)} title={it.disponivel ? "" : "Esgotado no site (dá para pôr mesmo assim se você tiver)"}>
                        {it.imagem && <img src={it.imagem} alt="" loading="lazy" />}
                        <span>{it.nome}{!it.disponivel && <em> · esgotado</em>}</span>
                        <strong>{formatar(Math.round(it.preco * 100))}</strong>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <footer className="ei-rodape">
          {erro && <p className="ei-erro" role="alert">{erro}</p>}
          <div className="ei-totais">
            <span>Total antes <strong>{formatar(pedido.total)}</strong></span>
            {mudou && <span>{pagoCartao ? "Complemento a cobrar" : "Novo total"} <strong className="ei-novo">{formatar(pagoCartao ? somaNovos : novoTotal)}</strong></span>}
          </div>
          <div className="ei-botoes">
            <button className="sq-btn" onClick={onFechar}>Cancelar</button>
            <button className="sq-btn sq-btn-primario" disabled={!mudou || salvando} onClick={salvar}>
              {salvando ? "Salvando..." : pagoCartao ? `Criar complemento (${formatar(somaNovos)})` : "Salvar alterações"}
            </button>
          </div>
        </footer>
      </div>

      {aberto && cardapio && (
        <div className="ei-folha">
          <FolhaItem
            cardapio={{ ...cardapio, itens: cardapio.itens.map((i) => (i.id === aberto.id ? { ...i, disponivel: true } : i)) }}
            item={{ ...aberto, disponivel: true }}
            onFechar={() => setAberto(null)}
            onAdicionar={(l) => { setNovos((n) => [...n, { ...l, chave: Math.random().toString(36).slice(2) }]); setAberto(null); setBusca(""); }}
          />
        </div>
      )}
    </div>
  );
}
