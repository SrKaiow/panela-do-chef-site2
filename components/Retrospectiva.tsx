"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Podio = { nome: string; primeiro: string; cidade: string | null; pedidos: number };
type Av = { nome: string; local: string | null; nota: number; texto: string; avatar: string | null };
type Presente = { codigo: string; tipo: "top" | "pct"; pct: number; premio: string; ate: string; final: string; liberado: boolean; usado?: boolean };
type Pessoal = {
  nome: string; pedidos: number; desde: string; rank: number; total: number; topPct: number; podio: number | null;
  favorito: { nome: string; vezes: number; imagem: string | null; batatas?: number; pasteis?: number } | null; presente: Presente | null;
  /** números passados à mão pelo Chef (já contam WhatsApp e dinheiro) */
  ajustado?: boolean;
};
type Props = { podio: Podio[]; totalPedidos: number; totalClientes: number; clientesTxt: string; media: number; nAval: number; avaliacoes: Av[]; whats: string;
  /** o presente da campanha (painel): % para todo cliente do site e o prêmio do Top N */
  presente?: { pct: number; premio: string; topN: number } | null };
export type DadosRetro = Props;
/**
 * livre = já viu tudo e abriu de novo pelo cartão ("Ver depois" no lugar de "Ainda não pedi").
 * onConcluir = foi fazer o pedido (com o código do presente, se tiver). Sem X e sem pular o vídeo: sai pelo fim da retrospectiva.
 */
export type ControleRetro = { livre?: boolean; onConcluir?: (codigo: string | null) => void };

/* Neste aparelho: "pdc-retro-ok" = assistiu o vídeo inteiro; "pdc-retro-fim" = viu a retrospectiva por completo (o site volta ao normal). */
const RETRO_VIDEO = "pdc-retro-ok";
const RETRO_FIM = "pdc-retro-fim";
const ler = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
/** Viu por completo (chegou no presente/recado final, ou já foi para o cardápio). Quem já tem o código guardado também. */
export const concluiu = () => ler(RETRO_FIM) === "1" || !!ler("pdc-presente");
const marcarVideo = () => { try { localStorage.setItem(RETRO_VIDEO, "1"); } catch {} };
export const marcarConcluido = () => { try { localStorage.setItem(RETRO_VIDEO, "1"); localStorage.setItem(RETRO_FIM, "1"); } catch {} };
/** ?previa-retro: começa do zero, como cliente novo. */
export const zerarRetro = () => { try { for (const k of [RETRO_VIDEO, RETRO_FIM, "pdc-retro-vista"]) localStorage.removeItem(k); } catch {} };
/** Guarda o código do presente: entra sozinho no carrinho (agora e nas próximas visitas, até ser usado). */
export const guardarPresente = (codigo: string) => { try { localStorage.setItem("pdc-presente", codigo); sessionStorage.setItem("pdc-cupom", codigo); } catch {} };

/** Aviso: a conta é dos pedidos registrados no site (WhatsApp e dinheiro fora do site não entram). */
const SO_SITE = "Contamos só os pedidos feitos pelo nosso site. Pedidos pelo WhatsApp ou pagos em dinheiro fora do site não entram na conta.";
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const virgula = (n: number, d = 2) => n.toFixed(d).replace(".", ",");
const arred = (n: number, passo: number) => Math.max(passo, Math.floor(n / passo) * passo);
const dataBonita = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });
/** "2027-01-01" → "o dia primeiro de janeiro" (para a narração) */
const dataFalada = (iso: string) => { const [, m, d] = iso.split("-").map(Number); return `o dia ${d === 1 ? "primeiro" : d} de ${MESES[m - 1]}`; };

/* ---------- som: trilha + narração (voz do próprio celular) ---------- */
const VOL = 0.34, VOL_BAIXO = 0.1;
class Som {
  musica: HTMLAudioElement | null = null;
  /** falas gravadas pelo Chef (um elemento só: no iPhone ele fica liberado depois do primeiro toque) */
  fala: HTMLAudioElement | null = null;
  private falaT: number | null = null;
  voz: SpeechSynthesisVoice | null = null;
  falando = false;
  mudo = false;
  private alvo = VOL;
  private fadeT: number | null = null;
  constructor() {
    if (typeof window === "undefined") return;
    this.musica = new Audio("/videos/retrospectiva-trilha.m4a");
    this.musica.loop = true; this.musica.preload = "auto"; this.musica.volume = 0;
    this.fala = new Audio(); this.fala.preload = "auto";
    const s = window.speechSynthesis;
    if (s) {
      const escolher = () => {
        const vs = s.getVoices();
        const br = vs.filter((v) => /pt[-_]BR/i.test(v.lang));
        const pref = ["Luciana", "Google português do Brasil", "Francisca", "Thalita", "Felipe", "Daniel"];
        this.voz = br.find((v) => pref.some((p) => v.name.includes(p))) ?? br[0] ?? vs.find((v) => /^pt/i.test(v.lang)) ?? null;
      };
      escolher();
      s.addEventListener?.("voiceschanged", escolher);
    }
  }
  /** Chamar dentro de um toque: libera música e voz no iPhone. */
  destravar() {
    this.musica?.play().then(() => this.volume(this.mudo ? 0 : VOL, 900)).catch(() => {});
    const f = this.fala;
    if (f && !f.src) { f.src = "/audios/retro/silencio.m4a"; f.play().then(() => f.pause()).catch(() => {}); }
    try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; window.speechSynthesis?.speak(u); } catch {}
  }
  volume(v: number, ms = 400) {
    const m = this.musica; if (!m) return;
    this.alvo = v;
    if (this.fadeT) window.clearInterval(this.fadeT);
    const ini = m.volume, t0 = performance.now();
    this.fadeT = window.setInterval(() => {
      const x = Math.min(1, (performance.now() - t0) / ms);
      m.volume = Math.max(0, Math.min(1, ini + (this.alvo - ini) * x));
      if (x >= 1 && this.fadeT) { window.clearInterval(this.fadeT); this.fadeT = null; }
    }, 40);
  }
  /** Fala da tela: a gravação do Chef; se não tocar, a voz do celular lê o texto. */
  falar(texto: string, audio?: string) {
    if (this.mudo || (!texto && !audio)) return;
    const f = this.fala;
    if (audio && f) {
      this.calar();
      const fim = () => { this.falando = false; if (this.falaT) { window.clearTimeout(this.falaT); this.falaT = null; } if (!this.mudo) this.volume(VOL, 700); };
      const falhou = () => { fim(); this.falarSintetico(texto); };
      this.falando = true; this.volume(VOL_BAIXO, 250);
      f.onended = fim; f.onerror = falhou;
      f.src = audio; f.currentTime = 0;
      f.play().catch(falhou);
      this.falaT = window.setTimeout(() => { if (this.falando) fim(); }, 30000);
      return;
    }
    this.falarSintetico(texto);
  }
  falarSintetico(texto: string) {
    const s = typeof window !== "undefined" ? window.speechSynthesis : null;
    if (!s || this.mudo || !texto) return;
    s.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = "pt-BR"; if (this.voz) u.voice = this.voz;
    u.rate = 1.02; u.pitch = 1.05; u.volume = 1;
    u.onstart = () => { this.falando = true; this.volume(VOL_BAIXO, 250); };
    const fim = () => { this.falando = false; if (!this.mudo) this.volume(VOL, 700); };
    u.onend = fim; u.onerror = fim;
    this.falando = true;
    s.speak(u);
    // segurança: se o aparelho não avisar o fim, libera depois de um tempo
    window.setTimeout(() => { if (this.falando) fim(); }, 2500 + texto.length * 85);
  }
  calar() {
    try { window.speechSynthesis?.cancel(); } catch {}
    const f = this.fala; if (f) { f.onended = null; f.onerror = null; try { f.pause(); } catch {} }
    if (this.falaT) { window.clearTimeout(this.falaT); this.falaT = null; }
    this.falando = false;
  }
  silenciar(m: boolean) {
    this.mudo = m;
    if (m) { this.calar(); this.volume(0, 300); } else { this.musica?.play().catch(() => {}); this.volume(VOL, 500); }
  }
  parar(ms = 900) { this.calar(); this.volume(0, ms); window.setTimeout(() => this.musica?.pause(), ms + 50); }
}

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
        p.y += 0.0006 + p.z * 0.0016; p.f += 0.01 + p.z * 0.01;
        if (p.y > 1.05) { p.y = -0.05; p.x = Math.random(); }
        g.globalAlpha = 0.25 + p.z * 0.55; g.fillStyle = "#fff4dc";
        g.beginPath(); g.arc((p.x + Math.sin(p.f) * 0.012) * w, p.y * h, 0.7 + p.z * 2.1, 0, 6.283); g.fill();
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
    c: ["#f6e2a4", "#e3b44f", "#fff7e6", "#c9962e", "#ffffff", "#ff9f43"][i % 6], w: 6 + Math.random() * 6,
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
/**
 * Abertura: quem abriu e não quer ver agora volta para o cardápio ("Agora não"), antes de dar o play.
 * Depois do play, o vídeo vai até o fim: sem pular e sem adiantar.
 */
function Palco({ onAbrir, onPular }: { onAbrir: () => void; onPular: () => void }) {
  const v = useRef<HTMLVideoElement>(null);
  const [estado, setEstado] = useState<"parado" | "tocando" | "fim">("parado");
  const [travou, setTravou] = useState(false);
  const maxT = useRef(0);
  // internet ruim: se o vídeo ficar parado sem andar por 20 s, deixa seguir (ninguém fica preso)
  useEffect(() => {
    if (estado !== "tocando") return;
    let ult = -1, parado = 0;
    const t = setInterval(() => {
      const x = v.current; if (!x || x.paused) { parado = 0; return; }
      if (Math.abs(x.currentTime - ult) < 0.05) parado += 1; else { parado = 0; ult = x.currentTime; }
      if (parado >= 20) setTravou(true);
    }, 1000);
    return () => clearInterval(t);
  }, [estado]);
  const tocar = () => {
    const x = v.current; if (!x) return;
    x.muted = false; if (estado === "fim") x.currentTime = 0;
    x.play().catch(() => { x.muted = true; x.play().catch(() => {}); });
    setEstado("tocando");
  };
  const acabou = () => { marcarVideo(); setEstado("fim"); };
  return (
    <div className="rt-palco">
      <video ref={v} src="/videos/retrospectiva-2026-pt.mp4" poster="/videos/retrospectiva-2026-capa.jpg" playsInline preload="metadata"
        onEnded={acabou}
        onError={() => { if (estado === "tocando") setEstado("fim"); }}
        onTimeUpdate={() => { const x = v.current; if (x && !x.seeking) maxT.current = Math.max(maxT.current, x.currentTime); }}
        onSeeking={() => { const x = v.current; if (x && x.currentTime > maxT.current + 0.75) x.currentTime = maxT.current; }}
        onClick={() => { const x = v.current; if (!x || estado !== "tocando") return; if (x.paused) x.play(); else x.pause(); }} />
      {estado === "parado" && (
        <button type="button" className="rt-play" onClick={tocar} aria-label="Assistir o vídeo com som">
          <b>▶</b>
          <small>Assistir com som 🔊</small>
        </button>
      )}
      {estado === "parado" && (
        <button type="button" className="rt-pular-inicio" onClick={onPular}>Agora não, ver o cardápio ›</button>
      )}
      {/* só se a internet travar o vídeo por 20 s (ninguém fica preso); não é um "pular" */}
      {estado === "tocando" && travou && <button type="button" className="rt-pular" onClick={() => { v.current?.pause(); setEstado("fim"); }}>Vídeo travou? Continuar ›</button>}
      {estado === "fim" && (
        <div className="rt-fim-video">
          <img src="/fotos/logo-panela-do-chef.png" alt="Panela do Chef" className="rt-logo-grande" />
          <button type="button" className="rt-cta rt-cta-2l" onClick={() => { v.current?.pause(); onAbrir(); }}>✨ Veja sua Retrospectiva 2026<small>🎁 Tem presente pra você!</small></button>
          <button type="button" className="rt-link" onClick={tocar}>Assistir de novo</button>
        </div>
      )}
    </div>
  );
}

/* ---------- telas ---------- */
function Numeros({ p }: { p: Props }) {
  // no ritmo da fala do Chef: "mais de 900 pedidos através do nosso site" (~2 s) … "sem levar em consideração…" (~6,5 s)
  // … "os clientes" (~7,4 s) … "entre outros" (~13 s)
  const ped = useConta(arred(p.totalPedidos, 50), 1800, 2100);
  const cliN = Number((p.clientesTxt || "").replace(/\D/g, "")) || arred(p.totalClientes, 10);
  const cli = useConta(cliN, 1800, 7400);
  const nota = useConta(Math.round(p.media * 100), 1600, 13000);
  return (
    <div className="rt-tela">
      <div className="rt-luz" />
      <span className="rt-kicker rt-sobe">Panela do Chef · 2026</span>
      <h2 className="rt-tit rt-sobe" style={{ animationDelay: "0.15s" }}>Um ano inteiro<br />de panela cheia</h2>
      <div className="rt-num">
        <div className="rt-sobe" style={{ animationDelay: "2.1s" }}><strong className="ouro">{ped}+</strong><span>pedidos só pelo nosso site em 2026</span>
          <em className="rt-num-nota rt-sobe" style={{ animationDelay: "6.5s" }}>sem contar os pedidos pelo WhatsApp, na porta e outros</em></div>
        <div className="rt-sobe" style={{ animationDelay: "7.4s" }}><strong className="ouro">+{cli.toLocaleString("pt-BR")}</strong><span>clientes satisfeitos que viraram família</span></div>
        {p.nAval > 0 && <div className="rt-sobe" style={{ animationDelay: "13s" }}><strong className="ouro">{virgula(nota / 100)}<small className="rt-estrela">★</small></strong><span>de nota média em {p.nAval} avaliações reais</span></div>}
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

function Pos({ x, k, db, dq }: { x?: Podio; k: 1 | 2 | 3; db: string; dq: string }) {
  if (!x) return null;
  return (
    <div className={`rt-pos p${k}`}>
      <div className="quem" style={{ ["--dq" as string]: dq }}>
        <div className="rt-med" style={{ position: "relative" }}>{x.nome.charAt(0)}{k === 1 && <span className="rt-coroa">👑</span>}</div>
        <div className="nm">{x.nome}</div>
        {x.cidade && <div className="cd">{x.cidade}</div>}
        <div className="pd">{x.pedidos} <small>PEDIDOS</small></div>
      </div>
      <div className="rt-bloco" style={{ ["--db" as string]: db }}>{k}</div>
    </div>
  );
}

function PodioTela({ p }: { p: Props }) {
  const [a, b, c, d, e] = p.podio;
  return (
    <div className="rt-tela" style={{ justifyContent: "flex-start" }}>
      <span className="rt-kicker rt-sobe">Pódio 2026</span>
      <h2 className="rt-tit rt-sobe" style={{ animationDelay: "0.15s" }}>Os clientes do ano</h2>
      <div className="rt-podio">
        <div className="rt-feixe" style={{ left: "8%", ["--a1" as string]: "-14deg", ["--a2" as string]: "-4deg" }} />
        <div className="rt-feixe" style={{ left: "calc(50% - 60px)", ["--a1" as string]: "-5deg", ["--a2" as string]: "5deg" }} />
        <div className="rt-feixe" style={{ right: "8%", ["--a1" as string]: "4deg", ["--a2" as string]: "14deg" }} />
        <div className="rt-chao" />
        {/* no ritmo da fala: "terceiro lugar… Stefany" (~6 s), "segundo… Thayná" (~10 s), "primeiro… Isabella" (~14 s) */}
        <Pos x={b} k={2} db="9.2s" dq="9.9s" />
        <Pos x={a} k={1} db="13.1s" dq="14.2s" />
        <Pos x={c} k={3} db="5.0s" dq="6.1s" />
      </div>
      {(d || e) && (
        <div className="rt-honra">
          {d && <div style={{ ["--dh" as string]: "15.4s" }}><b>4</b><span>{d.nome}{d.cidade ? ` · ${d.cidade}` : ""}</span><em>{d.pedidos} pedidos</em></div>}
          {e && <div style={{ ["--dh" as string]: "15.7s" }}><b>5</b><span>{e.nome}{e.cidade ? ` · ${e.cidade}` : ""}</span><em>{e.pedidos} pedidos</em></div>}
        </div>
      )}
      <p className="rt-nota rt-sobe rt-nota-presente" style={{ animationDelay: "16.2s", marginTop: 14 }}>O pódio ganha prêmio especial 🏆 <b>e você também tem presente! 🎁</b></p>
      <div className="rt-camada" style={{ animation: "rt-fade 0.1s 14.3s both" }}><Confete n={70} /></div>
    </div>
  );
}

function Voce({ onPronto, onPular, onCardapio, livre, som, presente }: { onPronto: (x: Pessoal) => void; onPular: () => void; onCardapio: () => void; livre: boolean; som: Som; presente: Props["presente"] }) {
  const [tel, setTel] = useState("");
  const [porPc, setPorPc] = useState(false);
  const [pc, setPc] = useState("");
  const [nome, setNome] = useState("");
  const [busca, setBusca] = useState(false);
  const [erro, setErro] = useState("");
  const pcOk = /^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(pc.toUpperCase().replace(/[^A-Z0-9]/g, ""));
  async function ver(e: React.FormEvent) {
    e.preventDefault(); setErro(""); setBusca(true);
    som.destravar();
    const corpo = porPc ? { postcode: pc, nome } : { telefone: tel };
    const r = await fetch("/api/retrospectiva", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) })
      .then((x) => x.json()).catch(() => null);
    setBusca(false);
    if (r?.ok) onPronto(r as Pessoal); else setErro(r?.erro ?? "Não consegui buscar agora. Tenta de novo.");
  }
  const pode = porPc ? pcOk && nome.trim().length >= 2 : tel.replace(/\D/g, "").length >= 10;
  return (
    <div className="rt-tela rt-voce">
      <div className="rt-luz" />
      <div className="rt-sobe rt-voce-ico" aria-hidden="true"><span>🎁</span></div>
      <span className="rt-kicker rt-sobe" style={{ animationDelay: "0.1s" }}>Seu presente está aqui</span>
      <h2 className="rt-tit rt-sobe" style={{ fontSize: "clamp(31px,8.6vw,48px)", animationDelay: "0.2s" }}>Coloque seu número<br />e ganhe seu presente</h2>
      {presente && (
        <p className="rt-voce-oferta rt-sobe" style={{ animationDelay: "0.35s" }}>
          Todo cliente que já pediu pelo site ganha <b>{presente.pct}% OFF</b> no próximo pedido.
          {presente.premio ? <> O Top {presente.topN} ganha <b>{presente.premio}</b> 🏆</> : null}
        </p>
      )}
      <p className="rt-sobe" style={{ animationDelay: "0.45s", opacity: 0.9, marginTop: 10 }}>{porPc ? "Digita o postcode de entrega e o seu primeiro nome." : "Digita o telefone que você usa nos pedidos."}</p>
      <form className="rt-form rt-sobe" style={{ animationDelay: "0.5s" }} onSubmit={ver} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
        {porPc ? (
          <>
            <input type="text" autoComplete="postal-code" autoCapitalize="characters" placeholder="KT17 1JW" value={pc} onChange={(e) => setPc(e.target.value)} maxLength={10} aria-label="Seu postcode" />
            <input type="text" autoComplete="given-name" autoCapitalize="words" placeholder="Seu primeiro nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={30} aria-label="Seu primeiro nome" />
          </>
        ) : (
          <input type="tel" inputMode="tel" autoComplete="tel" placeholder="07123 456789" value={tel} onChange={(e) => setTel(e.target.value)} maxLength={20} aria-label="Seu telefone" />
        )}
        {busca ? <div className="rt-carrega" /> : <button type="submit" className="rt-cta rt-cta-presente" disabled={!pode}>🎁 Ver meu presente</button>}
        {erro && <p className="rt-erro">{erro}</p>}
        {erro && <p className="rt-aviso-site">ℹ️ {SO_SITE}</p>}
        <button type="button" className="rt-link" onClick={() => { setPorPc(!porPc); setErro(""); }}>
          {porPc ? "Prefiro pelo telefone" : "Pediu com outro número? Use o seu postcode"}
        </button>
        {erro && <button type="button" className="rt-bt" onClick={onCardapio}>Ir para o cardápio →</button>}
        <p className="rt-nota">Mostramos só o seu primeiro nome e os seus números. Nada de endereço.</p>
      </form>
      <button type="button" className="rt-link" style={{ marginTop: 18 }} onClick={(e) => { e.stopPropagation(); if (livre) onPular(); else onCardapio(); }}>{livre ? "Ver depois" : "Ainda não pedi com vocês · ver o cardápio"}</button>
    </div>
  );
}

const seloDe = (n: number) => n >= 20 ? "Lenda da Panela 👑" : n >= 10 ? "Família Panela 🧡" : n >= 4 ? "Cliente de carteirinha 🎟️" : n >= 2 ? "Já é de casa 🏠" : "Que estreia! ✨";
const seloFala = (n: number) => n >= 20 ? "Você é uma lenda da Panela!" : n >= 10 ? "Você já é da família!" : n >= 4 ? "Cliente de carteirinha!" : n >= 2 ? "Já é de casa!" : "Que estreia!";

function Pedidos({ x }: { x: Pessoal }) {
  const n = useConta(x.pedidos, 1700, 700);
  const d = new Date(x.desde);
  const desde = d.getFullYear() < 2026 ? `desde ${MESES[d.getMonth()]} de ${d.getFullYear()}` : `desde ${MESES[d.getMonth()]}`;
  return (
    <div className="rt-tela">
      <div className="rt-luz" />
      <h2 className="rt-tit rt-sobe" style={{ fontSize: "clamp(40px,11vw,58px)" }}>{x.nome},</h2>
      <p className="rt-sobe" style={{ animationDelay: "0.3s", fontSize: 17 }}>em 2026 você fez</p>
      <div className="rt-gigante ouro">{n}</div>
      <p className="rt-sobe" style={{ animationDelay: "0.5s", fontSize: 17 }}>{x.pedidos === 1 ? "pedido com a gente" : "pedidos com a gente"}</p>
      <span className="rt-selinho">{seloDe(x.pedidos)}</span>
      <p className="rt-sobe" style={{ animationDelay: "2s", marginTop: 14, opacity: 0.8, fontSize: 14 }}>Cliente {desde} 🗓️</p>
      {!x.ajustado && <p className="rt-aviso-site rt-sobe" style={{ animationDelay: "2.6s" }}>ℹ️ {SO_SITE}</p>}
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
      {(f.batatas || f.pasteis) ? (
        <p className="rt-extra rt-sobe" style={{ animationDelay: "1.6s" }}>
          e ainda {[f.batatas ? `${f.batatas} ${f.batatas === 1 ? "batata recheada" : "batatas recheadas"}` : null, f.pasteis ? `${f.pasteis} ${f.pasteis === 1 ? "pastel" : "pastéis"}` : null].filter(Boolean).join(" e ")}
        </p>
      ) : null}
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

/* ---------- compartilhar no Instagram (imagem de story gerada aqui no celular) ---------- */
const PERFIL = "@ochefkaio";
function carregarImg(src: string) {
  return new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
}
async function imagemStory(x: Pessoal): Promise<File | null> {
  try {
    const W = 1080, H = 1920;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"); if (!g) return null;
    await Promise.all(["600 120px RtSerif", "italic 500 90px RtSerifIt", "600 36px RtSans", "700 44px RtSans", "500 36px RtSans"].map((f) => document.fonts.load(f).catch(() => null)));
    // veludo preto com luz de refletor
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#0d0a08"); bg.addColorStop(0.6, "#070505"); bg.addColorStop(1, "#030202");
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let px = 0; px < W; px += 76) {
      const d = g.createLinearGradient(px, 0, px + 76, 0);
      d.addColorStop(0, "rgba(0,0,0,0.55)"); d.addColorStop(0.35, "rgba(60,44,30,0.22)"); d.addColorStop(0.6, "rgba(0,0,0,0.6)"); d.addColorStop(1, "rgba(25,18,12,0.3)");
      g.fillStyle = d; g.fillRect(px, 0, 76, H);
    }
    const luz = g.createRadialGradient(540, 820, 60, 540, 820, 820); luz.addColorStop(0, "rgba(255,196,120,0.30)"); luz.addColorStop(1, "rgba(255,196,120,0)");
    g.fillStyle = luz; g.fillRect(0, 0, W, H);
    // sanefa com franja dourada
    g.fillStyle = "#0b0907"; g.fillRect(0, 0, W, 150);
    g.fillStyle = "#b8892f"; g.fillRect(0, 150, W, 6);
    for (let px = 0; px < W; px += 4) { g.fillStyle = "rgba(227,180,79,0.75)"; g.fillRect(px, 156, 2, 26); }
    const centro = (t: string, y: number, fonte: string, cor: string | CanvasGradient, esp = 0) => {
      g.font = fonte; g.fillStyle = cor; g.textAlign = "left"; g.textBaseline = "alphabetic";
      const larg = [...t].reduce((s, ch) => s + g.measureText(ch).width + esp, -esp);
      let px = (W - larg) / 2;
      for (const ch of t) { g.fillText(ch, px, y); px += g.measureText(ch).width + esp; }
    };
    const ouro = (y0: number, y1: number) => { const o = g.createLinearGradient(0, y0, 0, y1); o.addColorStop(0, "#fff6d6"); o.addColorStop(0.25, "#f6e2a4"); o.addColorStop(0.6, "#e3b44f"); o.addColorStop(1, "#9c6b1f"); return o; };
    centro("PANELA DO CHEF", 100, "600 44px RtSerif", "#e3b44f", 18);
    const logo = await carregarImg("/fotos/logo-panela-do-chef.png");
    if (logo) g.drawImage(logo, 540 - 170, 250, 340, 340 * logo.height / logo.width);
    centro("MINHA RETROSPECTIVA 2026", 560, "600 34px RtSans", "#e3b44f", 10);
    centro(x.nome || "Eu", 680, "italic 500 96px RtSerifIt", "#f3ece0");
    centro(String(x.pedidos), 1000, "600 330px RtSerif", ouro(740, 1000));
    centro(x.pedidos === 1 ? "pedido na Panela do Chef" : "pedidos na Panela do Chef", 1080, "500 40px RtSans", "#f3ece0");
    // queridinho
    const f = x.favorito;
    if (f) {
      centro("O MEU QUERIDINHO DO ANO", 1200, "600 30px RtSans", "#e3b44f", 8);
      centro(`${f.nome}${f.vezes > 1 ? ` · ${f.vezes}x` : ""}`, 1280, "italic 500 72px RtSerifIt", "#f6e2a4");
    }
    // selo: pódio / top % / cliente desde
    const selo = x.podio ? `🏆 Pódio 2026 · ${x.podio}º lugar` : x.topPct <= 30 ? `Entre os ${x.topPct}% clientes mais fiéis` : "Família Panela do Chef 🧡";
    g.font = "700 40px RtSans"; const ls = g.measureText(selo).width + 80;
    g.fillStyle = "rgba(227,180,79,0.16)"; g.strokeStyle = "rgba(227,180,79,0.8)"; g.lineWidth = 3;
    g.beginPath(); g.roundRect?.(540 - ls / 2, 1370, ls, 90, 45); g.fill(); g.stroke();
    centro(selo, 1430, "700 40px RtSans", "#f6e2a4");
    // assinatura do perfil
    centro(PERFIL, 1660, "700 64px RtSans", ouro(1610, 1670));
    centro("paneladochef.co.uk", 1730, "500 34px RtSans", "rgba(243,236,224,0.8)");
    const blob: Blob | null = await new Promise((ok) => c.toBlob(ok, "image/png"));
    return blob ? new File([blob], "minha-retrospectiva-2026.png", { type: "image/png" }) : null;
  } catch { return null; }
}

/** Botão "Compartilhar no Instagram": a imagem fica pronta antes do toque (o iPhone exige compartilhar na hora do toque). */
function BotaoInstagram({ x, cheio = false }: { x: Pessoal; cheio?: boolean }) {
  const [arq, setArq] = useState<File | null>(null);
  const [dica, setDica] = useState(false);
  useEffect(() => { let vivo = true; imagemStory(x).then((a) => { if (vivo) setArq(a); }); return () => { vivo = false; }; }, [x]);
  const compartilhar = async () => {
    try { navigator.clipboard?.writeText(PERFIL).catch(() => {}); } catch {}
    setDica(true);
    if (arq && navigator.canShare?.({ files: [arq] })) {
      try { await navigator.share({ files: [arq], title: "Minha Retrospectiva 2026", text: `Minha Retrospectiva 2026 na ${PERFIL} 🧡` }); } catch {}
      return;
    }
    // computador / sem compartilhar arquivo: baixa a imagem e abre o perfil
    if (arq) { const a = document.createElement("a"); a.href = URL.createObjectURL(arq); a.download = arq.name; a.click(); }
    window.open("https://www.instagram.com/ochefkaio/", "_blank", "noopener");
  };
  return (
    <div className="rt-insta" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <button type="button" className={`rt-bt rt-bt-insta${cheio ? " cheio" : ""}`} onClick={compartilhar} disabled={!arq}>📸 Compartilhar no Instagram</button>
      {dica && <p className="rt-nota">No Instagram, escolha <b>Story</b> e cole <b>{PERFIL}</b> pra marcar a gente (o @ já está copiado) 💛</p>}
    </div>
  );
}

function PresenteTela({ x, onUsar, onSeguir }: { x: Pessoal; onUsar: () => void; onSeguir: () => void }) {
  const pr = x.presente!;
  const [copiado, setCopiado] = useState(false);
  const top = pr.tipo === "top";
  const usado = !!pr.usado;
  return (
    <div className="rt-tela rt-presente">
      <span className={`rt-ok rt-sobe${usado ? " usado" : ""}`}>{usado ? "✓ Presente já usado" : "✓ Código confirmado"}</span>
      <h2 className="rt-tit rt-sobe" style={{ animationDelay: "0.2s" }}>{usado ? "obrigado por usar 🧡" : "um presente pra você 🎁"}</h2>
      <div className={`rt-ingresso${top ? " vip" : ""}${usado ? " usado" : ""}`}>
        {usado && <div className="rt-carimbo" aria-hidden="true">USADO</div>}
        <div className="top">
          <div className="admit">{top ? "PÓDIO 2026 · PRESENTE VIP" : "ADMIT ONE · INGRESSO VIP"}</div>
          <div className="rt-marca">PANELA DO CHEF</div>
          <div className="vip">Retrospectiva 2026</div>
          {top
            ? <div className="valor premio">{pr.premio.split("+").map((s, i) => <span key={i}>{i ? "+ " : ""}{s.trim()}</span>)}<small>por nossa conta 🧡</small></div>
            : <div className="valor">{pr.pct}% OFF<small>no seu próximo pedido</small></div>}
        </div>
        <div className="picote" />
        <div className="stub">
          <div className="admit">CÓDIGO</div>
          <div className="cod">{pr.codigo}</div>
          <div className="val">Vale até {dataBonita(pr.ate)}{top ? " · 6 dias úteis" : ""} · telefone final {pr.final} · 1 uso</div>
        </div>
      </div>
      <p className="rt-como rt-sobe" style={{ animationDelay: "0.5s" }}>
        {usado ? <>Este presente já saiu num pedido seu. Cada presente vale <b>1 vez</b>.</> : top ? <>É só colocar <b>1 Açaí 750ml</b> e <b>1 Batata Recheada</b> no carrinho: eles saem por nossa conta, aqui no site.</>
          : <>O desconto já entra sozinho no seu pedido, <b>aqui no site</b>.</>}
      </p>
      <div className="rt-botoes" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
        {usado ? <button type="button" className="rt-bt cheio" onClick={onUsar}>Fazer um pedido →</button>
          : !pr.liberado ? <button type="button" className="rt-bt" disabled>Liberado em breve</button>
          : <button type="button" className="rt-bt cheio" onClick={onUsar}>Fazer meu pedido com o presente →</button>}
      </div>
      <BotaoInstagram x={x} />
      <div className="rt-links" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
        {!usado && <button type="button" className="rt-link" onClick={() => { navigator.clipboard?.writeText(pr.codigo).then(() => setCopiado(true)).catch(() => {}); }}>{copiado ? "Código copiado ✓" : "Copiar código"}</button>}
        {!usado && <span aria-hidden="true">·</span>}
        <button type="button" className="rt-link" onClick={onSeguir}>Ver o recado final do Chef ›</button>
      </div>
      {!usado && <Confete n={110} />}
    </div>
  );
}

function Fim({ onDeNovo, som, cupom, onPedir, eu }: { onDeNovo: () => void; som: Som; cupom: string | null; onPedir: (c: string | null) => void; eu: Pessoal | null }) {
  const v = useRef<HTMLVideoElement>(null);
  const [acabou, setAcabou] = useState(false);
  useEffect(() => {
    som.parar(1200);
    const x = v.current; if (!x) return;
    x.muted = som.mudo;
    x.play().catch(() => { x.muted = true; x.play().catch(() => setAcabou(true)); });
  }, [som]);
  return (
    <div className="rt-tela rt-fim">
      <video ref={v} className={`rt-kaio${acabou ? " sai" : ""}`} src="/videos/retrospectiva-kaio-obrigado.mp4" playsInline preload="auto" onEnded={() => setAcabou(true)} />
      {acabou && (
        <div className="rt-fim-txt">
          <img src="/fotos/logo-panela-do-chef.png" alt="Panela do Chef" className="rt-logo-grande" />
          <span className="rt-kicker rt-sobe">Obrigado por fazer parte da nossa história</span>
          <h2 className="rt-tit rt-sobe" style={{ animationDelay: "0.2s" }}>Feliz Natal e um<br />2027 abençoado 🎄</h2>
          <div className="rt-assin">Chef Kaio</div>
          <span className="rt-kicker" style={{ fontSize: 10, opacity: 0.85 }}>Founder · Panela do Chef Ltd</span>
          <div className="rt-botoes" style={{ marginTop: 22 }} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="rt-bt cheio" onClick={() => onPedir(cupom)}>{cupom ? "Pedir com meu presente 🎁" : "Fazer um pedido"}</button>
            <button type="button" className="rt-bt" onClick={onDeNovo}>Ver de novo</button>
          </div>
          {(!eu || !eu.ajustado) && <p className="rt-aviso-site" style={{ marginTop: 14 }}>ℹ️ {SO_SITE}</p>}
          {eu ? <BotaoInstagram x={eu} cheio /> : (
            <div className="rt-botoes" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
              <button type="button" className="rt-bt" onClick={() => { const u = location.origin + "/retrospectiva"; if (navigator.share) navigator.share({ title: "Retrospectiva 2026 · Panela do Chef", url: u }).catch(() => {}); else navigator.clipboard?.writeText(u); }}>Compartilhar</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- histórias (estilo stories) ---------- */
type Hist = { k: string; ms: number; fala?: string; audio?: string };
const AUD = (n: string) => `/audios/retro/${n}.m4a`;
function Historias({ p, som, livre, onConcluir }: { p: Props; som: Som; livre: boolean; onConcluir: (c: string | null) => void }) {
  const [eu, setEu] = useState<Pessoal | null>(null);
  const [pulou, setPulou] = useState(false);
  const [mudo, setMudo] = useState(false);
  const lista: Hist[] = useMemo(() => {
    const [a, b, c] = p.podio;
    const cliN = Number((p.clientesTxt || "").replace(/\D/g, "")) || arred(p.totalClientes, 10);
    const l: Hist[] = [{ k: "numeros", ms: 15500, audio: AUD("numeros-site"), fala: `Em 2026 saíram mais de ${arred(p.totalPedidos, 50)} pedidos através do nosso site, sem levar em consideração os clientes que fizeram o pedido pelo WhatsApp, que vieram buscar na nossa porta, entre outros.` }];
    if (p.avaliacoes.length) l.push({ k: "carinho", ms: 11000, audio: AUD("carinho"), fala: `E o carinho de vocês? Nota ${virgula(p.media)}, em ${p.nAval} avaliações reais. Obrigado demais!` });
    if (p.podio.length) l.push({ k: "podio", ms: 19000, audio: AUD("podio"), fala: `Agora, o pódio do ano! ${c ? `Em terceiro lugar, ${c.primeiro}. ` : ""}${b ? `Em segundo, ${b.primeiro}. ` : ""}${a ? `E o primeiro lugar vai para... ${a.primeiro}!` : ""}` });
    l.push({ k: "voce", ms: 0, audio: AUD("voce"), fala: "E você? Digita o seu telefone e descobre a sua retrospectiva!" });
    if (eu) {
      l.push({ k: "pedidos", ms: 7000, audio: AUD("pedidos"), fala: `${eu.nome}, em 2026 você fez ${eu.pedidos} ${eu.pedidos === 1 ? "pedido" : "pedidos"} com a gente! ${seloFala(eu.pedidos)}` });
      if (eu.favorito) l.push({ k: "favorito", ms: 6500, audio: AUD("favorito"), fala: `O seu queridinho do ano foi: ${eu.favorito.nome}!` });
      l.push({
        k: "posicao", ms: 6500,
        audio: AUD(eu.podio ? "posicao-podio" : eu.topPct <= 30 ? "posicao-top" : "posicao-todos"),
        fala: eu.podio ? `Segura essa: você está no pódio! Número ${eu.podio}!` : eu.topPct <= 30 ? `Você está entre os ${eu.topPct} por cento clientes mais fiéis da Panela!` : "Cada pedido seu deixou a nossa cozinha mais feliz!",
      });
      if (eu.presente?.usado) l.push({ k: "presente", ms: 0 });
      else if (eu.presente) l.push({
        k: "presente", ms: 0,
        audio: AUD(eu.presente.tipo === "top" ? "presente-top" : "presente-pct"),
        fala: eu.presente.tipo === "top"
          ? `E como você está no pódio, ganhou um presente especial: ${eu.presente.premio.replace("+", "e").replace(/750ml/i, "de 750")}! O seu código já está confirmado: é só fazer o pedido aqui no site.`
          : `E tem presente pra você: ${eu.presente.pct} por cento de desconto no seu próximo pedido! O código já está confirmado e vale até ${dataFalada(eu.presente.ate)}.`,
      });
    }
    if (eu || pulou) l.push({ k: "fim", ms: 0 });
    return l;
  }, [p, eu, pulou]);
  const [i, setI] = useState(0);
  const [prog, setProg] = useState(0);
  const pausa = useRef(false);
  const atual = lista[Math.min(i, lista.length - 1)];
  const ir = useCallback((d: number) => { setProg(0); setI((x) => Math.max(0, Math.min(lista.length - 1, x + d))); }, [lista.length]);
  // as falas gravadas já vêm do servidor enquanto o vídeo toca
  useEffect(() => { for (const n of ["numeros-site", "carinho", "podio", "voce", "pedidos", "favorito"]) fetch(AUD(n)).catch(() => {}); }, []);
  // narração de cada tela (voz do Chef)
  useEffect(() => {
    if (atual.fala || atual.audio) { const t = setTimeout(() => som.falar(atual.fala ?? "", atual.audio), 450); return () => { clearTimeout(t); }; }
    som.calar();
  }, [atual.k, atual.fala, atual.audio, som]);
  // tempo da tela (espera a narração terminar)
  useEffect(() => {
    if (!atual.ms) { setProg(0); return; }
    let raf = 0, ult = performance.now(), acc = 0;
    const passo = (t: number) => {
      if (!pausa.current) acc += t - ult;
      ult = t;
      const x = Math.min(1, acc / atual.ms);
      setProg(x);
      if (x >= 1 && !som.falando) { if (i < lista.length - 1) ir(1); return; }
      raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [i, atual.ms, atual.k, ir, lista.length, som]);
  useEffect(() => { if (eu || pulou) { setProg(0); setI((x) => x + 1); } }, [eu, pulou]);
  // viu a própria retrospectiva até o presente: não abre mais sozinho neste aparelho
  useEffect(() => { if (atual.k === "presente" || atual.k === "fim") marcarConcluido(); }, [atual.k]);
  const codigoPresente = eu?.presente && eu.presente.liberado && !eu.presente.usado ? eu.presente.codigo : null;

  const k = atual.k;
  const conteudo = useMemo(() => (
    <div key={k} style={{ position: "absolute", inset: 0 }}>
      {k === "numeros" && <Numeros p={p} />}
      {k === "carinho" && <Carinho p={p} />}
      {k === "podio" && <PodioTela p={p} />}
      {k === "voce" && <Voce som={som} livre={livre} presente={p.presente} onPronto={setEu} onPular={() => setPulou(true)} onCardapio={() => onConcluir(null)} />}
      {k === "pedidos" && eu && <Pedidos x={eu} />}
      {k === "favorito" && eu && <Favorito x={eu} />}
      {k === "posicao" && eu && <Posicao x={eu} />}
      {k === "presente" && eu && <PresenteTela x={eu} onUsar={() => onConcluir(codigoPresente)} onSeguir={() => { setProg(0); setI((n) => n + 1); }} />}
      {k === "fim" && <Fim som={som} eu={eu} cupom={codigoPresente} onPedir={onConcluir} onDeNovo={() => { setProg(0); setI(0); som.silenciar(mudo); }} />}
    </div>
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [k, eu, p, som]);

  // quem está com pressa vai direto ao telefone (e não sai achando que não ganhou nada)
  const iVoce = lista.findIndex((h) => h.k === "voce");
  const atalho = !eu && iVoce > i && ["numeros", "carinho", "podio"].includes(atual.k);
  const toque = (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (e.clientX - r.left < r.width * 0.3) ir(-1); else if (atual.ms) { som.calar(); ir(1); }
  };
  return (
    <div className={`rt-hist${atalho ? " com-atalho" : ""}${atual.k === "podio" ? " no-podio" : ""}`} onClick={toque} onPointerDown={() => { pausa.current = true; }} onPointerUp={() => { pausa.current = false; }} onPointerLeave={() => { pausa.current = false; }}>
      <div className="rt-barras" aria-hidden>
        {lista.map((h, k) => <i key={h.k}><b style={{ width: `${k < i ? 100 : k === i ? (h.ms ? prog * 100 : 100) : 0}%` }} /></i>)}
      </div>
      <button type="button" className="rt-som" aria-label={mudo ? "Ligar o som" : "Desligar o som"} onClick={(e) => { e.stopPropagation(); som.silenciar(!mudo); setMudo(!mudo); }}>{mudo ? "🔇" : "🔊"}</button>
      {conteudo}
      {atalho && (
        <button type="button" className="rt-ir-presente" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); som.calar(); setProg(0); setI(iVoce); }}>
          🎁 Pegar meu presente ›
        </button>
      )}
    </div>
  );
}

export default function Retrospectiva({ livre = true, onConcluir, ...p }: Props & ControleRetro) {
  const [fase, setFase] = useState<"video" | "historias">("video");
  const som = useMemo(() => new Som(), []);
  useEffect(() => {
    const h = document.documentElement; const antes = h.style.overflow; h.style.overflow = "hidden";
    return () => { h.style.overflow = antes; som.parar(100); };
  }, [som]);
  /** Foi fazer o pedido: guarda o presente (entra sozinho no carrinho) e libera o site. */
  /** "Agora não" na abertura: volta para o cardápio sem marcar como vista (o cartão do topo continua chamando). */
  const sair = () => { som.parar(300); if (onConcluir) onConcluir(null); else location.href = "/#cardapio"; };
  const concluir = (codigo: string | null) => {
    marcarConcluido();
    if (codigo) guardarPresente(codigo);
    som.parar(300);
    if (onConcluir) onConcluir(codigo); else location.href = "/";
  };
  return (
    <main className="rt">
      <div className="rt-veludo" />
      {fase === "historias" && <div className="rt-sanefa"><img src="/fotos/logo-panela-do-chef.png" alt="Panela do Chef" /></div>}
      {fase === "historias" && <Neve />}
      {fase === "video"
        ? <Palco onPular={sair} onAbrir={() => { som.destravar(); setFase("historias"); }} />
        : <Historias p={p} som={som} livre={livre} onConcluir={concluir} />}
    </main>
  );
}
