"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { concluiu, marcarConcluido, zerarRetro, type DadosRetro } from "./Retrospectiva";

const RetroOverlay = dynamic(() => import("./RetroOverlay"), { ssr: false });

/** Robôs (Google, prévias de link) não veem a retrospectiva: a página inicial continua normal para eles. */
const ROBO = /bot|crawl|spider|slurp|lighthouse|headless|facebookexternalhit|whatsapp|telegram|preview|embedly/i;

/**
 * Retrospectiva 2026 só no topo do site (campanha "lançada" no painel, dentro das datas): um cartão
 * "🎁 Sua Retrospectiva 2026" que abre a retrospectiva quando a pessoa toca. Não abre mais sozinha na tela inteira.
 * ?previa-retro abre direto, do começo, como cliente novo (?previa-retro=visto: como fica para quem já viu).
 */
export default function AvisoRetrospectiva() {
  const [dados, setDados] = useState<DadosRetro | null>(null);
  const [aberto, setAberto] = useState(false);
  const [jaViu, setJaViu] = useState(false);
  const [aviso, setAviso] = useState(false);
  useEffect(() => {
    if (ROBO.test(navigator.userAgent)) return;
    const q = new URLSearchParams(location.search);
    const previa = q.has("previa-retro");
    // prévia: começa do zero (a não ser com ?previa-retro=visto, que mostra como fica para quem já viu)
    if (previa) { if (q.get("previa-retro") === "visto") marcarConcluido(); else zerarRetro(); }
    let vivo = true;
    fetch("/api/retrospectiva", { cache: "no-store" }).then((r) => r.json()).then((j) => {
      if (!vivo || !j?.ok || !j.dados) return;
      if (!previa && !(j.ativa && j.lancada)) return;
      setDados(j.dados);
      if (concluiu()) marcarConcluido(); // (quem já tinha o código guardado antes desta versão)
      setJaViu(concluiu());
      if (previa && q.get("previa-retro") !== "visto") setAberto(true);
    }).catch(() => {});
    return () => { vivo = false; };
  }, []);
  if (!dados) return null;
  const concluir = (codigo: string | null) => {
    setAberto(false);
    setJaViu(concluiu());
    if (codigo) { setAviso(true); window.setTimeout(() => setAviso(false), 8000); }
    window.setTimeout(() => document.getElementById("cardapio")?.scrollIntoView({ behavior: "smooth", block: "start" }), 200);
  };
  return (
    <>
      <style>{CSS}</style>
      {!aberto && (
        <button type="button" className={`ar-card${jaViu ? "" : " novo"}`} onClick={() => setAberto(true)}>
          <span className="ar-card-ic" aria-hidden="true"><i>🎁</i></span>
          <span className="ar-card-txt">
            <b>Sua Retrospectiva 2026</b>
            <small>{jaViu ? "Reveja o vídeo do Chef e o seu presente" : "Já pediu pelo site? Veja e pegue o seu presente"}</small>
          </span>
          <span className="ar-card-ver">{jaViu ? "Ver ›" : "Ver agora ›"}</span>
        </button>
      )}
      {aviso && <div className="ar-aviso" role="status">🎁 Presente confirmado! Ele entra sozinho no seu pedido.</div>}
      {aberto && <RetroOverlay {...dados} livre={jaViu} onConcluir={concluir} />}
    </>
  );
}

const CSS = `
.ar-card { position: relative; display: flex; align-items: center; gap: 12px; width: 100%; border: 0; cursor: pointer; text-align: left; padding: 12px max(16px, calc((100vw - 1180px) / 2 + 20px));
  color: #f3ece0; font: 500 14px var(--f-figtree, system-ui); border-bottom: 2px solid #d9b26a;
  background: radial-gradient(ellipse 60% 140% at 30% 50%, rgba(255,200,120,.16), transparent 70%), repeating-linear-gradient(90deg, #0b0807 0 14px, #18120d 24px, #0a0706 38px), #070505; }
.ar-card-ic { font-size: 26px; line-height: 1; filter: drop-shadow(0 4px 10px rgba(0,0,0,.5)); }
.ar-card-ic i { display: inline-block; font-style: normal; }
.ar-card.novo .ar-card-ic i { animation: ar-pula 1.6s ease-in-out infinite; }
.ar-card.novo .ar-card-ver { animation: ar-pulso 1.8s ease-in-out infinite; }
@keyframes ar-pula { 0%, 100% { transform: translateY(0) rotate(-6deg); } 50% { transform: translateY(-4px) rotate(6deg); } }
@keyframes ar-pulso { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.06); } }
.ar-card-txt { display: grid; gap: 1px; flex: 1; min-width: 0; }
.ar-card-txt b { font-weight: 800; font-size: 15px; color: #f6e2a4; letter-spacing: .01em; }
.ar-card-txt small { font-size: 12.5px; opacity: .85; }
.ar-card-ver { flex: none; padding: 8px 14px; border-radius: 999px; font-weight: 800; font-size: 13px; color: #1d1305; background: linear-gradient(145deg, #fff2c4, #e3b44f 55%, #b07a26); box-shadow: 0 6px 18px rgba(0,0,0,.4); }
.ar-aviso { position: fixed; z-index: 1300; left: 50%; bottom: calc(18px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); width: max-content; max-width: calc(100vw - 28px);
  padding: 13px 18px; border-radius: 16px; font: 700 14px var(--f-figtree, system-ui); color: #10200f; text-align: center;
  background: linear-gradient(145deg, #e9ffe9, #9be3a8); box-shadow: 0 14px 40px rgba(0,0,0,.5); animation: ar-sobe .45s cubic-bezier(.2,1.2,.3,1) both; }
@keyframes ar-sobe { from { opacity: 0; transform: translate(-50%, 24px); } }
`;
