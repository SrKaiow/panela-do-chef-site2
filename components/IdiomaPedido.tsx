"use client";

import { useEffect } from "react";
import { CHAVE_IDIOMA } from "@/lib/natalEn";

/** Ceia feita em inglês: quem volta da Square (sem ?lang=en) continua vendo a página em inglês. */
export default function IdiomaPedido() {
  useEffect(() => {
    try {
      if (localStorage.getItem(CHAVE_IDIOMA) !== "en") return;
      const u = new URL(window.location.href);
      if (u.searchParams.get("lang")) return;
      u.searchParams.set("lang", "en");
      window.location.replace(u.toString());
    } catch { /* ok */ }
  }, []);
  return null;
}
