"use client";

import { useEffect, useState } from "react";
import { lerMeusPedidos } from "@/lib/meusPedidos";

/** Faixa no topo: "Seu pedido #N está na cozinha · Acompanhar" (pedidos feitos neste aparelho, ainda não entregues). */
const ROTULO: Record<string, string> = {
  aguardando_pagamento: "aguardando o pagamento",
  novo: "foi recebido",
  confirmado: "foi aceito",
  preparando: "está sendo preparado 👨‍🍳",
  saiu: "saiu para entrega 🚗",
};

type Ativo = { token: string; numero: number; status: string; retirada: boolean };

export default function PedidoAndamento() {
  const [ativos, setAtivos] = useState<Ativo[]>([]);
  useEffect(() => {
    const meus = lerMeusPedidos();
    if (!meus.length) return;
    Promise.all(meus.map((m) => fetch(`/api/pedido/${m.token}/status`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => (d && ROTULO[d.status] ? { token: m.token, numero: m.numero, status: d.status, retirada: !!d.retirada } : null)).catch(() => null)))
      .then((l) => setAtivos(l.filter(Boolean) as Ativo[]));
  }, []);
  if (!ativos.length) return null;
  return (
    <div className="pedido-andamento" role="status">
      {ativos.map((a) => (
        <a key={a.token} href={`/pedido/${a.token}`}>
          <span className="pa-ponto" aria-hidden="true" />
          <span><strong>Seu pedido #{a.numero}</strong> {a.retirada && a.status === "saiu" ? "está pronto para retirar 🛍️" : ROTULO[a.status]}</span>
          <span className="pa-ver">Acompanhar →</span>
        </a>
      ))}
    </div>
  );
}
