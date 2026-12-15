"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Festa = "natal" | "anoNovo" | null;

/** Dezembro inteiro: neve. 1º e 2 de janeiro: fogos de Ano Novo. (Hora de Londres, troca sozinha à meia-noite.) */
function festaDe(agora: Date): Festa {
  const [, m, d] = agora.toLocaleDateString("en-CA", { timeZone: "Europe/London" }).split("-").map(Number);
  if (m === 12) return "natal";
  if (m === 1 && d <= 2) return "anoNovo";
  return null;
}

/** Fica fora do painel, da tela do entregador e da impressão. */
const FORA = /^\/(painel|entregador|imprimir)/;

export default function Festas() {
  const caminho = usePathname() ?? "/";
  const [festa, setFesta] = useState<Festa>(null);
  const tela = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ver = () => setFesta(festaDe(new Date()));
    ver();
    const t = setInterval(ver, 30_000);
    return () => clearInterval(t);
  }, []);

  const ativa = festa && !FORA.test(caminho) ? festa : null;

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
      const n = Math.round(Math.min(90, Math.max(35, (w * h) / 14000)));
      const flocos = Array.from({ length: n }, () => ({
        x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 3,
        v: 0.35 + Math.random() * 1.1, fase: Math.random() * 6.28, a: 0.45 + Math.random() * 0.5,
      }));
      desenhar = (t) => {
        ctx.clearRect(0, 0, w, h);
        for (const f of flocos) {
          f.y += f.v;
          f.x += Math.sin(t / 1400 + f.fase) * 0.45;
          if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
          ctx.globalAlpha = f.a;
          ctx.fillStyle = "#ffffff";
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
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
      {ativa === "anoNovo" && <div className="festa-faixa" role="status">🎆 Feliz Ano Novo! 🥂</div>}
    </>
  );
}
