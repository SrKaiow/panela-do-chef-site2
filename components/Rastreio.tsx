"use client";
import { quandoEn } from "@/lib/natalEn";

import { conferirVersao } from "@/lib/versao";
import { useEffect, useRef, useState } from "react";
import Mapa from "./Mapa";
import Avaliar from "./Avaliar";
import type { AoVivo } from "@/lib/rastreio";
import { rotuloAgendado } from "@/lib/horario";

type Status = AoVivo["status"];

const hora = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }) : "");
/** Distância em milhas (jardas quando está bem perto). */
const km = (m: number) => {
  const milhas = m / 1609.344;
  return milhas < 0.25 ? `${Math.round(m * 1.0936)} yd` : `${milhas.toFixed(1)} mi`;
};
const ORDEM: Status[] = ["novo", "confirmado", "preparando", "saiu", "entregue"];

/** Mensagem grande do topo: o que está acontecendo agora com o pedido. */
function manchete(ao: AoVivo, en = false): { titulo: string; texto: string } {
  const r = mancheteBase(ao);
  if (!en) return r;
  const ag = ao.agendadoPara ? quandoEn(ao.agendadoPara) : "";
  if (ao.status === "novo" && r.titulo === "Pedido reservado!") return { titulo: "Order booked!", texto: `We'll keep it safe and the kitchen will prepare it for delivery on ${ag}.` };
  if (ao.status === "confirmado" && /Reserva/.test(r.texto)) return { titulo: "Order accepted!", texto: `Booking confirmed for ${ag}.` };
  if (ao.status === "saiu" && ao.saiuEm && !ao.naFila) return { titulo: "Out for delivery", texto: `Left the kitchen at ${hora(ao.saiuEm)}. Follow the car on the map.` };
  return { titulo: EN[r.titulo] ?? r.titulo, texto: EN[r.texto] ?? r.texto };
}
function mancheteBase(ao: AoVivo): { titulo: string; texto: string } {
  if (ao.retirada) {
    const ag = ao.agendadoPara && new Date(ao.agendadoPara).getTime() > Date.now() + 30 * 60000;
    if (ao.status === "novo") return ag ? { titulo: "Pedido reservado!", texto: `A cozinha deixa pronto para você coletar ${rotuloAgendado(ao.agendadoPara!)}.` } : { titulo: "Pedido enviado para a cozinha", texto: "Aguardando o Chef aceitar. Leva só um instante." };
    if (ao.status === "confirmado") return { titulo: "Pedido aceito!", texto: ag ? `Fica pronto para coletar ${rotuloAgendado(ao.agendadoPara!)}.` : "O Chef aceitou o seu pedido. Já já a cozinha começa." };
    if (ao.status === "preparando") return { titulo: "A cozinha começou o seu pedido", texto: "Tá na panela! Assim que ficar pronto, você recebe o aviso para vir buscar." };
    if (ao.status === "saiu") return { titulo: "Pronto! Pode vir buscar", texto: "Seu pedido está pronto e esperando por você na porta." };
    if (ao.status === "entregue") return { titulo: "Pedido retirado", texto: "Bom apetite! Obrigado por pedir na Panela do Chef." };
  }
  const agendado = ao.agendadoPara && new Date(ao.agendadoPara).getTime() > Date.now() + 30 * 60000;
  switch (ao.status) {
    case "novo":
      return agendado
        ? { titulo: "Pedido reservado!", texto: `Ele fica guardado e a cozinha prepara para entregar ${rotuloAgendado(ao.agendadoPara!)}.` }
        : { titulo: "Pedido enviado para a cozinha", texto: "Aguardando o Chef aceitar. Leva só um instante." };
    case "confirmado":
      return agendado
        ? { titulo: "Pedido aceito!", texto: `Reserva confirmada para ${rotuloAgendado(ao.agendadoPara!)}.` }
        : { titulo: "Pedido aceito!", texto: "O Chef aceitou o seu pedido. Já já a cozinha começa." };
    case "preparando":
      return { titulo: "A cozinha começou o seu pedido agora", texto: "Tá na panela! Assim que ficar pronto, sai para entrega." };
    case "saiu":
      if (ao.naFila) return { titulo: "Seu pedido está no carro", texto: "O entregador está fazendo outras entregas antes da sua. Quando ele vier até você, o carro aparece no mapa com o tempo de chegada." };
      return { titulo: "Saiu para entrega", texto: ao.saiuEm ? `Saiu da cozinha às ${hora(ao.saiuEm)}. Acompanhe o carro no mapa.` : "O entregador está a caminho." };
    case "entregue":
      return { titulo: "Pedido entregue", texto: "Bom apetite! Obrigado por pedir na Panela do Chef." };
    default:
      return { titulo: "", texto: "" };
  }
}

const EN: Record<string, string> = {"Pedido reservado!": "Order booked!", "Pedido enviado para a cozinha": "Order sent to the kitchen", "Aguardando o Chef aceitar. Leva só um instante.": "Waiting for the Chef to accept. It only takes a moment.", "Pedido aceito!": "Order accepted!", "O Chef aceitou o seu pedido. Já já a cozinha começa.": "The Chef has accepted your order. The kitchen will start shortly.", "A cozinha começou o seu pedido agora": "The kitchen has started your order", "Tá na panela! Assim que ficar pronto, sai para entrega.": "It's cooking! As soon as it's ready, it goes out for delivery.", "Seu pedido está no carro": "Your order is in the car", "O entregador está fazendo outras entregas antes da sua. Quando ele vier até você, o carro aparece no mapa com o tempo de chegada.": "The driver is making other deliveries before yours. When he heads to you, the car shows on the map with the arrival time.", "Saiu para entrega": "Out for delivery", "O entregador está a caminho.": "The driver is on the way.", "Pedido entregue": "Order delivered", "Bom apetite! Obrigado por pedir na Panela do Chef.": "Enjoy your meal! Thank you for ordering from Panela do Chef.", "Pedido enviado": "Order sent", "A cozinha começou": "Kitchen started", "Pronto para coletar": "Ready to collect", "Retirado": "Collected", "Entregue": "Delivered", "Seu pedido está chegando!": "Your order is arriving!", "Falta mais ou menos 1 minuto. Já pode ir até a porta!": "About 1 minute away. Head to the door!", "Ok, estou indo": "OK, on my way", "🔔 Alarme ligado": "🔔 Alert on", "Quer saber a hora de ir para a porta?": "Want to know when to go to the door?", "Ligue o alarme: quando o entregador estiver a 1 minuto, o celular toca e vibra sozinho.": "Turn on the alert: when the driver is 1 minute away, your phone rings and vibrates.", "🔔 Ligar alarme de chegada": "🔔 Turn on arrival alert", "Seu pedido está na porta em ~1 minuto!": "Your order will be at your door in ~1 minute!", "Pode ir até a porta.": "You can head to the door.", "Entrega marcada": "Delivery booked", "Chega em": "Arrives in", "Me avise aqui também quando estiver chegando": "Notify me here too when it's arriving", "Você também recebe um aviso no WhatsApp quando faltar cerca de 1 minuto.": "You'll also get a WhatsApp message when it's about 1 minute away.", "Me avise quando o pedido mudar de etapa": "Notify me when my order status changes", "Como estava? Avalie seu pedido": "How was it? Review your order", "O entregador está a caminho": "The driver is on the way", "O entregador está terminando outra entrega. Você é um dos próximos.": "The driver is finishing another delivery. You're one of the next.", "Aguardando a localização do entregador...": "Waiting for the driver's location...", "Seu pedido já está na fila da cozinha. O Chef prepara tudo na hora, na ordem de chegada.": "Your order is in the kitchen queue. The Chef cooks everything fresh, in order.", "pedidos na sua frente na cozinha": "orders ahead of yours in the kitchen"};

const NOME_IMPREVISTO: Record<string, string> = { transito: "Muito trânsito no caminho", acidente: "Acidente no caminho", obras: "Obras / desvio no caminho" };
const ICONE_IMPREVISTO: Record<string, string> = { transito: "🚦", acidente: "💥", obras: "🚧" };

export default function Rastreio({ token, inicial, nome, jaAvaliado, en = false }: { token: string; inicial: AoVivo; nome: string; jaAvaliado: boolean; en?: boolean }) {
  const x = (s: string) => (en ? EN[s] ?? s : s);
  const [ao, setAo] = useState<AoVivo>(inicial);
  const [notificar, setNotificar] = useState(false);
  const [podeNotificar, setPodeNotificar] = useState(false);
  const [, tique] = useState(0);
  const avisou = useRef(inicial.chegando);
  // Alarme de "pronto para coletar" (só na coleta): toca, vibra e mostra aviso na tela.
  const [alarmeLigado, setAlarmeLigado] = useState(false);
  /** true: vai tocar mesmo com a tela bloqueada; false: só com a página aberta. */
  const [pushOk, setPushOk] = useState<boolean | null>(null);
  const [tocando, setTocando] = useState(false);
  /** Qual alarme: pronto para coletar ou entregador chegando. */
  const [motivoAlarme, setMotivoAlarme] = useState<"pronto" | "chegando">("pronto");
  const audioRef = useRef<AudioContext | null>(null);
  const statusAnterior = useRef(inicial.status);

  useEffect(() => {
    try { localStorage.removeItem("panela-carrinho-v1"); } catch {}
    setPodeNotificar("Notification" in window);
    const t = setInterval(() => tique((n) => n + 1), 30000); // atualiza "chega em X min"
    return () => clearInterval(t);
  }, []);

  const final = ao.status === "entregue" || ao.status === "cancelado" || ao.status === "aguardando_pagamento";

  useEffect(() => {
    if (final) return;
    let vivo = true;
    async function buscar() {
      try {
        const r = await fetch(`/api/pedido/${token}/status`, { cache: "no-store", signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(8000) : undefined });
        if (r.ok) conferirVersao(r);
        if (r.ok && vivo) setAo(await r.json());
      } catch {}
    }
    // A caminho: a cada 4 s, para o carro andar no mapa. Coleta: a cada 5 s, para o alarme tocar na hora. Antes disso: a cada 8 s.
    const t = setInterval(buscar, ao.status === "saiu" ? 4000 : ao.retirada ? 5000 : 8000);
    const voltou = () => { if (document.visibilityState === "visible") buscar(); };
    document.addEventListener("visibilitychange", voltou);
    return () => { vivo = false; clearInterval(t); document.removeEventListener("visibilitychange", voltou); };
  }, [token, ao.status, final]);

  // Mudou de etapa: vibra de leve e, se o cliente deixou, mostra notificação.
  useEffect(() => {
    if (statusAnterior.current === ao.status) return;
    statusAnterior.current = ao.status;
    if (ao.retirada && ao.status === "saiu") {
      setMotivoAlarme("pronto");
      setTocando(true);
      try {
        if (Notification.permission === "granted")
          new Notification("Pedido pronto para coletar!", { body: "O Chef já está indo até a porta com o seu pedido.", tag: "pronto-" + token, requireInteraction: true } as NotificationOptions);
      } catch {}
      return;
    }
    const m0 = manchete(ao, en);
  const m = ao.quasePronto && ao.status === "preparando" && !ao.retirada
    ? { titulo: en ? "Finishing your order" : "Finalizando o seu pedido", texto: en ? "It's taking a few extra minutes in the kitchen. As soon as it leaves, this page shows the driver on the way and you get a WhatsApp message." : "Está levando uns minutinhos a mais na cozinha. Assim que sair, esta página mostra o entregador a caminho e você recebe um aviso no WhatsApp." }
    : m0;
    try { navigator.vibrate?.(200); } catch {}
    try {
      if (notificar && Notification.permission === "granted") new Notification(m.titulo, { body: m.texto });
    } catch {}
  }, [ao, notificar]);

  useEffect(() => {
    if (ao.chegando && !avisou.current && ao.status === "saiu") {
      avisou.current = true;
      // O GPS do entregador chegou perto: toca o alarme e mostra o aviso em tela cheia (sem o entregador mandar nada).
      setMotivoAlarme("chegando");
      setTocando(true);
      try {
        if (Notification.permission === "granted") {
          new Notification("Seu pedido está chegando!", { body: "Falta mais ou menos 1 minuto. Já pode ir até a porta.", tag: "chegando-" + token, requireInteraction: true } as NotificationOptions);
        }
      } catch {}
    }
  }, [ao.chegando, ao.status, notificar]);

  // Toca o alarme (bipes fortes) e vibra sem parar até o cliente tocar em "Ok" (no máximo 2 minutos).
  useEffect(() => {
    if (!tocando) return;
    const titulo = document.title;
    let n = 0;
    const tocar = () => {
      n++;
      try { navigator.vibrate?.([500, 200, 500, 200, 500]); } catch {}
      document.title = n % 2 ? "🔔 PEDIDO PRONTO!" : titulo;
      const ctx = audioRef.current ?? (() => { try { return (audioRef.current = new AudioContext()); } catch { return null; } })();
      if (!ctx) return;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      [0, 0.28, 0.56].forEach((d, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "square";
        o.frequency.value = i === 2 ? 1320 : 990;
        const t0 = ctx.currentTime + d;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.6, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
        o.connect(g).connect(ctx.destination);
        o.start(t0);
        o.stop(t0 + 0.24);
      });
    };
    tocar();
    const t = setInterval(tocar, 1500);
    const fim = setTimeout(() => setTocando(false), 120000);
    return () => { clearInterval(t); clearTimeout(fim); document.title = titulo; try { navigator.vibrate?.(0); } catch {} };
  }, [tocando]);

  /** Precisa de um toque do cliente: libera o som no celular (regra do iPhone/Android) e pede para mostrar notificação. */
  async function ligarAlarme() {
    try {
      const ctx = audioRef.current ?? new AudioContext();
      audioRef.current = ctx;
      await ctx.resume();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.26);
    } catch {}
    try { navigator.vibrate?.(150); } catch {}
    setAlarmeLigado(true);
    try {
      if ("Notification" in window && Notification.permission === "default") {
        const p = await Notification.requestPermission();
        setNotificar(p === "granted");
      }
    } catch {}
    // Notificação com a tela bloqueada (Web Push): Android/Chrome e iPhone com o site na tela de início.
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || Notification.permission !== "granted") {
        setPushOk(false);
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const { chave } = await (await fetch("/api/push/chave")).json();
      const bin = atob(chave.replace(/-/g, "+").replace(/_/g, "/"));
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(bin, (c) => c.charCodeAt(0)) }));
      const r = await fetch(`/api/pedido/${token}/push`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
      setPushOk(r.ok);
    } catch (e) {
      console.error("[push]", e);
      setPushOk(false);
    }
  }

  async function pedirNotificacao() {
    try {
      const p = await Notification.requestPermission();
      setNotificar(p === "granted");
    } catch {}
  }

  if (ao.status === "cancelado" || ao.status === "aguardando_pagamento") return null;

  const atual = ORDEM.indexOf(ao.status);
  const m = manchete(ao);
  /** Quantas entregas o carro faz antes desta ("N stops away"). */
  const faltam = ao.parada != null ? ao.parada - 1 : null;
  const minutosPrevisao = ao.previsao ? Math.max(1, Math.round((new Date(ao.previsao).getTime() - Date.now()) / 60000)) : null;
  const etapas: { id: Status; nome: string; em: string | null }[] = [
    { id: "novo", nome: x("Pedido enviado"), em: ao.criadoEm },
    { id: "confirmado", nome: en ? "Order accepted" : "Pedido aceito", em: ao.aceitoEm },
    { id: "preparando", nome: x("A cozinha começou"), em: ao.preparoEm },
    { id: "saiu", nome: x(ao.retirada ? "Pronto para coletar" : "Saiu para entrega"), em: ao.saiuEm },
    { id: "entregue", nome: x(ao.retirada ? "Retirado" : "Entregue"), em: ao.entregueEm },
  ];

  return (
    <section className="rastreio" aria-label={en ? "Track your order" : "Acompanhe seu pedido"}>
      {tocando && (
        <div className="alarme-pronto" role="alertdialog" aria-labelledby="alarme-titulo">
          <div className="alarme-caixa">
            <span className="alarme-sino" aria-hidden="true">🔔</span>
            {motivoAlarme === "chegando" ? (
              <>
                <h2 id="alarme-titulo">{x("Seu pedido está chegando!")}</h2>
                <p>{x("Falta mais ou menos 1 minuto. Já pode ir até a porta!")}</p>
                <button type="button" className="principal" onClick={() => setTocando(false)}><span>{x("Ok, estou indo")}</span></button>
              </>
            ) : (
              <>
                <h2 id="alarme-titulo">Pedido pronto para coletar!</h2>
                <p>O Chef já está indo até a porta com o seu pedido. Pode encostar!</p>
                <button type="button" className="principal" onClick={() => setTocando(false)}><span>Ok, estou aqui</span></button>
              </>
            )}
          </div>
        </div>
      )}

      {((ao.retirada && ["novo", "confirmado", "preparando"].includes(ao.status)) || (!ao.retirada && ["novo", "confirmado", "preparando", "saiu"].includes(ao.status) && !ao.chegando)) && (
        <div className={"alarme-ligar" + (alarmeLigado ? " ligado" : "")}>
          {alarmeLigado ? (
            <>
              <strong>{x("🔔 Alarme ligado")}</strong>
              {pushOk ? (
                <span>{en ? "You can lock your phone or leave this page: when the driver is 1 minute away, you'll get a notification." : <>Pode bloquear o celular ou sair desta página: {ao.retirada ? "quando ficar pronto" : "quando o entregador estiver a 1 minuto"}, chega uma notificação no seu celular.</>}</span>
              ) : (
                <span>{en ? "Keep this page open with the volume up: when the driver is 1 minute away, your phone rings and vibrates." : <>Deixe esta página aberta e o volume ligado: {ao.retirada ? "quando ficar pronto" : "quando o entregador estiver a 1 minuto"}, o celular toca e vibra.</>}</span>
              )}
              {pushOk === false && /iPhone|iPad/i.test(navigator.userAgent) && !(window.navigator as any).standalone && (
                <span className="dica">No iPhone, para avisar com a tela bloqueada: toque em <strong>Compartilhar</strong> → <strong>Adicionar à Tela de Início</strong>, abra a Panela do Chef pelo ícone e ligue o alarme de novo.</span>
              )}
            </>
          ) : ao.retirada ? (
            <>
              <strong>Vai esperar aqui fora?</strong>
              <span>Ligue o alarme: quando o pedido ficar pronto, o celular toca e vibra na hora.</span>
              <button type="button" className="principal" onClick={ligarAlarme}><span>🔔 Ligar alarme de pronto</span></button>
            </>
          ) : (
            <>
              <strong>{x("Quer saber a hora de ir para a porta?")}</strong>
              <span>{x("Ligue o alarme: quando o entregador estiver a 1 minuto, o celular toca e vibra sozinho.")}</span>
              <button type="button" className="principal" onClick={ligarAlarme}><span>{x("🔔 Ligar alarme de chegada")}</span></button>
            </>
          )}
        </div>
      )}
      {ao.status === "saiu" && ao.chegando && (
        <div className="chegando" role="alert">
          <strong>{x("Seu pedido está na porta em ~1 minuto!")}</strong>
          <span>{x("Pode ir até a porta.")}</span>
        </div>
      )}

      {ao.status === "saiu" && ao.imprevisto && (
        <div className="imprevisto-cliente" role="status">
          <strong>
            {ICONE_IMPREVISTO[ao.imprevisto.motivo] ?? "⚠️"} Atrasou ~{ao.imprevisto.minutos} min · {NOME_IMPREVISTO[ao.imprevisto.motivo] ?? "Imprevisto no caminho"}
          </strong>
          <span>
            O entregador avisou às {hora(ao.imprevisto.em)}.{ao.imprevisto.lat != null ? " O ponto vermelho no mapa mostra onde está o problema." : ""} Desculpe a demora, já já chega!
          </span>
        </div>
      )}

      <div className={`manchete etapa-${ao.status}`} aria-live="polite">
        <div>
          <h2>{m.titulo}</h2>
          <p>{m.texto}</p>
        </div>
        {ao.quasePronto && !ao.retirada ? (
          <div className="previsao">
            <span>{en ? "Almost ready" : "Quase pronto"}</span>
            <strong>{en ? "Leaving soon" : "Saindo já já"}</strong>
            <span>{en ? "this page updates when it leaves" : "a página avisa quando sair"}</span>
          </div>
        ) : ao.status !== "entregue" && minutosPrevisao != null && (
          minutosPrevisao > 90 ? (
            <div className="previsao">
              <span>{x(ao.retirada ? "Coleta marcada" : "Entrega marcada")}</span>
              <strong className="num">{hora(ao.previsao)}</strong>
              <span>{en ? new Date(ao.previsao!).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "Europe/London" }) : rotuloAgendado(ao.previsao!).split(" às ")[0]}</span>
            </div>
          ) : (
            <div className="previsao">
              <span>{ao.retirada ? (en ? "Estimated time" : "Tempo estimado") : x("Chega em")}</span>
              <strong className="num">~{minutosPrevisao} min</strong>
              <span>{en ? "around" : "por volta das"} {hora(ao.previsao)}</span>
            </div>
          )
        )}
      </div>

      {/* "Your stop", como na Amazon: em que parada do carro está o pedido e quantas entregas faltam antes. */}
      {ao.status === "saiu" && !ao.retirada && ao.parada != null && ao.totalParadas != null && (
        <div className="paradas" role="status">
          <div className="paradas-num">
            <small>{en ? "Your stop" : "Sua parada"}</small>
            <strong className="num">{ao.parada}</strong>
          </div>
          <div className="paradas-txt">
            <strong>
              {ao.parada === 1
                ? en ? "You're the next stop!" : "Você é a próxima parada!"
                : en
                  ? `${ao.parada - 1} ${ao.parada - 1 === 1 ? "stop" : "stops"} before yours`
                  : `${ao.parada - 1} ${ao.parada - 1 === 1 ? "entrega" : "entregas"} antes da sua`}
            </strong>
            {ao.totalParadas > 1 && (
              <div className="paradas-trilha" aria-hidden="true">
                {Array.from({ length: ao.totalParadas }, (_, i) => (
                  <span key={i} className={i + 1 < ao.parada! ? "antes" : i + 1 === ao.parada ? "voce" : "depois"}>{i + 1 === ao.parada ? "🏠" : i + 1}</span>
                ))}
              </div>
            )}
            <span>{en ? `Stop ${ao.parada} of ${ao.totalParadas}` : `Parada ${ao.parada} de ${ao.totalParadas}`}{minutosPrevisao != null ? (en ? ` · about ${minutosPrevisao} min` : ` · aproximadamente ${minutosPrevisao} min`) : ""}{en ? " · updates live" : " · atualiza sozinho"}</span>
          </div>
        </div>
      )}

      {/* O número da fila só aparece quando a cozinha está cheia (3+). Com pouco movimento, não mostra número:
          a mensagem fica neutra e ninguém lê "você é o próximo" no primeiro pedido do dia. */}
      {ao.naFrente != null && ao.status !== "preparando" && (
        <div className="fila">
          {ao.naFrente >= 3 ? (
            <>
              <span className="fila-num num">{ao.naFrente}</span>
              <span>{x("pedidos na sua frente na cozinha")}</span>
            </>
          ) : (
            <>
              <span className="fila-num" aria-hidden="true">🔥</span>
              <span>{x("Seu pedido já está na fila da cozinha. O Chef prepara tudo na hora, na ordem de chegada.")}</span>
            </>
          )}
        </div>
      )}

      <ol className="etapas">
        {etapas.map((e, i) => {
          const estado = i < atual ? "feito" : i === atual ? "agora" : "depois";
          return (
            <li key={e.id} className={estado}>
              <span className="bolinha" aria-hidden="true">{estado === "feito" ? "✓" : i + 1}</span>
              <div>
                <strong>{e.nome}</strong>
                {estado !== "depois" && e.em && <span>{hora(e.em)}</span>}
              </div>
            </li>
          );
        })}
      </ol>

      {ao.retirada && ["novo", "confirmado", "preparando"].includes(ao.status) && ao.previsao && (
        <p className="coleta-tempo">
          ⏱️ {en
            ? "This is an estimated time. If your order is ready before then, the kitchen will get in touch with you to arrange the collection."
            : "Este é um tempo estimado. Se o seu pedido ficar pronto antes desse horário, a cozinha entrará em contato com você para combinar a coleta."}
        </p>
      )}
      {ao.retirada && ao.status !== "entregue" && (
        <div className="coleta-alerta" role="status">
          🛍️ <strong>{en ? "Your order is for collection 😊" : "Seu pedido é para retirada 😊"}</strong> {en ? "We'll have it ready with care. Just come by our door in Epsom whenever it's ready, we'll be happy to see you!" : "Vamos preparar com todo carinho. É só passar na nossa porta em Epsom quando estiver pronto, vai ser um prazer te receber!"}
        </div>
      )}
      {ao.retirada && ao.status !== "entregue" && (
        <div className="coleta-local">
          <strong>Onde coletar</strong>
          <span>Na porta da Panela do Chef · {ao.postcodeCozinha}</span>
          <div className="coleta-botoes">
            <a className="secundario" href={`https://www.google.com/maps/dir/?api=1&destination=${ao.cozinha.lat},${ao.cozinha.lng}`} target="_blank" rel="noopener">Abrir no Google Maps</a>
            <a className="secundario" href={`https://waze.com/ul?ll=${ao.cozinha.lat},${ao.cozinha.lng}&navigate=yes`} target="_blank" rel="noopener">Abrir no Waze</a>
          </div>
          <span className="dica">Chegou? Manda um WhatsApp que a gente leva até a porta.</span>
        </div>
      )}

      {ao.status === "saiu" && !ao.retirada && (
        <div className="ao-vivo">
          <div className="ao-vivo-topo">
            <span className="pulso" aria-hidden="true" />
            <strong>
              {ao.entregador && Date.now() - new Date(ao.entregador.atualizadoEm).getTime() > 3 * 60000
                ? `O entregador está a caminho · última posição há ${Math.round((Date.now() - new Date(ao.entregador.atualizadoEm).getTime()) / 60000)} min${ao.minutos != null ? ` · cerca de ${Math.max(1, Math.round(ao.minutos))} min` : ""}`
                : ao.entregador
                ? ao.distancia != null
                  ? `O entregador está a ${km(ao.distancia)}${ao.minutos != null ? ` · cerca de ${Math.max(1, Math.round(ao.minutos))} min` : ""}`
                  : x("O entregador está a caminho")
                : ao.naFila
                  ? (faltam != null && faltam >= 2
                    ? en ? `The driver is ${faltam} stops away` : `O entregador está a ${faltam} paradas de você`
                    : en ? "You're next! The driver is finishing a delivery nearby" : "Você será a próxima! O entregador está finalizando uma entrega por perto")
                    + (minutosPrevisao != null ? (en ? ` · about ${minutosPrevisao} min` : ` · aproximadamente ${minutosPrevisao} min`) : "")
                  : x("Aguardando a localização do entregador...")}
            </strong>
          </div>
          <Mapa
            bolha={ao.naFila ? (faltam != null && faltam >= 2 ? (en ? `${faltam} stops away` : `A ${faltam} paradas de você`) : (en ? "You're next!" : "Você será a próxima!")) + (minutosPrevisao != null ? ` · ~${minutosPrevisao} min` : "") : ao.entregador ? (en ? "On the way to you" : "Indo até você") : null}
            detalhe={ao.naFila
              ? faltam != null && faltam >= 2
                ? (en ? `The driver is around here making deliveries. There are ${faltam} stops before yours.` : `O entregador está por esta região fazendo entregas. Faltam ${faltam} paradas antes da sua.`)
                : (en ? "The driver is around here finishing a delivery. Yours is next!" : "O entregador está por esta região finalizando uma entrega. A próxima é a sua!")
              : null}
            semLinha={ao.naFila}
            entregador={ao.entregador ?? ao.entregadorPerto} destino={ao.destino} cozinha={ao.cozinha} alerta={ao.imprevisto?.lat != null ? { lat: ao.imprevisto.lat, lng: ao.imprevisto.lng!, icone: ICONE_IMPREVISTO[ao.imprevisto.motivo] ?? "⚠️" } : null} />
          {podeNotificar && !notificar && (
            <button type="button" className="secundario" onClick={pedirNotificacao}>
              {x("Me avise aqui também quando estiver chegando")}
            </button>
          )}
          <p className="dica">{x("Você também recebe um aviso no WhatsApp quando faltar cerca de 1 minuto.")}</p>
        </div>
      )}

      {ao.status !== "saiu" && ao.status !== "entregue" && podeNotificar && !notificar && (
        <button type="button" className="secundario" onClick={pedirNotificacao}>
          {x("Me avise quando o pedido mudar de etapa")}
        </button>
      )}

      {ao.status === "entregue" && !jaAvaliado && (
        <div className="avaliar-pedido">
          <h2>{x("Como estava? Avalie seu pedido")}</h2>
          <Avaliar token={token} nomeInicial={nome.split(" ")[0]} />
        </div>
      )}
    </section>
  );
}
