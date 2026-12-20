"use client";

import { useEffect, useState } from "react";
import Retrospectiva, { concluiu, viuVideo, type DadosRetro } from "./Retrospectiva";

/** Página /retrospectiva: quem ainda não viu assiste o vídeo inteiro; quem já assistiu o vídeo pode pular. No fim, vai pedir no site. */
export default function RetrospectivaPagina(p: DadosRetro) {
  const [modo, setModo] = useState<{ livre: boolean; viuVideo: boolean } | null>(null);
  useEffect(() => { setModo({ livre: concluiu(), viuVideo: viuVideo() }); }, []);
  if (!modo) return <main className="rt"><div className="rt-veludo" /></main>;
  return <Retrospectiva {...p} livre={modo.livre} viuVideo={modo.viuVideo} onConcluir={() => { location.href = "/#cardapio"; }} />;
}
