"use client";

import { useEffect, useState } from "react";

/** Campanha (datas de Londres): aviso na entrada do site + botão fixo para abrir a Retrospectiva 2026. */
const INICIO = "2026-12-21";
const FIM = "2027-01-01";

export default function AvisoRetrospectiva() {
  const [ativo, setAtivo] = useState(false);
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
    const previa = new URLSearchParams(location.search).has("previa-retro");
    if (!previa && (hoje < INICIO || hoje > FIM)) return;
    setAtivo(true);
    let visto = false, fechou = false;
    try { visto = localStorage.getItem("pdc-retro-vista") === "1"; fechou = sessionStorage.getItem("pdc-retro-fechou") === "1"; } catch {}
    if (!visto && !fechou) { const t = setTimeout(() => setAberto(true), 900); return () => clearTimeout(t); }
  }, []);
  if (!ativo) return null;
  const ir = () => { try { localStorage.setItem("pdc-retro-vista", "1"); } catch {} location.href = "/retrospectiva"; };
  const fechar = () => { try { sessionStorage.setItem("pdc-retro-fechou", "1"); } catch {} setAberto(false); };
  return (
    <>
      <style>{CSS}</style>
      <button type="button" className="ar-pilula" onClick={ir}>🎁 Sua Retrospectiva 2026</button>
      {aberto && (
        <div className="ar-fundo" role="dialog" aria-modal="true" aria-label="Sua Retrospectiva 2026 chegou" onClick={fechar}>
          <div className="ar-caixa" onClick={(e) => e.stopPropagation()}>
            <div className="ar-luz" />
            <img src="/fotos/logo-panela-do-chef.png" alt="Panela do Chef" className="ar-logo" />
            <span className="ar-kicker">RETROSPECTIVA 2026</span>
            <h2>A sua retrospectiva<br />chegou ✨</h2>
            <p>Uma mensagem do Chef Kaio, o carinho de vocês, o pódio do ano… e um <b>presente</b> esperando por você 🎁</p>
            <button type="button" className="ar-cta" onClick={ir}>Ver minha retrospectiva</button>
            <button type="button" className="ar-depois" onClick={fechar}>Agora não</button>
          </div>
        </div>
      )}
    </>
  );
}

const CSS = `
.ar-pilula { position: fixed; z-index: 26; left: 50%; transform: translateX(-50%); top: calc(10px + env(safe-area-inset-top, 0px)); border: 0; cursor: pointer;
  padding: 9px 16px; border-radius: 999px; font: 800 13px var(--f-figtree, system-ui); color: #1d1305; letter-spacing: .01em;
  background: linear-gradient(145deg, #fff2c4, #e3b44f 55%, #b07a26); box-shadow: 0 8px 24px rgba(0,0,0,.45), 0 0 0 3px rgba(227,180,79,.25); animation: ar-pulso 2.4s ease-in-out infinite; }
.ar-fundo { position: fixed; inset: 0; z-index: 1200; display: grid; place-items: center; padding: 18px; background: rgba(5,3,2,.82); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); animation: ar-fade .3s ease both; }
.ar-caixa { position: relative; overflow: hidden; width: min(420px, 100%); text-align: center; color: #f3ece0; border-radius: 24px; padding: 28px 22px 20px;
  background: radial-gradient(ellipse 80% 50% at 50% 0%, rgba(255,200,120,.22), transparent 70%), repeating-linear-gradient(90deg, #0b0807 0 14px, #18120d 24px, #0a0706 38px), #070505;
  border: 1px solid rgba(227,180,79,.45); box-shadow: 0 30px 90px rgba(0,0,0,.8), 0 0 60px rgba(227,180,79,.18); animation: ar-sobe .55s cubic-bezier(.2,1.2,.3,1) both; }
.ar-luz { position: absolute; left: 50%; top: -40%; width: 160%; height: 120%; transform: translateX(-50%); pointer-events: none;
  background: conic-gradient(from 180deg at 50% 0%, transparent 162deg, rgba(255,220,160,.18) 180deg, transparent 198deg); filter: blur(6px); }
.ar-logo { position: relative; width: 150px; height: auto; margin: 0 auto 6px; display: block; }
.ar-kicker { position: relative; display: block; font: 800 11px var(--f-figtree, system-ui); letter-spacing: .32em; color: #e3b44f; }
.ar-caixa h2 { position: relative; margin: 8px 0 10px; font: italic 600 32px/1.08 Georgia, "Times New Roman", serif; color: #f6e2a4; }
.ar-caixa p { position: relative; margin: 0 0 18px; font-size: 15px; line-height: 1.45; opacity: .92; }
.ar-cta { position: relative; overflow: hidden; width: 100%; border: 0; cursor: pointer; border-radius: 999px; padding: 15px 20px; font: 800 16px var(--f-figtree, system-ui); color: #1d1305;
  background: linear-gradient(145deg, #fff2c4, #e3b44f 50%, #b07a26); box-shadow: 0 10px 30px rgba(227,180,79,.35); }
.ar-cta::after { content: ""; position: absolute; top: 0; bottom: 0; width: 40%; left: -60%; transform: skewX(-20deg); background: linear-gradient(90deg, transparent, rgba(255,255,255,.7), transparent); animation: ar-brilho 2.6s ease-in-out infinite; }
.ar-depois { margin-top: 10px; background: none; border: 0; color: #f3ece0; opacity: .7; font: 600 13px var(--f-figtree, system-ui); text-decoration: underline; cursor: pointer; }
@keyframes ar-fade { from { opacity: 0; } }
@keyframes ar-sobe { from { opacity: 0; transform: translateY(30px) scale(.96); } }
@keyframes ar-pulso { 0%,100% { transform: translateX(-50%) scale(1); } 50% { transform: translateX(-50%) scale(1.05); } }
@keyframes ar-brilho { 0% { left: -60%; } 60%,100% { left: 130%; } }
`;
