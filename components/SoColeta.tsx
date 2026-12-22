"use client";

import { useEffect, useState } from "react";

/**
 * Dia "só coleta": aviso grande por cima do site ao entrar (precisa tocar em "Entendi")
 * e depois uma faixa fixa no topo.
 */
/** `fechaAs`: aberta agora até essa hora. `abre`: fechada agora; próxima abertura (só coleta). */
export default function SoColeta({ fechaAs, abre }: { fechaAs?: string | null; abre?: { quando: string; hora: string } | null }) {
  const titulo = fechaAs || abre?.quando === "hoje" ? "Hoje somente COLETA" : abre?.quando === "amanhã" ? "Amanhã somente COLETA" : "Somente COLETA";
  const [aberto, setAberto] = useState(true);
  useEffect(() => {
    if (!aberto) return;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [aberto]);

  return (
    <>
      <button type="button" className="so-coleta-faixa" onClick={() => setAberto(true)}>
        <strong>{fechaAs ? `🛍️ Estamos funcionando até as ${fechaAs}! Hoje somente coleta` : abre ? `🛍️ Abrimos ${abre.quando} às ${abre.hora}, somente para coleta` : "🛍️ Estamos funcionando! Hoje somente coleta"}</strong>
        <span>Delivery desligado · peça pelo site e retire na porta · Epsom, KT17 1JW</span>
      </button>
      {aberto && (
        <div className="aviso-hoje-fundo" role="alertdialog" aria-modal="true" aria-labelledby="so-coleta-titulo">
          <div className="aviso-hoje-caixa">
            <span className="aviso-hoje-selo">⚠️ Atenção</span>
            <h2 id="so-coleta-titulo">{titulo}</h2>
            <p>{fechaAs ? <>A cozinha está aberta hoje <strong>até as {fechaAs}</strong>, mas </> : abre ? <>A cozinha abre <strong>{abre.quando} às {abre.hora}</strong>, só para coleta: </> : "Hoje "}<strong>não temos delivery</strong>. Nenhum entregador vai até a sua casa.</p>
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
