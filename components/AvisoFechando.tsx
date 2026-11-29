"use client";

import { useEffect, useState } from "react";
import { emLondres, instanteLondres } from "@/lib/horario";

/**
 * Faltando 10 min para a cozinha fechar: faixa no topo com contagem regressiva e um bonequinho desesperado.
 * Fica por cima de tudo (até do carrinho), para quem está fechando o pedido ver.
 */
const AVISAR_MIN = 10;

function fechamento(fechaAs: string) {
  const agora = new Date();
  const l = emLondres(agora);
  const [h, m] = fechaAs.split(":").map(Number);
  let fim = instanteLondres(l.ano, l.mes, l.dia, h * 60 + (m || 0)).getTime();
  // Fecha depois da meia-noite (ex.: 00:30): é amanhã.
  if (fim < agora.getTime() - 12 * 3600_000) fim += 24 * 3600_000;
  return fim;
}

export default function AvisoFechando({ aberto, fechaAs }: { aberto: boolean; fechaAs: string | null }) {
  const [resta, setResta] = useState<number | null>(null);
  useEffect(() => {
    if (!aberto || !fechaAs) { setResta(null); return; }
    const fim = fechamento(fechaAs);
    const tic = () => setResta(Math.floor((fim - Date.now()) / 1000));
    tic();
    const t = setInterval(tic, 1000);
    return () => clearInterval(t);
  }, [aberto, fechaAs]);

  if (resta == null || resta <= 0 || resta > AVISAR_MIN * 60) return null;
  const mm = String(Math.floor(resta / 60)).padStart(2, "0");
  const ss = String(resta % 60).padStart(2, "0");
  const ultimos = resta <= 180;
  return (
    <div className={"aviso-fechando" + (ultimos ? " ultimos" : "")} role="timer" aria-live="off" aria-label={`A cozinha fecha em ${mm} minutos e ${ss} segundos`}>
      <img className="af-boneco" src={ultimos ? "/fotos/chef-desesperado-2.jpg" : "/fotos/chef-desesperado.jpg"} alt="" aria-hidden="true" />
      <span className="af-texto">
        <strong>{ultimos ? "Últimos minutos! Finaliza rapidinho!" : "Corre! A cozinha está fechando!"}</strong>
        <small>Faça seu pedido antes do relógio zerar</small>
      </span>
      <span className="af-relogio num">{mm}:{ss}</span>
    </div>
  );
}
