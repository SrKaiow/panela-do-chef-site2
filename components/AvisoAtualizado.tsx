"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Quem está com o site aberto: se o cardápio mudar (preço, item, esgotado), aparece um aviso
 * para recarregar e ver o que vale agora. Confere a cada 45 s e quando a pessoa volta para a aba.
 */
export default function AvisoAtualizado({ en = false }: { en?: boolean }) {
  const primeira = useRef<string | null>(null);
  const [mudou, setMudou] = useState(false);
  useEffect(() => {
    let vivo = true;
    const ver = async () => {
      try {
        const { v } = await fetch("/api/cardapio/versao", { cache: "no-store" }).then((r) => r.json());
        if (!vivo || !v) return;
        if (primeira.current == null) primeira.current = v;
        else if (v !== primeira.current) setMudou(true);
      } catch { /* sem internet: tenta de novo depois */ }
    };
    ver();
    const t = setInterval(ver, 45_000);
    const aoVoltar = () => { if (!document.hidden) ver(); };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => { vivo = false; clearInterval(t); document.removeEventListener("visibilitychange", aoVoltar); };
  }, []);
  if (!mudou) return null;
  return (
    <button type="button" className="aviso-atualizado" onClick={() => location.reload()}>
      🔄 <strong>{en ? "The menu has just been updated." : "Atualizamos o cardápio agora há pouco."}</strong>{" "}
      {en ? "Tap here to reload and see the latest items and prices." : "Toque aqui para recarregar e ver os itens e preços atualizados."}
    </button>
  );
}
