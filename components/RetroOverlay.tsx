"use client";

import "@/app/retrospectiva/retro.css";
import Retrospectiva, { type ControleRetro, type DadosRetro } from "./Retrospectiva";

/** A Retrospectiva por cima da página inicial (carregada só quando precisa abrir). */
export default function RetroOverlay(p: DadosRetro & ControleRetro) {
  return <Retrospectiva {...p} />;
}
