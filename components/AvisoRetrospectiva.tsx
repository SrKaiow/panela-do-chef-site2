"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { RETRO_OK, type DadosRetro } from "./Retrospectiva";

const RetroOverlay = dynamic(() => import("./RetroOverlay"), { ssr: false });

/** Robôs (Google, prévias de link) não veem a retrospectiva: a página inicial continua normal para eles. */
const ROBO = /bot|crawl|spider|slurp|lighthouse|headless|facebookexternalhit|whatsapp|telegram|preview|embedly/i;

/**
 * Retrospectiva 2026 na entrada do site (campanha "lançada" no painel, dentro das datas):
 * quem ainda não viu neste aparelho assiste o vídeo inteiro e a sua retrospectiva antes de pedir;
 * depois fica só o botão "🎁 Sua Retrospectiva 2026" para ver de novo. ?previa-retro mostra do começo (?previa-retro=visto: como fica depois).
 */
export default function AvisoRetrospectiva() {
  const [dados, setDados] = useState<DadosRetro | null>(null);
  const [aberto, setAberto] = useState<null | "obrigatorio" | "rever">(null);
  const [aviso, setAviso] = useState(false);
  useEffect(() => {
    if (ROBO.test(navigator.userAgent)) return;
    const q = new URLSearchParams(location.search);
    const previa = q.has("previa-retro");
    // prévia: começa do zero (a não ser com ?previa-retro=visto, que mostra como fica para quem já viu)
    if (previa && q.get("previa-retro") !== "visto") { try { localStorage.removeItem(RETRO_OK); } catch {} }
    let vivo = true;
    fetch("/api/retrospectiva", { cache: "no-store" }).then((r) => r.json()).then((j) => {
      if (!vivo || !j?.ok || !j.dados) return;
      if (!previa && !(j.ativa && j.lancada)) return;
      setDados(j.dados);
      let ok = false;
      try { ok = localStorage.getItem(RETRO_OK) === "1"; } catch {}
      if (!ok) setAberto("obrigatorio");
    }).catch(() => {});
    return () => { vivo = false; };
  }, []);
  if (!dados) return null;
  const concluir = (codigo: string | null) => {
    setAberto(null);
    if (codigo) { setAviso(true); window.setTimeout(() => setAviso(false), 8000); }
    window.setTimeout(() => document.getElementById("cardapio")?.scrollIntoView({ behavior: "smooth", block: "start" }), 200);
  };
  return (
    <>
      <style>{CSS}</style>
      {!aberto && <button type="button" className="ar-pilula" onClick={() => setAberto("rever")}>🎁 Sua Retrospectiva 2026</button>}
      {aviso && <div className="ar-aviso" role="status">🎁 Presente confirmado! Ele entra sozinho no seu pedido.</div>}
      {aberto && <RetroOverlay {...dados} livre={aberto === "rever"} onFechar={() => setAberto(null)} onConcluir={concluir} />}
    </>
  );
}

const CSS = `
.ar-pilula { position: fixed; z-index: 26; left: 50%; transform: translateX(-50%); top: calc(10px + env(safe-area-inset-top, 0px)); border: 0; cursor: pointer;
  padding: 9px 16px; border-radius: 999px; font: 800 13px var(--f-figtree, system-ui); color: #1d1305; letter-spacing: .01em;
  background: linear-gradient(145deg, #fff2c4, #e3b44f 55%, #b07a26); box-shadow: 0 8px 24px rgba(0,0,0,.45), 0 0 0 3px rgba(227,180,79,.25); animation: ar-pulso 2.4s ease-in-out infinite; }
.ar-aviso { position: fixed; z-index: 1300; left: 50%; bottom: calc(18px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); width: max-content; max-width: calc(100vw - 28px);
  padding: 13px 18px; border-radius: 16px; font: 700 14px var(--f-figtree, system-ui); color: #10200f; text-align: center;
  background: linear-gradient(145deg, #e9ffe9, #9be3a8); box-shadow: 0 14px 40px rgba(0,0,0,.5); animation: ar-sobe .45s cubic-bezier(.2,1.2,.3,1) both; }
@keyframes ar-pulso { 0%,100% { transform: translateX(-50%) scale(1); } 50% { transform: translateX(-50%) scale(1.05); } }
@keyframes ar-sobe { from { opacity: 0; transform: translate(-50%, 24px); } }
`;
