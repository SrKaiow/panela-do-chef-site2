"use client";

import { useEffect, useState } from "react";
import Retrospectiva, { RETRO_OK, type DadosRetro } from "./Retrospectiva";

/** Página /retrospectiva: quem ainda não viu assiste o vídeo inteiro; quem já viu pode pular. No fim, vai pedir no site. */
export default function RetrospectivaPagina(p: DadosRetro) {
  const [livre, setLivre] = useState<boolean | null>(null);
  useEffect(() => {
    let ok = false;
    try { ok = localStorage.getItem(RETRO_OK) === "1"; } catch {}
    setLivre(ok);
  }, []);
  if (livre === null) return <main className="rt"><div className="rt-veludo" /></main>;
  return <Retrospectiva {...p} livre={livre} onConcluir={() => { location.href = "/#cardapio"; }} />;
}
