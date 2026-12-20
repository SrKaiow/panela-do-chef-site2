"use client";

import { useEffect, useState } from "react";
import Retrospectiva, { concluiu, type DadosRetro } from "./Retrospectiva";

/** Página /retrospectiva: o vídeo é inteiro para todo mundo (sem pular). No fim, vai pedir no site. */
export default function RetrospectivaPagina(p: DadosRetro) {
  const [livre, setLivre] = useState<boolean | null>(null);
  useEffect(() => { setLivre(concluiu()); }, []);
  if (livre === null) return <main className="rt"><div className="rt-veludo" /></main>;
  return <Retrospectiva {...p} livre={livre} onConcluir={() => { location.href = "/#cardapio"; }} />;
}
