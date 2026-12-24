"use client";

import AvisoAtualizado from "@/components/AvisoAtualizado";

import { guardarMeuPedido } from "@/lib/meusPedidos";

import { useEffect, useMemo, useState } from "react";
import { formatar, precoUnitario, totalLinha as totalDaLinha, resumirEscolhas, type Cardapio, type Item, type LinhaCarrinho } from "@/lib/cardapio";
import { FolhaItem, Fundo } from "./Loja";
import { DESCONTO_KG_NO_KIT as DESCONTO_KG } from "@/lib/natal";
import { emIngles, idiomaInicial, CHAVE_IDIOMA, type Idioma } from "@/lib/natalEn";

/**
 * Ceia de Natal: o cliente monta a ceia (kits, carnes recheadas, assados e porções),
 * escolhe o dia da entrega e paga no cartão. Só entrega, grátis até 5 milhas.
 * Carrinho separado do cardápio do dia (outra data de entrega).
 */
type Linha = LinhaCarrinho & { chave: string };
type Data = { valor: string; rotulo: string; dia?: string; hora?: number };
type Cotacao = { ok: true; milhas: number } | { ok: false; motivo: string } | null;

const CHAVE = "panela-carrinho-natal-v1";
const CHAVE_CLIENTE = "panela-cliente";

const SECOES: { prefixo: string; titulo: string; sub: string; tituloEn: string; subEn: string; porKg?: boolean; doces?: boolean }[] = [
  { prefixo: "natal-kit-", titulo: "Kits completos", sub: "A ceia completa, já com as carnes. Escolha pelo número de pessoas e, se quiser, adicione mais carne.", tituloEn: "Complete feast kits", subEn: "The whole Christmas dinner, meat included. Pick by the number of guests and add extra meat if you like." },
  { prefixo: "natal-recheado-", titulo: "Carnes avulsas · Recheados de Natal", sub: "Preço por kg: no + e − você escolhe quantos kg. Lagarto, picanha e frango recheado são vendidos por peça inteira (~2,5kg), para a carne ficar suculenta. Nos recheados, escolha o recheio: calabresa, bacon, queijo, cenoura, linguicinha ou o tempero do Chef.", tituloEn: "Roasts sold separately · Stuffed Christmas roasts", subEn: "Priced per kg: use + and − to choose how many kg. Silverside, picanha and stuffed chicken are sold as a whole piece (~2.5kg) so they stay juicy. For stuffed roasts, pick the filling: calabresa sausage, bacon, cheese, carrot, pork sausage or the Chef's seasoning.", porKg: true },
  { prefixo: "natal-porcao-", titulo: "Porções avulsas", sub: "Compre só o acompanhamento que quiser, sem precisar de kit, ou some à sua ceia.", tituloEn: "Sides sold separately", subEn: "Buy just the sides you want, no kit needed, or add them to your feast." },
  { prefixo: "natal-doce-", titulo: "Doces de Natal", sub: "A ceia não termina sem sobremesa: mousse de maracujá na travessa, feita pelo Chef.", tituloEn: "Christmas desserts", subEn: "No feast is complete without dessert: passion fruit mousse dish, made by the Chef.", doces: true },
];

/** O peso das carnes é cru: ao assar, a carne perde peso (evita reclamação depois). */
const AVISO_PESO = (en: boolean) => en
  ? "Please note: meat weights are raw weights, before roasting. Meat naturally loses some weight (water and fat) when roasted, so the cooked piece will weigh less."
  : "Importante: o peso das carnes é o peso cru, antes de assar. Ao assar, a carne perde naturalmente parte do peso (água e gordura), então a peça pronta pesa menos.";

const semPreco = (c: Cardapio, i: Item) => i.preco <= 0 && precoUnitario(c, i, {}) <= 0;
const GRUPO_CARNE_KIT = "natal-carne-kit";
/** Quantos kg de carne foram para dentro dos kits (cada kg sai £2 mais barato que avulso). */
const kgNoKit = (linhas: LinhaCarrinho[]) => linhas.reduce((s, l) => s + (l.selecoes[GRUPO_CARNE_KIT]?.length ?? 0) * l.qtd, 0);
/** Maior número de pessoas do kit ("até 7/9 pessoas" -> 9). */
const maxPessoas = (nome: string) => { const ns = (nome.split(" · ")[1] ?? "").match(/\d+/g); return ns ? Number(ns[ns.length - 1]) : 0; };
const EMOJI_DOCE: Record<string, string> = {
  "natal-doce-chocotone": "🎂", "natal-doce-morango": "🍓", "natal-doce-pudim": "🍮", "natal-doce-mousse": "🍧",
  "natal-doce-cesta": "🧺", "natal-doce-chocopote": "🍫", "natal-doce-brigadeiros": "🟤", "natal-doce-brigadeiro-40": "🍬", "natal-doce-paodemel": "🍯",
};
/** Contagem regressiva até o fim das encomendas (atualiza a cada segundo; null quando acabou). */
function useContagem(fim: string) {
  const [agora, setAgora] = useState<number | null>(null);
  useEffect(() => {
    setAgora(Date.now());
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (agora == null) return null;
  const ms = Date.parse(fim) - agora;
  if (ms <= 0) return null;
  const seg = Math.floor(ms / 1000);
  return { d: Math.floor(seg / 86400), h: Math.floor((seg % 86400) / 3600), m: Math.floor((seg % 3600) / 60), s: seg % 60 };
}

/** [anterior, melhor, seguinte, ...resto] pela ordem original dos kits. */
function ordemPodio(itens: Item[], melhorId: string) {
  const i = itens.findIndex((x) => x.id === melhorId);
  if (i < 1 || i >= itens.length - 1) return itens;
  const podio = [itens[i - 1], itens[i], itens[i + 1]];
  return [...podio, ...itens.filter((x) => !podio.includes(x))];
}

const temDoce = (linhas: LinhaCarrinho[]) => linhas.some((l) => l.itemId.startsWith("natal-doce-"));

export default function Natal({
  cardapio, datas, aberta, esgotada = false, raioMilhas, ultimoDia, encerraEm, whatsapp, cartao,
}: {
  cardapio: Cardapio; datas: Data[]; aberta: boolean; esgotada?: boolean; raioMilhas: number; ultimoDia: string; encerraEm: string; whatsapp: string; cartao: boolean;
}) {
  // Idioma: português ou inglês (anúncios para o público britânico).
  const [idioma, setIdioma] = useState<Idioma>("pt");
  useEffect(() => { const i = idiomaInicial(); setIdioma(i); try { localStorage.setItem(CHAVE_IDIOMA, i); } catch { /* ok */ } }, []);
  useEffect(() => { document.documentElement.lang = idioma === "en" ? "en-GB" : "pt-BR"; }, [idioma]);
  function trocarIdioma(i: Idioma) {
    setIdioma(i);
    try { localStorage.setItem(CHAVE_IDIOMA, i); } catch { /* ok */ }
  }
  const en = idioma === "en";
  const L = (pt: string, ing: string) => (en ? ing : pt);
  const t = (x: string) => (en ? emIngles(x) : x);
  // Quiz "pra quantas pessoas?": marca o kit ideal e o botão flutuante passa a chamar para ele.
  const [indicado, setIndicado] = useState<string | null>(null);
  const restante = useContagem(encerraEm);
  const [carrinho, setCarrinho] = useState<Linha[]>([]);
  const [aberto, setAberto] = useState<Item | null>(null);
  const [fechando, setFechando] = useState(false);
  // Veio do "sem sobremesa" no fechamento: depois de escolher o doce, volta para o fechamento.
  const [voltar, setVoltar] = useState(false);

  useEffect(() => {
    try {
      const s = localStorage.getItem(CHAVE);
      if (s) setCarrinho((JSON.parse(s) as Linha[]).filter((l) => cardapio.itens.some((i) => i.id === l.itemId)));
    } catch { /* carrinho vazio */ }
  }, [cardapio]);
  useEffect(() => {
    try { localStorage.setItem(CHAVE, JSON.stringify(carrinho)); } catch { /* sem armazenamento */ }
  }, [carrinho]);

  const itemPorId = (id: string) => cardapio.itens.find((i) => i.id === id);
  const totalLinha = (l: Linha) => { const it = itemPorId(l.itemId); return it ? totalDaLinha(cardapio, it, l.selecoes, l.qtd) : 0; };
  const total = carrinho.reduce((s, l) => s + totalLinha(l), 0);
  const qtdItens = carrinho.reduce((s, l) => s + l.qtd, 0);
  const faltaPreco = carrinho.some((l) => { const it = itemPorId(l.itemId); return it ? precoUnitario(cardapio, it, l.selecoes) <= 0 : false; });

  function adicionar(l: LinhaCarrinho) {
    const chave = JSON.stringify([l.itemId, l.selecoes, l.obs || ""]);
    setCarrinho((c) => {
      const existe = c.find((x) => x.chave === chave);
      if (existe) return c.map((x) => (x.chave === chave ? { ...x, qtd: Math.min(20, x.qtd + l.qtd) } : x));
      return [...c, { ...l, chave }];
    });
    setAberto(null);
    if (voltar) { setVoltar(false); setFechando(true); }
  }

  // Gatilhos dos kits: preço por pessoa, o kit que mais compensa e um exemplo real do "preço de kit".
  const kitsLista = cardapio.itens.filter((i) => i.id.startsWith("natal-kit-") && i.disponivel);
  const porPessoa = (i: Item) => { const n = maxPessoas(i.nome); return n ? Math.round(precoUnitario(cardapio, i, {}) / n) : 0; };
  const melhorKit = kitsLista.filter((i) => porPessoa(i) > 0).sort((a, b) => porPessoa(a) - porPessoa(b))[0];
  const anteriorDoMelhor = melhorKit
    ? kitsLista.filter((i) => porPessoa(i) > 0 && precoUnitario(cardapio, i, {}) < precoUnitario(cardapio, melhorKit, {})).sort((a, b) => precoUnitario(cardapio, b, {}) - precoUnitario(cardapio, a, {}))[0]
    : undefined;
  const economia = (i: Item) => (i.precoAntigo ? Math.round(i.precoAntigo * 100) - precoUnitario(cardapio, i, {}) : 0);
  const kitIndicado = indicado ? kitsLista.find((k) => k.id === indicado) : undefined;
  function indicar(id: string) {
    setIndicado(id);
    setTimeout(() => document.getElementById("kit-" + id)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  }
  // Pessoas -> kit (pelo maior número de pessoas de cada kit; o Premium é o último botão).
  const OPCOES_PESSOAS = [
    { rotulo: L("Até 4", "Up to 4"), n: 4 },
    { rotulo: L("5 a 9", "5 to 9"), n: 9 },
    { rotulo: L("10 a 15", "10 to 15"), n: 15 },
  ];
  const kitPara = (n: number) => kitsLista.filter((k) => maxPessoas(k.nome) >= n).sort((a, b) => maxPessoas(a.nome) - maxPessoas(b.nome))[0];
  const kitPremium = kitsLista.find((k) => /premium/i.test(k.nome));

  const dataFim = en ? `${Number(ultimoDia.split("-")[2])}th December` : ultimoDia.split("-").reverse().slice(0, 2).join("/");

  return (
    <div className={"natal" + (!aberta && !esgotada ? " natal-consulta" : "")}>
      <AvisoAtualizado en={en} />
      <header className={"natal-hero" + (esgotada ? " esgotada" : "")}>
        <span className="natal-hero-foto" aria-hidden="true" />
        <div className="miolo natal-hero-miolo">
          <div className="natal-topo-linha">
            <a href="/" className="natal-voltar">{L("← Cardápio do dia", "← Today's menu")}</a>
            <span className="natal-idioma" role="group" aria-label="Idioma / Language">
              <button type="button" aria-pressed={!en} onClick={() => trocarIdioma("pt")}>🇧🇷 PT</button>
              <button type="button" aria-pressed={en} onClick={() => trocarIdioma("en")}>🇬🇧 EN</button>
            </span>
          </div>
          {esgotada ? (
            <>
              <span className="natal-sobre"><span aria-hidden="true">🎄</span> {L("Ceia de Natal 2026", "Christmas Feast 2026")}</span>
              <span className="natal-esgotou">{L("Esgotado", "Sold out")}</span>
              <h1>{L("Ceia de Natal esgotada!", "Christmas Feast sold out!")}</h1>
              <p>{L("As encomendas estão encerradas: esgotamos e batemos o nosso recorde de vendas. Obrigado a todos que fizeram o seu pedido! 🙏", "Orders are now closed: we sold out and broke our sales record. Thank you to everyone who placed an order! 🙏")}</p>
              <ul className="natal-selos">
                <li>🏆 <strong>{L("Recorde de vendas", "Record sales")}</strong></li>
                <li>🔒 {L("Encomendas", "Orders")} <strong>{L("encerradas", "closed")}</strong></li>
                <li>🚚 {L("Quem já pediu:", "Already ordered?")} <strong>{L("entrega garantida", "delivery confirmed")}</strong></li>
              </ul>
              <a href="#natal-recado" className="principal natal-cta"><span>{L("Ler o recado do Chef", "Read the Chef's note")}</span><span aria-hidden="true">↓</span></a>
            </>
          ) : (
          <>
          <span className="natal-sobre"><span aria-hidden="true">🎅</span> {L("Ceia de Natal · Panela do Chef", "Christmas Feast · Panela do Chef")}</span>
          <h1>{L("Monte o seu kit natalino", "Build your Christmas feast")}</h1>
          <p>{L("Ceias completas, prontinhas para servir: kits, Chester, peru, pernil, carnes recheadas e porções. Você monta, paga no cartão e escolhe o dia da entrega, de 19 a 24/12.", "Brazilian Christmas dinner, ready to serve: feast kits, Chester, turkey, roast pork, stuffed roasts and sides. You choose, pay by card and pick your delivery day, from 19 to 24 December.")}</p>
          <ul className="natal-selos">
            <li>🗓 {L("Encomendas até", "Order by")} <strong>{dataFim} {L("às 17h", "at 5pm")}</strong></li>
            <li>🚚 {L("Entrega", "")} <strong>{L("grátis", "Free delivery")}</strong></li>
            <li>💳 {L("Pagamento", "Pay")} <strong>{L("no cartão", "by card")}</strong></li>
          </ul>
          {aberta && restante && (
            <div className="natal-contagem" role="timer" aria-label={L("Tempo até fechar as encomendas", "Time left to order")}>
              <span className="natal-contagem-titulo">{L("As encomendas fecham em", "Orders close in")}</span>
              <span className="natal-contagem-caixas">
                <span><b className="num">{restante.d}</b>{L("dias", "days")}</span>
                <span><b className="num">{String(restante.h).padStart(2, "0")}</b>{L("horas", "hours")}</span>
                <span><b className="num">{String(restante.m).padStart(2, "0")}</b>min</span>
                <span><b className="num">{String(restante.s).padStart(2, "0")}</b>{L("seg", "sec")}</span>
              </span>
            </div>
          )}
          {aberta
            ? <a href="#natal-quiz" className="principal natal-cta"><span>{L("Montar minha ceia agora", "Build my feast now")}</span><span aria-hidden="true">↓</span></a>
            : <a href="#natal-kits" className="principal natal-cta"><span>{L("Ver o cardápio da ceia", "See the feast menu")}</span><span aria-hidden="true">↓</span></a>}
          </>
          )}
        </div>
      </header>

      {esgotada && (
        <section id="natal-recado" className="miolo natal-recado" aria-label={L("Recado do Chef Kaio", "A note from Chef Kaio")}>
          <div className="natal-carta">
            <span className="natal-carta-icone" aria-hidden="true">🎄</span>
            <span className="natal-carta-sobre">{L("Recado do Chef", "A note from the Chef")}</span>
            <h2>{L("Muito obrigado!", "Thank you so much!")}</h2>
            <p>{L("Obrigado a todos que fizeram o seu pedido! As encomendas da nossa Ceia de Natal estão encerradas: esgotamos e batemos o nosso recorde de vendas. Isso só aconteceu por causa de vocês.", "Thank you to everyone who placed an order! Our Christmas Feast orders are now closed: we sold out and broke our sales record. That only happened because of you.")}</p>
            <p>{L("Deus abençoe todos que fizeram os seus pedidos, e as suas famílias. Feliz Natal!", "God bless everyone who ordered, and your families. Merry Christmas!")}</p>
            <span className="natal-carta-assinatura">Chef Kaio</span>
            <span className="natal-carta-cargo">Panela do Chef</span>
            <div className="natal-carta-info">
              <strong>🚚 {L("Já fez a sua encomenda?", "Already placed an order?")}</strong>
              <span>{L("Fique tranquilo: ela está garantida e será entregue no dia e no horário que você escolheu.", "Don't worry: it's confirmed and will be delivered on the day and time you chose.")}</span>
              <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer">{L("Dúvidas? Fale com a gente no WhatsApp", "Questions? Message us on WhatsApp")} →</a>
            </div>
            <a href="/" className="principal natal-carta-cta"><span>{L("Ver o cardápio do dia", "See today's menu")}</span><span aria-hidden="true">→</span></a>
          </div>
        </section>
      )}

      {aberta && (
        <nav className="natal-atalhos" aria-label={L("Ir para", "Go to")}>
          <a href="#natal-kits">🎁 {L("Kits completos", "Full kits")}</a>
          <a className="avulso" href="#natal-carnes">🥩 {L("Carnes avulsas", "Roasts only")}</a>
          <a className="avulso" href="#natal-porcoes">🥗 {L("Porções avulsas", "Sides only")}</a>
          <a href="#natal-doces">🍰 {L("Doces", "Desserts")}</a>
        </nav>
      )}

      {!aberta && !esgotada && (
        <p className="miolo natal-aviso">{L(`As encomendas da Ceia de Natal 2026 fecharam em ${dataFim}. O cardápio fica aqui só para consulta.`, `Christmas Feast 2026 orders closed on ${dataFim}. The menu stays here for reference only.`)}</p>
      )}

      <main className="miolo natal-cardapio">
        {esgotada && <p className="natal-esgotado-titulo">{L("Cardápio da Ceia 2026 · tudo esgotado", "Christmas Feast 2026 menu · all sold out")}</p>}
        {aberta && (
          <div className="natal-avulsas-card">
            <strong>{L("Não quer kit? Monte do seu jeito!", "Don't want a kit? Build your own!")}</strong>
            <span>{L("Você pode comprar as carnes e as porções avulsas, sem precisar de kit.", "You can buy roasts and sides on their own, no kit needed.")}</span>
            <div>
              <a href="#natal-carnes">🥩 {L("Ver carnes avulsas", "See roasts")}</a>
              <a href="#natal-porcoes">🥗 {L("Ver porções avulsas", "See sides")}</a>
            </div>
          </div>
        )}
        {aberta && kitsLista.length > 0 && (
          <section id="natal-quiz" className="natal-quiz">
            <span className="natal-quiz-pergunta">{L("Pra quantas pessoas é a sua ceia?", "How many people are you feeding?")}</span>
            <span className="natal-quiz-sub">{L("Toque e a gente mostra o kit ideal pra você.", "Tap and we'll show you the perfect kit.")}</span>
            <div className="natal-quiz-opcoes">
              {OPCOES_PESSOAS.map((o) => {
                const k = kitPara(o.n);
                if (!k) return null;
                return (
                  <button key={o.rotulo} type="button" aria-pressed={indicado === k.id} onClick={() => indicar(k.id)}>
                    <b>{o.rotulo}</b><small>{L("pessoas", "people")}</small>
                  </button>
                );
              })}
              {kitPremium && (
                <button type="button" className="premium" aria-pressed={indicado === kitPremium.id} onClick={() => indicar(kitPremium.id)}>
                  <b>{L("Quero o melhor", "The very best")}</b><small>Premium</small>
                </button>
              )}
            </div>
            {kitIndicado && (
              <p className="natal-quiz-resposta">
                <span>{L("O ideal pra você é o", "Your perfect match is")} <strong>{kitIndicado.nome.split(" · ")[0]}</strong>: {formatar(precoUnitario(cardapio, kitIndicado, {}))}
                {economia(kitIndicado) > 0 && <> · {L("você economiza", "you save")} <strong>{formatar(economia(kitIndicado))}</strong></>}</span>
                <button type="button" onClick={() => setAberto(kitIndicado)}>{L("Quero esse!", "I want this one!")}</button>
              </p>
            )}
          </section>
        )}
        {SECOES.map((s, n) => {
          const brutos = cardapio.itens.filter((i) => i.id.startsWith(s.prefixo) && !i.oculto);
          // Doces: os disponíveis primeiro (em destaque), os esgotados depois.
          if (s.doces) brutos.sort((a, b) => Number(b.disponivel) - Number(a.disponivel));
          const docesSobrando = s.doces ? brutos.filter((i) => i.disponivel).length : 0;
          // Kits em pódio: o de melhor custo-benefício no meio, o anterior à esquerda, o seguinte à direita; o resto embaixo.
          const itens = s.prefixo === "natal-kit-" && melhorKit ? ordemPodio(brutos, melhorKit.id) : brutos;
          const podio = s.prefixo === "natal-kit-" && melhorKit && itens.length >= 3;
          if (!itens.length) return null;
          const kits = s.prefixo === "natal-kit-";
          return (
            <section key={s.prefixo} id={n === 0 ? "natal-kits" : s.doces ? "natal-doces" : s.porKg ? "natal-carnes" : s.prefixo === "natal-porcao-" ? "natal-porcoes" : undefined} className={"natal-secao" + (s.doces ? " natal-doces" : "")}>
              {esgotada ? null : s.doces && itens.every((i) => !i.disponivel) ? (
                <div className="natal-doces-encerrado" role="status">
                  <strong>🚫 {L("Pedidos de sobremesas encerrados", "Dessert orders are closed")}</strong>
                  <span>{L("As encomendas de doces de Natal já foram encerradas. Obrigado a todos que pediram! 💛", "Christmas dessert orders are now closed. Thank you to everyone who ordered! 💛")}</span>
                </div>
              ) : s.doces && <span className="natal-doces-selo">🍰 {L("Não esqueça a sobremesa", "Don't forget dessert")}</span>}
              {s.doces && docesSobrando > 0 && docesSobrando < brutos.length && (
                <p className="natal-doces-aviso" role="status">
                  {docesSobrando === 1
                    ? L("⚠️ Os outros doces já esgotaram. Só resta a mousse de maracujá: garanta a sua!", "⚠️ All other desserts are sold out. Only the passion fruit mousse is left: get yours!")
                    : L("⚠️ Alguns doces já esgotaram. Garanta o seu enquanto ainda tem!", "⚠️ Some desserts are sold out. Get yours while they last!")}
                </p>
              )}
              <h2>{en ? s.tituloEn : s.titulo}</h2>
              <p className="dica">{en ? s.subEn : s.sub}</p>
              {(s.porKg || kits) && !esgotada && <p className="natal-peso">⚖️ {AVISO_PESO(en)}</p>}
              <div className={kits ? "natal-kits" + (podio ? " podio" : "") : "natal-grade"}>
                {itens.map((i, pos) => {
                  const [nome, pessoas] = t(i.nome).split(" · ");
                  const premium = /premium/i.test(i.nome);
                  return (
                    <button key={i.id} id={kits ? "kit-" + i.id : undefined} type="button" className={"natal-cartao" + (kits ? " kit" : "") + (kits && melhorKit?.id === i.id ? " melhor" : "") + (kits && indicado === i.id ? " indicado" : "") + (podio && pos === 1 ? " centro" : "") + (podio && pos > 2 ? " baixo" : "") + (premium ? " premium" : "") + (s.doces ? " doce" : "") + (i.destaque && i.disponivel ? " mais-pedido" : "") + (s.doces && i.disponivel && docesSobrando === 1 ? " unico" : "") + (!i.disponivel ? " esgotado" : "")} onClick={() => {
                      if (!aberta) return;
                      if (s.porKg && semPreco(cardapio, i)) { window.open(`https://wa.me/${whatsapp}?text=${encodeURIComponent(en ? `Hi! I'd like to know the price of the ${t(i.nome)} for the Christmas Feast.` : `Oi! Quero saber o preço do ${i.nome} para a Ceia de Natal.`)}`, "_blank"); return; }
                      setAberto(i);
                    }} disabled={!aberta || !i.disponivel}>
                      {kits && i.imagem && (
                        <span className="natal-kit-foto">
                          <img src={i.imagem} alt="" loading="lazy" />
                          <small>{L("Foto ilustrativa", "Illustrative photo")}</small>
                        </span>
                      )}
                      {s.doces && (i.imagem
                        ? <img className="natal-doce-foto" src={i.imagem} alt={t(i.nome)} loading="lazy" />
                        : <span className="natal-doce-emoji" aria-hidden="true">{EMOJI_DOCE[i.id] ?? "🍰"}</span>)}
                      {!i.disponivel ? <span className="natal-esgotado-selo">{L("Esgotado", "Sold out")}</span>
                        : s.doces && docesSobrando === 1 ? <span className="natal-mais-pedido">✨ {L("Último disponível", "Last one available")}</span>
                        : i.destaque && <span className="natal-mais-pedido">⭐ {L("Mais pedido", "Best seller")}</span>}
                      {kits && indicado === i.id ? <span className="natal-melhor indicado">{L("Ideal pra você", "Perfect for you")}</span>
                        : kits && melhorKit?.id === i.id && <span className="natal-melhor">{L("Melhor custo-benefício", "Best value")}</span>}
                      {kits && !esgotada && economia(i) > 0 && <span className="natal-economia">{L("Economize", "Save")} {formatar(economia(i))}</span>}
                      <span className="natal-cartao-topo">
                        <strong>{kits ? nome : t(i.nome)}</strong>
                        {kits && pessoas && <span className={"natal-pessoas" + (premium ? " premium" : "")}>{pessoas}</span>}
                      </span>
                      {kits ? (
                        <>
                        <ul className="natal-lista">{i.descricao.split(" · ").map((x) => <li key={x} className={/incluso/i.test(x) ? "brinde" : undefined}>{t(x)}</li>)}</ul>
                        </>
                      ) : (
                        <span className="natal-desc">{t(i.descricao)}</span>
                      )}
                      {kits && melhorKit?.id === i.id && anteriorDoMelhor && (
                        <span className="natal-pessoa top">
                          <em>{en ? `Only ${formatar(precoUnitario(cardapio, i, {}) - precoUnitario(cardapio, anteriorDoMelhor, {}))} more than ${anteriorDoMelhor.nome.split(" · ")[0]} and feeds far more people` : `Só ${formatar(precoUnitario(cardapio, i, {}) - precoUnitario(cardapio, anteriorDoMelhor, {}))} a mais que o ${anteriorDoMelhor.nome.split(" · ")[0]} e serve muito mais gente`}</em>
                        </span>
                      )}
                      <span className="natal-cartao-base">
                        <span className={"natal-preco" + (semPreco(cardapio, i) ? " a-definir" : "")}>
                          {kits && i.precoAntigo ? <small className="natal-por">{L("por apenas", "now only")}</small> : null}
                          {semPreco(cardapio, i) ? (s.porKg ? L("Sob consulta", "On request") : L("Preço a definir", "Price TBC")) : formatar(precoUnitario(cardapio, i, {}))}
                          {s.porKg && !semPreco(cardapio, i) && <small>{i.pecaKg ? L(`/peça ~${String(i.pecaKg).replace(".", ",")}kg`, `/piece ~${i.pecaKg}kg`) : "/kg"}</small>}
                          {i.precoAntigo ? <s className="natal-antigo">{formatar(Math.round(i.precoAntigo * 100))}</s> : null}
                        </span>
                        {i.disponivel ? <span className="natal-mais" aria-hidden="true">+</span> : <span className="natal-mais esgotado" aria-hidden="true">✕</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
        <p className="dica natal-rodape">{L("Tudo é preparado na mesma cozinha, então pode haver traços de alergênicos. Dúvidas?", "Everything is made in the same kitchen, so traces of allergens may be present. Questions?")} <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer">{L("Fale com a gente no WhatsApp", "Message us on WhatsApp")}</a>.</p>
      </main>

      {aberta && !aberto && !fechando && (
        <div className="natal-barra">
          {qtdItens > 0 ? (
            <button type="button" className="principal natal-chamar" onClick={() => setFechando(true)}>
              <span className="natal-chamar-textos">
                <span>{L("Finalizar minha ceia", "Checkout")} · {carrinho.length} {carrinho.length === 1 ? "item" : L("itens", "items")}</span>
                {restante && <small>{L("fecha em", "closes in")} {restante.d}d {restante.h}h {restante.m}min</small>}
              </span>
              <span>{faltaPreco ? L("Ver", "View") : formatar(total)}</span>
            </button>
          ) : (
            <button type="button" className="principal natal-chamar" onClick={() => {
              if (kitIndicado) setAberto(kitIndicado);
              else document.getElementById("natal-quiz")?.scrollIntoView({ behavior: "smooth", block: "center" });
            }}>
              <span className="natal-chamar-textos">
                <span>{kitIndicado ? L(`Quero o ${kitIndicado.nome.split(" · ")[0]}!`, `I want ${kitIndicado.nome.split(" · ")[0]}!`) : L("Garanta a sua ceia de Natal", "Book your Christmas Feast")}</span>
                {restante && <small>{L("encomendas fecham em", "orders close in")} {restante.d}d {restante.h}h {restante.m}min</small>}
              </span>
              <span>{kitIndicado ? formatar(precoUnitario(cardapio, kitIndicado, {})) : L("Começar →", "Start →")}</span>
            </button>
          )}
        </div>
      )}

      {aberto && <FolhaItem t={t} en={en} cardapio={cardapio} onFechar={() => { setAberto(null); if (voltar) { setVoltar(false); setFechando(true); } }} item={aberto.id.startsWith("natal-kit-") ? { ...aberto, descricao: en ? `${aberto.precoAntigo ? `🔥 Was ${formatar(Math.round(aberto.precoAntigo * 100))}, now only ${formatar(precoUnitario(cardapio, aberto, {}))}!\n` : ""}The kit comes complete, meat included. Want more? Tap + on the meat for each extra kg.\n\n${t(aberto.descricao)}` : `${aberto.precoAntigo ? `🔥 De ${formatar(Math.round(aberto.precoAntigo * 100))} por apenas ${formatar(precoUnitario(cardapio, aberto, {}))}!\n` : ""}O kit já vem completo, com carne. Quer mais? Toque no + da carne para cada kg extra.\n\n${aberto.descricao}` } : aberto} onAdicionar={adicionar} />}
      {fechando && (
        <Finalizar
          cardapio={cardapio} carrinho={carrinho} setCarrinho={setCarrinho} total={total} faltaPreco={faltaPreco}
          datas={datas} raioMilhas={raioMilhas} whatsapp={whatsapp} cartao={cartao} aberta={aberta} en={en} t={t}
          onFechar={() => setFechando(false)}
          doces={cardapio.itens.filter((i) => ["natal-doce-chocotone", "natal-doce-pudim", "natal-doce-morango", "natal-doce-cesta"].includes(i.id))}
          escolherDoce={(i) => { setFechando(false); setVoltar(true); setAberto(i); }}
        />
      )}
    </div>
  );
}

function Finalizar({
  cardapio, carrinho, setCarrinho, total, faltaPreco, datas, raioMilhas, whatsapp, cartao, aberta, onFechar, doces, escolherDoce, en, t,
}: {
  doces: Item[]; escolherDoce: (i: Item) => void; en: boolean; t: (s: string) => string;
  cardapio: Cardapio; carrinho: Linha[]; setCarrinho: (f: (c: Linha[]) => Linha[]) => void; total: number; faltaPreco: boolean;
  datas: Data[]; raioMilhas: number; whatsapp: string; cartao: boolean; aberta: boolean; onFechar: () => void;
}) {
  const L = (pt: string, ing: string) => (en ? ing : pt);
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [endereco, setEndereco] = useState("");
  const [postcode, setPostcode] = useState("");
  // A ceia precisa de pelo menos 24 h de preparo.
  const livres = datas.filter((d) => Date.parse(d.valor) >= Date.now() + 24 * 3600_000);
  const dias = [...new Set(livres.map((d) => d.dia ?? d.valor.slice(0, 10)))];
  const [dia, setDia] = useState("");
  const [data, setData] = useState("");
  const nomeDia = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString(en ? "en-GB" : "pt-BR", { weekday: "short", timeZone: "UTC" }).replace(".", "");
  const [obs, setObs] = useState("");
  const [cotacao, setCotacao] = useState<Cotacao>(null);
  // Quanto o cliente economiza: promoção dos kits (de/por) + carne extra no preço de kit.
  const economiaTotal = carrinho.reduce((soma, l) => {
    const it = cardapio.itens.find((i) => i.id === l.itemId);
    return soma + (it?.precoAntigo ? (Math.round(it.precoAntigo * 100) - Math.round(it.preco * 100)) * l.qtd : 0);
  }, 0) + kgNoKit(carrinho) * DESCONTO_KG * 100;
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    try {
      const c = JSON.parse(localStorage.getItem(CHAVE_CLIENTE) || "{}");
      if (c.nome) setNome(c.nome);
      if (c.telefone) setTelefone(c.telefone);
      if (c.endereco) setEndereco(c.endereco);
      if (c.postcode) setPostcode(c.postcode);
    } catch { /* sem dados salvos */ }
  }, []);

  // Confere a distância assim que o postcode estiver completo.
  const pc = postcode.replace(/\s+/g, "").toUpperCase();
  useEffect(() => {
    if (!/^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(pc)) { setCotacao(null); return; }
    let vivo = true;
    fetch(`/api/entrega/cotacao?postcode=${pc}&natal=1`)
      .then((r) => r.json())
      .then((d) => {
        if (!vivo) return;
        if (d.ok === false && !d.milhas) return setCotacao({ ok: false, motivo: d.motivo });
        const milhas = Number(d.milhas);
        setCotacao(milhas <= raioMilhas ? { ok: true, milhas } : { ok: false, motivo: "fora" });
      })
      .catch(() => vivo && setCotacao(null));
    return () => { vivo = false; };
  }, [pc, raioMilhas]);

  const linhas = useMemo(() => carrinho.map((l) => {
    const it = cardapio.itens.find((i) => i.id === l.itemId);
    const unit = it ? precoUnitario(cardapio, it, l.selecoes) : 0;
    const det = it ? (it.escolhas ?? []).map((e) => (l.selecoes[e.grupo]?.length ? resumirEscolhas(l.selecoes[e.grupo]) : "")).filter(Boolean).join(" · ") : "";
    return { l, it, unit, det };
  }), [carrinho, cardapio]);

  const fora = cotacao && !cotacao.ok && cotacao.motivo === "fora";
  const pode = aberta && cartao && !faltaPreco && !!cotacao?.ok && nome.trim() && telefone.trim() && endereco.trim() && data && !enviando && carrinho.length > 0;
  /** O que falta para pagar (o botão fica ativo e explica, em vez de ficar cinza sem dizer nada). */
  const falta = !aberta ? L("As encomendas da ceia estão encerradas.", "Feast orders are closed.")
    : !cartao ? L("Pagamento por cartão indisponível no momento. Fale com a gente no WhatsApp.", "Card payment is unavailable right now. Please message us on WhatsApp.")
    : carrinho.length === 0 ? L("Seu carrinho está vazio.", "Your basket is empty.")
    : faltaPreco ? L("Ainda estamos fechando os preços da ceia.", "We're still finalising prices.")
    : !nome.trim() ? L("Falta o seu nome.", "Please enter your name.")
    : !telefone.trim() ? L("Falta o seu telefone.", "Please enter your phone number.")
    : !endereco.trim() ? L("Falta o endereço de entrega.", "Please enter your delivery address.")
    : !cotacao?.ok ? L("Confira o postcode: precisamos dele para confirmar a entrega.", "Please check your postcode so we can confirm delivery.")
    : !data ? L("Escolha o dia e o horário da entrega lá em cima, no calendário. 📅", "Pick the delivery day and time in the calendar above. 📅")
    : "";
  useEffect(() => { setErro(""); }, [falta]);

  async function pagar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;
    if (!pode) {
      setErro(falta);
      if (!data && falta.includes("📅")) document.querySelector(".natal-cal")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setEnviando(true);
    setErro("");
    try {
      const r = await fetch("/api/pedidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          natal: true, nome, telefone, endereco, postcode, agendadoPara: data, observacao: obs,
          pagamento: "cartao", retirada: false,
          itens: carrinho.map(({ itemId, qtd, selecoes, obs: o }) => ({ itemId, qtd, selecoes, obs: o })),
        }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro || L("Não foi possível fechar a encomenda.", "We couldn't place your order."));
      try { localStorage.removeItem(CHAVE); } catch { /* ok */ }
      guardarMeuPedido(d);
      window.location.href = en ? d.redirecionar + (d.redirecionar.includes("?") ? "&" : "?") + "lang=en" : d.redirecionar;
    } catch (err) {
      setErro(err instanceof Error ? err.message : L("Não foi possível fechar a encomenda.", "We couldn't place your order."));
      setEnviando(false);
    }
  }

  return (
    <Fundo onFechar={onFechar} titulo={L("Finalizar a ceia", "Checkout")}>
      <form className="natal-finalizar" onSubmit={pagar}>
        <div className="natal-fin-topo">
          <h2>🎄 {L("Sua Ceia de Natal", "Your Christmas Feast")}</h2>
          <button type="button" className="fechar" onClick={onFechar} aria-label={L("Fechar", "Close")}>×</button>
        </div>

        <ul className="linhas">
          {linhas.map(({ l, it, unit, det }) => (
            <li key={l.chave} className="linha">
              <div>
                <span className="nome">{l.itemId.startsWith("natal-recheado-") && !it?.pecaKg ? `${l.qtd}kg` : `${l.qtd}×`} {it ? t(it.nome) : l.itemId}</span>
                {det && <span className="dica"> · {t(det)}</span>}
              </div>
              <div className="natal-linha-dir">
                <span>{unit > 0 && it ? formatar(totalDaLinha(cardapio, it, l.selecoes, l.qtd)) : L("a definir", "TBC")}</span>
                <button type="button" className="natal-tirar" aria-label={`${L("Tirar", "Remove")} ${it ? t(it.nome) : "item"}`} onClick={() => setCarrinho((c) => c.filter((x) => x.chave !== l.chave))}>×</button>
              </div>
            </li>
          ))}
        </ul>

        {!temDoce(carrinho) && doces.length > 0 && (
          <section className="natal-sem-doce" aria-label={L("Sobremesa", "Dessert")}>
            <strong>🍰 {L("Sua ceia está sem sobremesa!", "Your feast has no dessert!")}</strong>
            <span>{L("Feche a noite com a mousse de maracujá do Chef:", "Finish the night with the Chef's passion fruit mousse:")}</span>
            <div className="natal-sem-doce-lista">
              {doces.map((d) => (
                <button key={d.id} type="button" onClick={() => escolherDoce(d)}>
                  {d.imagem ? <img src={d.imagem} alt="" loading="lazy" /> : <span aria-hidden="true">{EMOJI_DOCE[d.id] ?? "🍰"}</span>}
                  <b>{t(d.nome.split(" · ")[0])}</b>
                  <em>{d.id === "natal-doce-morango" ? L("a partir de ", "from ") : ""}{formatar(Math.round(d.preco * 100))}</em>
                  {d.destaque && <small>{L("Mais pedido", "Best seller")}</small>}
                </button>
              ))}
            </div>
          </section>
        )}

        <fieldset className="natal-cal">
          <legend>{L("Quando quer receber a sua encomenda?", "When would you like your order delivered?")}</legend>
          <div className="natal-cal-dias" role="radiogroup" aria-label={L("Dia", "Day")}>
            {dias.map((d) => (
              <button key={d} type="button" role="radio" aria-checked={dia === d} className={dia === d ? "on" : ""} onClick={() => { setDia(d); setData(""); }}>
                <small>{nomeDia(d)}</small>
                <b>{Number(d.slice(8, 10))}</b>
                <small>{L("dez", "Dec")}</small>
                {d.endsWith("-24") && <i>🎄</i>}
              </button>
            ))}
          </div>
          {dia && (
            <div className="natal-cal-horas" role="radiogroup" aria-label={L("Horário", "Time")}>
              {livres.filter((x) => (x.dia ?? x.valor.slice(0, 10)) === dia).map((x) => {
                const h = x.hora ?? new Date(x.valor).getUTCHours();
                return (
                  <button key={x.valor} type="button" role="radio" aria-checked={data === x.valor} className={data === x.valor ? "on" : ""} onClick={() => setData(x.valor)}>
                    {en ? `${h > 12 ? h - 12 : h}–${h + 1 > 12 ? h - 11 : h + 1}pm` : `${h}h – ${h + 1}h`}
                  </button>
                );
              })}
            </div>
          )}
          {!dia && <p className="dica">{L("Escolha o dia e depois o horário (entregas de 19 a 23/12 das 15h às 23h; dia 24 das 15h às 20h).", "Pick a day, then a time slot (deliveries 19–23 December 3pm to 11pm; 24 December 3pm to 8pm).")}</p>}
        </fieldset>
        <label className="campo">{L("Nome", "Name")}<input required maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" /></label>
        <label className="campo">{L("Telefone (WhatsApp)", "Mobile number")}<input required type="tel" maxLength={30} value={telefone} onChange={(e) => setTelefone(e.target.value)} autoComplete="tel" /></label>
        <label className="campo">{L("Endereço (número e rua)", "Address (house number and street)")}<input required maxLength={160} value={endereco} onChange={(e) => setEndereco(e.target.value)} autoComplete="street-address" /></label>
        <label className="campo">Postcode<input required maxLength={10} value={postcode} onChange={(e) => setPostcode(e.target.value.toUpperCase())} autoComplete="postal-code" placeholder={L("Ex.: KT17 1JW", "E.g. KT17 1JW")} /></label>
        {cotacao?.ok && <p className="natal-ok">✅ {L("Entregamos aí", "We deliver to you")} · <strong>{L("entrega grátis", "free delivery")}</strong></p>}
        {fora && (
          <p className="erro">
            {L("Infelizmente o seu endereço passa das milhas de entrega grátis fornecidas pela empresa.", "Sorry, your address is outside our free delivery area.")}{" "}
            <a href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(en ? `Hi! I'd like to order the Christmas Feast, but my postcode is ${postcode}.` : `Oi! Quero encomendar a Ceia de Natal, mas meu postcode é ${postcode}.`)}`} target="_blank" rel="noreferrer">{L("Fale com a loja no WhatsApp", "Message us on WhatsApp")}</a>.
          </p>
        )}
        {cotacao && !cotacao.ok && !fora && <p className="erro">{cotacao.motivo}</p>}
        <label className="campo">{L("Observação", "Notes")} <span className="dica">{L("(opcional)", "(optional)")}</span><textarea maxLength={300} value={obs} onChange={(e) => setObs(e.target.value)} placeholder={L("Ex.: tocar a campainha do fundo", "E.g. please use the back door")} /></label>

        {carrinho.some((l) => l.itemId.startsWith("natal-recheado-") || l.itemId.startsWith("natal-kit-")) && <p className="natal-peso">⚖️ {AVISO_PESO(en)}</p>}
        {economiaTotal > 0 && <p className="natal-ok">🎉 {L("Você está economizando", "You're saving")} <strong>{formatar(economiaTotal)}</strong> {L("nesta ceia!", "on this feast!")}</p>}
        <div className="totais">
          <div><span>{L("Entrega", "Delivery")}</span><span>{L("Grátis", "Free")}</span></div>
          <div className="total"><span>Total</span><span>{faltaPreco ? L("a definir", "TBC") : formatar(total)}</span></div>
        </div>
        {faltaPreco && <p className="erro">{L("Ainda estamos fechando os preços da ceia. Volte em breve ou fale com a gente no WhatsApp.", "We're still finalising feast prices. Check back soon or message us on WhatsApp.")}</p>}
        {erro && <p className="erro" role="alert">{erro}</p>}
        {!erro && falta && carrinho.length > 0 && aberta && <p className="natal-falta">👉 {falta}</p>}
        <button className={"principal" + (pode ? "" : " incompleto")} type="submit" disabled={enviando || !aberta}>
          <span>{enviando ? L("Fechando a encomenda...", "Placing your order...") : L("Pagar com cartão", "Pay by card")}</span><span>{faltaPreco ? "" : formatar(total)}</span>
        </button>
        <p className="dica">{L("Pagamento no cartão (Apple Pay / Google Pay) na próxima tela. A encomenda só é confirmada depois do pagamento.", "Pay by card (Apple Pay / Google Pay) on the next screen. Your order is confirmed once payment goes through.")}</p>
      </form>
    </Fundo>
  );
}
