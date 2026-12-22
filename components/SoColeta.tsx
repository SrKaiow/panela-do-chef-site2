"use client";

import { useEffect, useState } from "react";

/**
 * Dia "só coleta": aviso grande por cima do site ao entrar (precisa tocar em "Entendi")
 * e depois uma faixa fixa no topo.
 */
export default function SoColeta({ fechaAs }: { fechaAs?: string | null }) {
  const [aberto, setAberto] = useState(true);
  useEffect(() => {
    if (!aberto) return;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [aberto]);

  return (
    <>
      <button type="button" className="so-coleta-faixa" onClick={() => setAberto(true)}>
        <strong>🛍️ Estamos funcionando{fechaAs ? ` até as ${fechaAs}` : ""}! Hoje somente coleta</strong>
        <span>Delivery desligado hoje · peça pelo site e retire na porta · Epsom, KT17 1JW</span>
      </button>
      {aberto && (
        <div className="aviso-hoje-fundo" role="alertdialog" aria-modal="true" aria-labelledby="so-coleta-titulo">
          <div className="aviso-hoje-caixa">
            <span className="aviso-hoje-selo">⚠️ Atenção</span>
            <h2 id="so-coleta-titulo">Hoje somente COLETA</h2>
            <p>{fechaAs ? <>A cozinha está aberta hoje <strong>até as {fechaAs}</strong>, mas </> : "Hoje "}<strong>não temos delivery</strong>. Nenhum entregador vai até a sua casa.</p>
            <p>Faça o pedido pelo site e <strong>venha buscar na porta</strong> da Panela do Chef:<br /><strong>Epsom, KT17 1JW</strong></p>
            <p className="aviso-hoje-pergunta">Pagamento com cartão no site ou na hora da coleta.</p>
            <a className="aviso-hoje-agendar" href="#cardapio" onClick={() => setAberto(false)} autoFocus>✅ Entendi, eu vou buscar</a>
            <a className="aviso-hoje-ok" href="https://www.google.com/maps/search/?api=1&query=KT17+1JW" target="_blank" rel="noopener">📍 Ver onde fica</a>
          </div>
        </div>
      )}
    </>
  );
}
