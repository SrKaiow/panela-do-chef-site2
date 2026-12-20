"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Podio = { nome: string; cidade: string | null; pedidos: number };
type Av = { nome: string; local: string | null; nota: number; texto: string; avatar: string | null };
type Presente = { codigo: string; pct: number; ate: string; liberado: boolean; final: string };
type Pessoal = {
  nome: string; pedidos: number; desde: string; rank: number; total: number; topPct: number; podio: number | null;
  favorito: { nome: string; vezes: number; imagem: string | null } | null; presente: Presente | null;
};
type Props = { podio: Podio[]; totalPedidos: number; totalClientes: number; media: number; nAval: number; avaliacoes: Av[] };

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const virgula = (n: number, d = 2) => n.toFixed(d).replace(".", ",");
const arred = (n: number, passo: number) => Math.max(passo, Math.floor(n / passo) * passo);

/* ---------- pecinhas ---------- */
function useConta(alvo: number, ms = 1600, atraso = 0) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0; const t0 = performance.now() + atraso;
    const passo = (t: number) => {
      const x = Math.min(1, Math.max(0, (t - t0) / ms));
      setV(Math.round(alvo * (1 - Math.pow(1 - x, 3))));
      if (x < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [alvo, ms, atraso]);
  return v;
}

function Neve() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const g = c.getContext("2d"); if (!g) return;
    let raf = 0, w = 0, h = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const tam = () => { w = c.clientWidth; h = c.clientHeight; c.width = w * dpr; c.height = h * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); };
    tam(); window.addEventListener("resize", tam);
    const flocos = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random(), f: Math.random() * 6.28 }));
    const anda = () => {
      g.clearRect(0, 0, w, h);
      for (const p of flocos) {
        p.y += (0.0006 + p.z * 0.0016); p.f += 0.01 + p.z * 0.01;
        if (p.y > 1.05) { p.y = -0.05; p.x = Math.random(); }
        const x = (p.x + Math.sin(p.f) * 0.012) * w, y = p.y * h, r = 0.7 + p.z * 2.1;
        g.globalAlpha = 0.25 + p.z * 0.55;
        g.fillStyle = "#fff4dc";
        g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
      }
      raf = requestAnimationFrame(anda);
    };
    anda();
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", tam); };
  }, []);
  return <canvas ref={ref} className="rt-neve" aria-hidden style={{ width: "100%", height: "100%" }} />;
}

function Confete({ n = 70 }: { n?: number }) {
  const pecas = useMemo(() => Array.from({ length: n }, (_, i) => ({
    l: Math.random() * 100, x: (Math.random() - 0.5) * 160, r: (Math.random() - 0.5) * 1080,
    d: Math.random() * 0.8, t: 2.4 + Math.random() * 1.8,
    c: ["#f6e2a4", "#e3b44f", "#fff7e6", "#c9962e", "#ffffff", "#e9c46a"][i % 6], w: 6 + Math.random() * 6,
  })), [n]);
  return (
    <div className="rt-confete" aria-hidden>
      {pecas.map((p, i) => (
        <i key={i} style={{ left: `${p.l}%`, width: p.w, background: p.c, ["--x" as string]: `${p.x}px`, ["--r" as string]: `${p.r}deg`, ["--d" as string]: `${p.d}s`, ["--t" as string]: `${p.t}s` }} />
      ))}
    </div>
  );
}

const Estrelas = ({ n }: { n: number }) => <span className="est">{"★".repeat(Math.round(n))}{"☆".repeat(5 - Math.round(n))}</span>;

/* ---------- vídeo (palco) ---------- */
function Palco({ onAbrir }: { onAbrir: () => void }) {
  const v = useRef<HTMLVideoElement>(null);
  const [estado, setEstado] = useState<"parado" | "tocando" | "fim">("parado");
  const [pular, setPular] = useState(false);
  useEffect(() => {
    if (estado !== "tocando") return;
    const t = setTimeout(() => setPular(true), 3000);
    return () => clearTimeout(t);
  }, [estado]);
  const tocar = () => { const x = v.current; if (!x) return; x.muted = false; x.currentTime = estado === "fim" ? 0 : x.currentTime; x.play().catch(() => { x.muted = true; x.play().catch(() => {}); }); setEstado("tocando"); };
  return (
    <div className="rt-palco">
      <video ref={v} src="/videos/retrospectiva-2026-pt.mp4" poster="/videos/retrospectiva-2026-capa.jpg" playsInline preload="metadata"
        onEnded={() => setEstado("fim")} onClick={() => { const x = v.current; if (!x || estado !== "tocando") return; if (x.paused) x.play(); else x.pause(); }} />
      {estado === "parado" && (
        <button type="button" className="rt-play" onClick={tocar} aria-label="Assistir o vídeo com som">
          <b>▶</b>
          <small>Assistir com som 🔊</small>
        </button>
      )}
      {estado === "tocando" && pular && <button type="button" className="rt-pular" onClick={() => { v.current?.pause(); setEstado("fim"); }}>Pular vídeo ›</button>}
      {estado === "fim" && (
        <div className="rt-fim-video">
          <span className="rt-kicker">Panela do Chef · 2026</span>
          <button type="button" className="rt-cta" onClick={onAbrir}>✨ Veja sua Retrospectiva 2026</button>
          <button type="button" className="rt-link" onClick={tocar}>Assistir de novo</button>
        </div>
      )}
    </div>
  );
}

/* ---------- telas ---------- */
function Numeros({ p }: { p: Props }) {
  const ped = useConta(arred(p.totalPedidos, 50), 1800, 400);
  const cli = useConta(arred(p.totalClientes, 10), 1800, 1300);
  const nota = useConta(Math.round(p.media * 100), 1600, 2200);
  return (
    <div className="rt-tela">
      <div className="rt-luz" />
      <span className="rt-kicker rt-sobe">Panela do Chef · 2026</span>
      <h2 className="rt-tit rt-sobe" style={{ animationDelay: "0.15s" }}>Um ano inteiro<br />de panela cheia</h2>
      <div className="rt-num">
        <div className="rt-sobe" style={{ animationDelay: "0.4s" }}><strong className="ouro">{ped}+</strong><span>pedidos saíram da nossa cozinha</span></div>
        <div className="rt-sobe" style={{ animationDelay: "1.3s" }}><strong className="ouro">{cli}+</strong><span>clientes que viraram família</span></div>
        {p.nAval > 0 && <div className="rt-sobe" style={{ animationDelay: "2.2s" }}><strong className="ouro">{virgula(nota / 100)}★</strong><span>de nota média em {p.nAval} avaliações reais</span></div>}
      </div>
    </div>
  );
}

function Carinho({ p }: { p: Props }) {
  const cols = useMemo(() => {
    const c: Av[][] = [[], [], []];
    p.avaliacoes.forEach((a, i) => c[i % 3].push(a));
    return c;
  }, [p.avaliacoes]);
  return (
    <div className="rt-tela">
      <div className="rt-mural" aria-hidden>
        <div className="rt-mural-in">
          {cols.map((col, k) => (
            <div key={k} className={`rt-col${k === 1 ? " inv" : ""}`} style={{ ["--d" as string]: `${34 + k * 9}s` }}>
              {[...col, ...col].map((a, i) => (
                <div key={i} className="rt-card">
                  <Estrelas n={a.nota} />
                  <p>“{a.texto}”</p>
                  <small>{a.avatar ? <img src={a.avatar} alt="" loading="lazy" /> : null}{a.nome}{a.local ? ` · ${a.local}` : ""}</small>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="rt-selo">
        <span className="rt-kicker">O carinho de vocês 💛</span>
        <strong className="ouro">{virgula(p.media)}</strong>
        <div className="est">★★★★★</div>
        <span>{p.nAval} avaliações reais de clientes</span>
      </div>
    </div>
  );
}

function PodioTela({ p }: { p: Props }) {
  const [a, b, c, d, e] = p.podio;
  const Pos = ({ x, k, db, dq }: { x?: Podio; k: 1 | 2 | 3; db: string; dq: string }) => x ? (
    <div className={`rt-pos p${k}`}>
      <div className="quem" style={{ ["--dq" as string]: dq }}>
        <div className="rt-med" style={{ position: "relative" }}>{x.nome.charAt(0)}{k === 1 && <span className="rt-coroa">👑</span>}</div>
        <div className="nm">{x.nome}</div>
        {x.cidade && <div className="cd">{x.cidade}</div>}
        <div className="pd">{x.pedidos} <small>PEDIDOS</small></div>
      </div>
      <div className="rt-bloco" style={{ ["--db" as string]: db }}>{k}</div>
    </div>
  ) : null;
  return (
    <div className="rt-tela" style={{ justifyContent: "flex-start" }}>
      <span className="rt-kicker rt-sobe">Pódio 2026</span>
      <h2 className="rt-tit rt-sobe" style={{ animationDelay: "0.15s" }}>Os clientes do ano</h2>
      <div className="rt-podio">
        <div className="rt-feixe" style={{ left: "8%", ["--a1" as string]: "-14deg", ["--a2" as string]: "-4deg" }} />
        <div className="rt-feixe" style={{ left: "calc(50% - 60px)", ["--a1" as string]: "-5deg", ["--a2" as string]: "5deg" }} />
        <div className="rt-feixe" style={{ right: "8%", ["--a1" as string]: "4deg", ["--a2" as string]: "14deg" }} />
        <div className="rt-chao" />
        <Pos x={b} k={2} db="0.9s" dq="1.6s" />
        <Pos x={a} k={1} db="1.5s" dq="2.2s" />
        <Pos x={c} k={3} db="0.4s" dq="1.1s" />
      </div>
      {(d || e) && (
        <div className="rt-honra">
          {d && <div style={{ ["--dh" as string]: "2.8s" }}><b>4</b><span>{d.nome}{d.cidade ? ` · ${d.cidade}` : ""}</span><em>{d.pedidos} pedidos</em></div>}
          {e && <div style={{ ["--dh" as string]: "3.1s" }}><b>5</b><span>{e.nome}{e.cidade ? ` · ${e.cidade}` : ""}</span><em>{e.pedidos} pedidos</em></div>}
        </div>
      )}
      <Confete n={60} />
    </div>
  );
}

function Voce({ onPronto, onPular }: { onPronto: (x: Pessoal) => void; onPular: () => void }) {
  const [tel, setTel] = useState("");
  const [busca, setBusca] = useState(false);
  const [erro, setErro] = useState("");
  async function ver(e: React.FormEvent) {
    e.preventDefault(); setErro(""); setBusca(true);
    const r = await fetch("/api/retrospectiva", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ telefone: tel }) })
      .then((x) => x.json()).catch(() => null);
    setBusca(false);
    if (r?.ok) onPronto(r as Pessoal); else setErro(r?.erro ?? "Não consegui buscar agora. Tenta de novo.");
  }
  return (
    <div className="rt-tela" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <div className="rt-luz" />
      <span className="rt-kicker rt-sobe">Agora é com você</span>
      <h2 className="rt-tit rt-sobe" style={{ fontSize: "clamp(40px,11vw,56px)" }}>E a sua<br />retrospectiva? 👀</h2>
      <p className="rt-sobe" style={{ animationDelay: "0.3s", opacity: 0.9, marginTop: 12 }}>Digita o telefone que você usa nos pedidos.</p>
      <form className="rt-form rt-sobe" style={{ animationDelay: "0.5s" }} onSubmit={ver}>
        <input type="tel" inputMode="tel" autoComplete="tel" placeholder="07123 456789" value={tel} onChange={(e) => setTel(e.target.value)} maxLength={20} aria-label="Seu telefone" />
        {busca ? <div className="rt-carrega" /> : <button type="submit" className="rt-cta" disabled={tel.replace(/\D/g, "").length < 10}>Ver minha retrospectiva ✨</button>}
        {erro && <p className="rt-erro">{erro}</p>}
        <p className="rt-nota">Mostramos só o seu primeiro nome e os seus números. Nada de endereço.</p>
      </form>
      <button type="button" className="rt-link" style={{ marginTop: 18 }} onClick={onPular}>Ver depois</button>
    </div>
  );
}

function Pedidos({ x }: { x: Pessoal }) {
  const n = useConta(x.pedidos, 1700, 700);
  const selo = x.pedidos >= 20 ? "Lenda da Panela 👑" : x.pedidos >= 10 ? "Família Panela 🧡" : x.pedidos >= 4 ? "Cliente de carteirinha 🎟️" : x.pedidos >= 2 ? "Já é de casa 🏠" : "Que estreia! ✨";
  const d = new Date(x.desde);
  const desde = d.getFullYear() < 2026 ? `desde ${MESES[d.getMonth()]} de ${d.getFullYear()}` : `desde ${MESES[d.getMonth()]}`;
  return (
    <div className="rt-tela">
      <div className="rt-luz" />
      <h2 className="rt-tit rt-sobe" style={{ fontSize: "clamp(40px,11vw,58px)" }}>{x.nome},</h2>
      <p className="rt-sobe" style={{ animationDelay: "0.3s", fontSize: 17 }}>em 2026 você fez</p>
      <div className="rt-gigante ouro">{n}</div>
      <p className="rt-sobe" style={{ animationDelay: "0.5s", fontSize: 17 }}>{x.pedidos === 1 ? "pedido com a gente" : "pedidos com a gente"}</p>
      <span className="rt-selinho">{selo}</span>
      <p className="rt-sobe" style={{ animationDelay: "2s", marginTop: 14, opacity: 0.8, fontSize: 14 }}>Cliente {desde} 🗓️</p>
    </div>
  );
}

function Favorito({ x }: { x: Pessoal }) {
  const f = x.favorito!;
  return (
    <div className="rt-tela">
      <span className="rt-kicker rt-sobe">O seu queridinho do ano</span>
      <div className="rt-fav">{f.imagem ? <img src={f.imagem} alt={f.nome} /> : <span className="emo">🍽️</span>}</div>
      <h2 className="rt-tit rt-sobe" style={{ animationDelay: "0.8s" }}>{f.nome}</h2>
      <p className="rt-sobe" style={{ animationDelay: "1.1s", opacity: 0.85 }}>{f.vezes > 1 ? `Pedido ${f.vezes} vezes 😋` : "Escolha de mestre 😋"}</p>
    </div>
  );
}

function Posicao({ x }: { x: Pessoal }) {
  const pct = useConta(x.topPct, 1500, 700);
  if (x.podio) return (
    <div className="rt-tela">
      <div className="rt-luz" />
      <span className="rt-kicker rt-sobe">Segura essa</span>
      <h2 className="rt-tit rt-sobe">Você está no<br />PÓDIO 2026 🏆</h2>
      <div className="rt-gigante ouro">#{x.podio}</div>
      <p className="rt-sobe" style={{ animationDelay: "0.6s" }}>entre {x.total} clientes</p>
      <Confete n={90} />
    </div>
  );
  if (x.topPct <= 30) return (
    <div className="rt-tela">
      <div className="rt-luz" />
      <h2 className="rt-tit rt-sobe">Você está entre os</h2>
      <div className="rt-gigante ouro">{pct}%</div>
      <p className="rt-sobe" style={{ animationDelay: "0.5s", fontSize: 17 }}>clientes mais fiéis da Panela</p>
      <div className="rt-barra"><b style={{ width: `${100 - x.topPct}%` }} /></div>
    </div>
  );
  return (
    <div className="rt-tela">
      <div className="rt-luz" />
      <h2 className="rt-tit rt-sobe">Cada pedido seu<br />deixou a nossa cozinha<br />mais feliz 🧡</h2>
      <p className="rt-sobe" style={{ animationDelay: "0.6s", marginTop: 14 }}>E em 2027 tem muito mais.</p>
    </div>
  );
}

function PresenteTela({ x }: { x: Pessoal }) {
  const pr = x.presente!;
  const [copiado, setCopiado] = useState(false);
  const ate = new Date(pr.ate + "T12:00:00").toLocaleDateString("pt-BR");
  return (
    <div className="rt-tela" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <span className="rt-kicker rt-sobe">Como você esteve com a gente o ano todo…</span>
      <h2 className="rt-tit rt-sobe" style={{ animationDelay: "0.2s" }}>um presente pra você 🎁</h2>
      <div className="rt-ingresso">
        <div className="top">
          <div className="admit">ADMIT ONE · INGRESSO VIP</div>
          <div className="marca">PANELA DO CHEF</div>
          <div className="vip">Retrospectiva 2026</div>
          <div className="valor">{pr.pct}% OFF<small>no seu próximo pedido</small></div>
        </div>
        <div className="picote" />
        <div className="stub">
          <div className="admit">CÓDIGO</div>
          <div className="cod">{pr.codigo}</div>
          <div className="val">Válido até {ate} · só com o telefone final {pr.final} · 1 uso</div>
        </div>
      </div>
      <div className="rt-botoes">
        <button type="button" className="rt-bt" onClick={() => { navigator.clipboard?.writeText(pr.codigo).then(() => setCopiado(true)).catch(() => {}); }}>{copiado ? "Copiado ✓" : "Copiar código"}</button>
        {pr.liberado
          ? <a className="rt-bt cheio" href="/" onClick={() => { try { sessionStorage.setItem("pdc-cupom", pr.codigo); } catch {} }}>Usar agora →</a>
          : <button type="button" className="rt-bt" disabled>Liberado em breve</button>}
      </div>
      <Confete n={110} />
    </div>
  );
}

function Fim({ onDeNovo }: { onDeNovo: () => void }) {
  return (
    <div className="rt-tela" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <div className="rt-luz" />
      <span className="rt-kicker rt-sobe">Obrigado por fazer parte da nossa história</span>
      <h2 className="rt-tit rt-sobe" style={{ animationDelay: "0.2s" }}>Feliz Natal e um<br />2027 abençoado 🎄</h2>
      <div className="rt-assin">Chef Kaio</div>
      <span className="rt-kicker" style={{ fontSize: 10, opacity: 0.85 }}>Founder · Panela do Chef Ltd</span>
      <div className="rt-botoes" style={{ marginTop: 26 }}>
        <a className="rt-bt cheio" href="/">Fazer um pedido</a>
        <button type="button" className="rt-bt" onClick={onDeNovo}>Ver de novo</button>
        <button type="button" className="rt-bt" onClick={() => { const u = location.origin + "/retrospectiva"; if (navigator.share) navigator.share({ title: "Retrospectiva 2026 · Panela do Chef", url: u }).catch(() => {}); else navigator.clipboard?.writeText(u); }}>Compartilhar</button>
      </div>
    </div>
  );
}

/* ---------- histórias (estilo stories) ---------- */
type Hist = { k: string; ms: number };
function Historias({ p, onFechar }: { p: Props; onFechar: () => void }) {
  const [eu, setEu] = useState<Pessoal | null>(null);
  const [pulou, setPulou] = useState(false);
  const lista: Hist[] = useMemo(() => {
    const l: Hist[] = [{ k: "numeros", ms: 7500 }];
    if (p.avaliacoes.length) l.push({ k: "carinho", ms: 12000 });
    if (p.podio.length) l.push({ k: "podio", ms: 11000 });
    l.push({ k: "voce", ms: 0 });
    if (eu) {
      l.push({ k: "pedidos", ms: 7000 });
      if (eu.favorito) l.push({ k: "favorito", ms: 6500 });
      l.push({ k: "posicao", ms: 6500 });
      if (eu.presente) l.push({ k: "presente", ms: 0 });
    }
    if (eu || pulou) l.push({ k: "fim", ms: 0 });
    return l;
  }, [p, eu, pulou]);
  const [i, setI] = useState(0);
  const [prog, setProg] = useState(0);
  const pausa = useRef(false);
  const atual = lista[Math.min(i, lista.length - 1)];
  const ir = useCallback((d: number) => { setProg(0); setI((x) => Math.max(0, Math.min(lista.length - 1, x + d))); }, [lista.length]);
  useEffect(() => {
    if (!atual.ms) { setProg(0); return; }
    let raf = 0, ult = performance.now(), acc = 0;
    const passo = (t: number) => {
      if (!pausa.current) acc += t - ult;
      ult = t;
      const x = Math.min(1, acc / atual.ms);
      setProg(x);
      if (x >= 1) { if (i < lista.length - 1) ir(1); return; }
      raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [i, atual.ms, atual.k, ir, lista.length]);
  // quando os dados pessoais chegam (ou pulou), avança para a próxima tela
  useEffect(() => { if (eu || pulou) { setProg(0); setI((x) => x + 1); } }, [eu, pulou]);

  const toque = (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (e.clientX - r.left < r.width * 0.3) ir(-1); else if (atual.ms) ir(1);
  };
  return (
    <div className="rt-hist" onClick={toque} onPointerDown={() => { pausa.current = true; }} onPointerUp={() => { pausa.current = false; }} onPointerLeave={() => { pausa.current = false; }}>
      <div className="rt-barras" aria-hidden>
        {lista.map((h, k) => <i key={h.k}><b style={{ width: `${k < i ? 100 : k === i ? (h.ms ? prog * 100 : 100) : 0}%` }} /></i>)}
      </div>
      <button type="button" className="rt-x" aria-label="Fechar" onClick={(e) => { e.stopPropagation(); onFechar(); }}>×</button>
      <div key={atual.k} style={{ position: "absolute", inset: 0 }}>
        {atual.k === "numeros" && <Numeros p={p} />}
        {atual.k === "carinho" && <Carinho p={p} />}
        {atual.k === "podio" && <PodioTela p={p} />}
        {atual.k === "voce" && <Voce onPronto={setEu} onPular={() => setPulou(true)} />}
        {atual.k === "pedidos" && eu && <Pedidos x={eu} />}
        {atual.k === "favorito" && eu && <Favorito x={eu} />}
        {atual.k === "posicao" && eu && <Posicao x={eu} />}
        {atual.k === "presente" && eu && <PresenteTela x={eu} />}
        {atual.k === "fim" && <Fim onDeNovo={() => { setProg(0); setI(0); }} />}
      </div>
    </div>
  );
}

export default function Retrospectiva(p: Props) {
  const [fase, setFase] = useState<"video" | "historias">("video");
  useEffect(() => {
    const h = document.documentElement; const antes = h.style.overflow; h.style.overflow = "hidden";
    return () => { h.style.overflow = antes; };
  }, []);
  return (
    <main className="rt">
      <div className="rt-veludo" />
      {fase === "historias" && <div className="rt-sanefa"><span>PANELA DO CHEF</span></div>}
      {fase === "historias" && <Neve />}
      {fase === "video" ? <Palco onAbrir={() => setFase("historias")} /> : <Historias p={p} onFechar={() => setFase("video")} />}
    </main>
  );
}
