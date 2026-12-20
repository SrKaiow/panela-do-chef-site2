"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Festa = "natal" | "anoNovo" | null;

/** Dezembro inteiro: neve. 1º e 2 de janeiro: fogos de Ano Novo. (Hora de Londres, troca sozinha à meia-noite.) */
function festaDe(agora: Date): Festa {
  const [, m, d] = agora.toLocaleDateString("en-CA", { timeZone: "Europe/London" }).split("-").map(Number);
  if (m === 12) return "natal";
  if (m === 1 && d <= 3) return "anoNovo";
  return null;
}

/** Desenha um cristal de neve (6 braços com ramos de gelo) numa imagem pequena. */
function cristal(px: number, semente: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = px * 2;
  const g = c.getContext("2d")!;
  g.translate(px, px);
  let s = semente * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const R = px * 0.9;
  // ramos deste cristal (iguais nos 6 braços, como na natureza)
  const qtdRamos = 3 + Math.floor(rnd() * 3);
  const ramos = Array.from({ length: qtdRamos }, (_, i) => ({
    pos: 0.22 + (i / qtdRamos) * 0.62 + rnd() * 0.06,
    comp: (0.18 + rnd() * 0.22) * (1 - i / (qtdRamos + 1.5)),
    ang: 0.9 + rnd() * 0.25,
  }));
  const grad = g.createLinearGradient(0, 0, R, 0);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(1, "rgba(200,230,255,0.95)");
  g.lineCap = "round";
  g.shadowColor = "rgba(180,220,255,0.9)";
  g.shadowBlur = px * 0.12;
  for (let b = 0; b < 6; b++) {
    g.save();
    g.rotate((b * Math.PI) / 3);
    g.strokeStyle = grad;
    g.lineWidth = px * 0.06;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(R, 0); g.stroke();
    g.lineWidth = px * 0.04;
    for (const r of ramos) {
      const x = r.pos * R, l = r.comp * R;
      for (const lado of [-1, 1]) {
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x + Math.cos(r.ang) * l, lado * Math.sin(r.ang) * l); g.stroke();
      }
    }
    // pontinha em forma de lança
    g.beginPath(); g.moveTo(R * 0.9, 0); g.lineTo(R * 0.82, R * 0.05); g.moveTo(R * 0.9, 0); g.lineTo(R * 0.82, -R * 0.05); g.stroke();
    g.restore();
  }
  // miolo hexagonal brilhante
  g.fillStyle = "rgba(255,255,255,0.95)";
  g.beginPath();
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; g.lineTo(Math.cos(a) * px * 0.13, Math.sin(a) * px * 0.13); }
  g.closePath(); g.fill();
  return c;
}

/** Fica fora do painel, da tela do entregador e da impressão. */
const FORA = /^\/(painel|entregador|imprimir|retrospectiva)/;

export default function Festas() {
  const caminho = usePathname() ?? "/";
  const [festa, setFesta] = useState<Festa>(null);
  const tela = useRef<HTMLCanvasElement>(null);

  const [virada, setVirada] = useState(false);
  useEffect(() => {
    const previa = new URLSearchParams(location.search).get("festa-previa");
    const ver = () => setFesta(previa === "natal" || previa === "anoNovo" ? previa : festaDe(new Date()));
    ver();
    const t = setInterval(ver, 30_000);
    return () => clearInterval(t);
  }, []);

  const ativa = festa && !FORA.test(caminho) ? festa : null;

  // Ano Novo: o 2026 vira 2027 (uma vez por visita; quem estiver no site à meia-noite vê ao vivo)
  useEffect(() => {
    if (ativa !== "anoNovo") return;
    let ja = false;
    try { ja = sessionStorage.getItem("pdc-virada") === "1"; } catch {}
    if (ja) return;
    try { sessionStorage.setItem("pdc-virada", "1"); } catch {}
    setVirada(true);
    const t = setTimeout(() => setVirada(false), 7600);
    return () => clearTimeout(t);
  }, [ativa]);

  useEffect(() => {
    const raiz = document.documentElement;
    if (ativa) raiz.dataset.festa = ativa;
    else delete raiz.dataset.festa;
  }, [ativa]);

  useEffect(() => {
    const c = tela.current;
    if (!ativa || !c) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = c.getContext("2d")!;
    let w = 0, h = 0, dpr = 1, raf = 0, parado = false;
    const medir = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      c.width = w * dpr; c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    medir();
    window.addEventListener("resize", medir);

    let desenhar: (t: number) => void;
    if (ativa === "natal") {
      // Cristais de neve de verdade: 6 braços com ramos (como a foto), desenhados uma vez e girando ao cair.
      const sprites = Array.from({ length: 6 }, (_, k) => cristal(64 + (k % 3) * 24, k));
      const n = Math.round(Math.min(70, Math.max(28, (w * h) / 16000)));
      const flocos = Array.from({ length: n }, () => {
        const grande = Math.random() < 0.45;
        return {
          x: Math.random() * w, y: Math.random() * h,
          tam: grande ? 18 + Math.random() * 22 : 7 + Math.random() * 9,
          v: 0.35 + Math.random() * 0.9, fase: Math.random() * 6.28,
          rot: Math.random() * 6.28, giro: (Math.random() - 0.5) * 0.012,
          a: grande ? 0.75 + Math.random() * 0.25 : 0.55 + Math.random() * 0.35,
          img: sprites[Math.floor(Math.random() * sprites.length)],
        };
      });
      desenhar = (t) => {
        ctx.clearRect(0, 0, w, h);
        for (const f of flocos) {
          f.y += f.v * (0.6 + f.tam / 40);
          f.x += Math.sin(t / 1600 + f.fase) * 0.5;
          f.rot += f.giro;
          if (f.y > h + f.tam) { f.y = -f.tam; f.x = Math.random() * w; }
          ctx.globalAlpha = f.a;
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.rotate(f.rot);
          ctx.drawImage(f.img, -f.tam / 2, -f.tam / 2, f.tam, f.tam);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      };
    } else {
      const cores = ["#FFD814", "#ffffff", "#ff4d6d", "#4dd4ff", "#7CFF6B", "#f0a6ff"];
      type P = { x: number; y: number; vx: number; vy: number; vida: number; cor: string };
      let parts: P[] = [];
      let proxima = 0;
      const estourar = () => {
        const x = w * (0.15 + Math.random() * 0.7), y = h * (0.12 + Math.random() * 0.35);
        const cor = cores[Math.floor(Math.random() * cores.length)];
        const qtd = 46 + Math.floor(Math.random() * 20);
        for (let i = 0; i < qtd; i++) {
          const ang = (i / qtd) * 6.283, vel = 2.4 + Math.random() * 3.2;
          parts.push({ x, y, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel, vida: 1, cor });
        }
      };
      desenhar = (t) => {
        ctx.clearRect(0, 0, w, h);
        if (t > proxima) { estourar(); proxima = t + 700 + Math.random() * 1100; }
        for (const p of parts) {
          p.x += p.vx; p.y += p.vy; p.vy += 0.035; p.vx *= 0.985; p.vy *= 0.985; p.vida -= 0.01;
          ctx.globalAlpha = Math.max(0, p.vida);
          ctx.fillStyle = p.cor;
          ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, 6.283); ctx.fill();
        }
        ctx.globalAlpha = 1;
        parts = parts.filter((p) => p.vida > 0);
      };
    }
    const quadro = (t: number) => { if (!parado) { desenhar(t); raf = requestAnimationFrame(quadro); } };
    const visivel = () => {
      cancelAnimationFrame(raf);
      parado = document.hidden;
      if (!parado) raf = requestAnimationFrame(quadro);
    };
    document.addEventListener("visibilitychange", visivel);
    raf = requestAnimationFrame(quadro);
    return () => {
      parado = true; cancelAnimationFrame(raf);
      window.removeEventListener("resize", medir);
      document.removeEventListener("visibilitychange", visivel);
      ctx.clearRect(0, 0, w, h);
    };
  }, [ativa]);

  if (!ativa) return null;
  return (
    <>
      <canvas ref={tela} className="festa-tela" aria-hidden="true" />
      {ativa === "anoNovo" && <div className="festa-faixa" role="status">🎆 Feliz 2027! 🥂</div>}
      {virada && (
        <div className="virada" aria-hidden="true">
          <div className="virada-num"><span className="v-velho">2026</span><span className="v-novo">2027</span></div>
          <div className="virada-txt">Feliz Ano Novo! 🥂</div>
          <div className="virada-sub">Obrigado por 2026 · Panela do Chef</div>
        </div>
      )}
    </>
  );
}
