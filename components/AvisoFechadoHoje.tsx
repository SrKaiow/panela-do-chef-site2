"use client";

import { useEffect, useState } from "react";
import type { AvisoFechado } from "@/lib/ajustes";

/**
 * Aviso grande na tela quando a cozinha fecha por um motivo especial (evento etc.).
 * Abre por cima do site ao entrar; depois de "Entendi" fica uma faixa fixa no topo até o aviso expirar.
 */
export default function AvisoFechadoHoje({ aviso }: { aviso: AvisoFechado }) {
  const [aberto, setAberto] = useState(true);
  const [valendo, setValendo] = useState(true);

  useEffect(() => {
    const t = setInterval(() => setValendo(Date.now() < new Date(aviso.ate).getTime()), 30_000);
    return () => clearInterval(t);
  }, [aviso.ate]);
  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [aberto]);

  if (!valendo) return null;
  if (!aberto) {
    return (
      <button type="button" className="aviso-hoje-faixa" onClick={() => setAberto(true)}>
        <span aria-hidden="true">⚠️</span> <strong>{aviso.titulo}</strong> <span>{aviso.texto}</span> <u>Agendar meu pedido</u>
      </button>
    );
  }
  return (
    <div className="aviso-hoje-fundo" role="alertdialog" aria-modal="true" aria-labelledby="aviso-hoje-titulo" aria-describedby="aviso-hoje-texto" onClick={(e) => e.target === e.currentTarget && setAberto(false)}>
      <div className="aviso-hoje-caixa">
        <span className="aviso-hoje-selo">⚠️ Atenção</span>
        <h2 id="aviso-hoje-titulo">{aviso.titulo}</h2>
        <p id="aviso-hoje-texto">{aviso.texto}</p>
        <p className="aviso-hoje-pergunta">Deseja agendar o seu pedido?</p>
        <a className="aviso-hoje-agendar" href="#cardapio" onClick={() => setAberto(false)} autoFocus>📅 Clique aqui para agendar</a>
        <button type="button" className="aviso-hoje-ok" onClick={() => setAberto(false)}>Fechar</button>
      </div>
    </div>
  );
}
