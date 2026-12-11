import { entregaAtualDe, lerLocal, listarPorStatus, ordemParadas, pedidosNaFrente, type Pedido, type Status } from "./db";
import { distanciaMetros, direcaoGraus, minutosAte } from "./entrega";
import { rotaCarro, rotaEstimada } from "./rota";
import { getAjustes } from "./dados";

export type AoVivo = {
  status: Status;
  statusEm: string | null;
  criadoEm: string;
  agendadoPara: string | null;
  aceitoEm: string | null;
  preparoEm: string | null;
  saiuEm: string | null;
  entregueEm: string | null;
  /** Pedidos na frente na cozinha (só antes de sair). */
  naFrente: number | null;
  /** Previsão de chegada (ISO), quando dá para estimar. */
  previsao: string | null;
  /** A cozinha passou do tempo normal de preparo: em vez de uma contagem parada, mostra "saindo em instantes". */
  quasePronto?: boolean;
  cozinha: { lat: number; lng: number };
  destino: { lat: number; lng: number } | null;
  entregador: { lat: number; lng: number; direcao: number | null; atualizadoEm: string } | null;
  distancia: number | null;
  minutos: number | null;
  chegando: boolean;
  /** No carro, mas o entregador está fazendo outra entrega antes desta. */
  naFila: boolean;
  /** "Your stop": em que parada do carro está este pedido (1 = a próxima) e quantas paradas há no total. */
  parada: number | null;
  /** Na fila: posição aproximada do carro (~300 m, para não mostrar a casa de outro cliente). */
  entregadorPerto: { lat: number; lng: number; atualizadoEm: string } | null;
  totalParadas: number | null;
  /** Imprevisto avisado pelo entregador (só enquanto o pedido está no carro). */
  imprevisto: { motivo: string; minutos: number; em: string; lat: number | null; lng: number | null } | null;
  /** Cliente vem buscar na porta: "saiu" = pronto para coletar, "entregue" = retirado. */
  retirada: boolean;
  /** Postcode da cozinha (para mostrar onde coletar). */
  postcodeCozinha: string;
};

// Guarda a última posição vista para calcular a direção do carro.
let ultimaPosicao: { lat: number; lng: number; direcao: number | null } | null = null;

/** Situação ao vivo de um pedido (página do pedido e a API que ela consulta). */
export async function situacaoAoVivo(p: Pedido): Promise<AoVivo> {
  const a = await getAjustes();
  const vel = a.entrega.velocidadeMediaKmh;
  const destino = p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null;
  const cozinha = { lat: a.entrega.cozinha.lat, lng: a.entrega.cozinha.lng };

  let entregador: AoVivo["entregador"] = null;
  let distancia: number | null = null;
  let minutos: number | null = null;
  let naFrente: number | null = null;
  let previsao: string | null = null;
  let quasePronto = false;

  const trajeto = p.retirada ? 0 : destino ? minutosAte(distanciaMetros(cozinha, destino), vel) : 15;

  if (["novo", "confirmado", "preparando"].includes(p.status)) {
    naFrente = await pedidosNaFrente(p);
    // Cada pedido na frente ocupa a cozinha por ~1/2 do tempo de preparo (vários saem juntos).
    const base = Math.max(Date.now(), new Date(p.agendadoPara ?? p.criadoEm).getTime());
    const preparoRestante =
      p.status === "preparando" && p.preparoEm
        ? Math.max(3, a.preparoMin - (Date.now() - new Date(p.preparoEm).getTime()) / 60000)
        : a.preparoMin + naFrente * (a.preparoMin / 2);
    previsao = new Date(base + (preparoRestante + trajeto) * 60000).toISOString();
    // Passou do tempo de preparo: a conta ficaria parada em "3 min + trajeto"; melhor dizer a verdade.
    if (p.status === "preparando" && p.preparoEm && Date.now() - new Date(p.preparoEm).getTime() > (a.preparoMin - 3) * 60000) quasePronto = true;
    // Reserva para mais tarde: o horário escolhido pelo cliente é a previsão.
    if (p.agendadoPara && new Date(p.agendadoPara).getTime() > Date.now() + (preparoRestante + trajeto) * 60000) previsao = p.agendadoPara;
  }

  // A posição do entregador só aparece enquanto o pedido está a caminho, e se for recente.
  let parada: number | null = null;
  let totalParadas: number | null = null;
  let naFila = false;
  if (!p.retirada && p.status === "saiu") {
    const noCarro = await listarPorStatus(["saiu"]);
    naFila = entregaAtualDe(noCarro) !== p.numero;
    const ordem = ordemParadas(noCarro, (await lerLocal()) ?? cozinha);
    parada = ordem.get(p.numero) ?? null;
    totalParadas = ordem.size || null;
  }
  const imprevisto = p.status === "saiu" && p.atraso && Date.now() - new Date(p.atraso.em).getTime() < 90 * 60000 ? p.atraso : null;
  // Os minutos a mais vão sendo "gastos" com o tempo: passados 10 min de um atraso de 10, a conta volta a ser só pela distância.
  const extra = imprevisto ? Math.max(0, imprevisto.minutos - (Date.now() - new Date(imprevisto.em).getTime()) / 60000) : 0;
  if (p.status === "saiu" && !naFila && !p.retirada) {
    const local = await lerLocal();
    // Mostra a última posição por até 45 min: o celular do entregador pode parar de mandar o GPS
    // quando ele abre o Waze (o navegador fica em segundo plano). Melhor o carro parado no mapa do que nada.
    if (local && Date.now() - new Date(local.atualizadoEm).getTime() < 45 * 60 * 1000) {
      let direcao: number | null = ultimaPosicao?.direcao ?? null;
      if (ultimaPosicao && distanciaMetros(ultimaPosicao, local) > 8) direcao = direcaoGraus(ultimaPosicao, local);
      else if (direcao == null && destino) direcao = direcaoGraus(local, destino);
      ultimaPosicao = { lat: local.lat, lng: local.lng, direcao };
      entregador = { lat: local.lat, lng: local.lng, direcao, atualizadoEm: local.atualizadoEm };
      if (destino) {
        const rota = await rotaCarro(local, destino, vel);
        distancia = rota.metros;
        // Posição antiga (GPS parado): desconta o tempo que já passou desde a última posição.
        const idade = (Date.now() - new Date(local.atualizadoEm).getTime()) / 60000;
        minutos = idade > 1 ? Math.max(1, Math.round(rota.minutos - idade)) : rota.minutos;
        previsao = new Date(Date.now() + Math.max(1, minutos + extra) * 60000).toISOString();
      }
    } else if (p.saiuEm) {
      previsao = new Date(new Date(p.saiuEm).getTime() + (trajeto + (imprevisto?.minutos ?? 0)) * 60000).toISOString();
    }
  }

  let entregadorPerto: AoVivo["entregadorPerto"] = null;
  if (naFila) {
    const local = await lerLocal();
    const recente = local && Date.now() - new Date(local.atualizadoEm).getTime() < 45 * 60 * 1000 ? local : null;
    if (recente) {
      const g = 0.003; // grade de ~300 m
      entregadorPerto = { lat: Math.round(recente.lat / g) * g, lng: Math.round(recente.lng / g) * g, atualizadoEm: recente.atualizadoEm };
    }
    // Tempo estimado mesmo na fila: do carro, passando pelas paradas da frente (≈3 min em cada), até esta casa.
    if (parada != null && destino) {
      const noCarro = (await listarPorStatus(["saiu"])).filter((x) => !x.retirada);
      const ordem = ordemParadas(noCarro, recente ?? cozinha);
      const frente = noCarro.filter((x) => (ordem.get(x.numero) ?? 99) < parada! && x.lat != null && x.lng != null)
        .sort((a, b) => ordem.get(a.numero)! - ordem.get(b.numero)!);
      let ponto: { lat: number; lng: number } = recente ?? cozinha;
      let total = 0;
      for (const x of frente) {
        total += rotaEstimada(ponto, { lat: x.lat!, lng: x.lng! }, vel).minutos + 3;
        ponto = { lat: x.lat!, lng: x.lng! };
      }
      total += rotaEstimada(ponto, destino, vel).minutos + extra;
      minutos = Math.max(1, Math.round(total));
      previsao = new Date(Date.now() + minutos * 60000).toISOString();
    }
  }

  if (p.retirada && p.status === "saiu") previsao = null;

  return {
    status: p.status,
    statusEm: p.statusEm,
    criadoEm: p.criadoEm,
    agendadoPara: p.agendadoPara,
    aceitoEm: p.aceitoEm,
    preparoEm: p.preparoEm,
    saiuEm: p.saiuEm,
    entregueEm: p.entregueEm,
    naFrente,
    previsao,
    quasePronto,
    cozinha,
    destino,
    entregador,
    distancia,
    minutos,
    chegando: !p.retirada && !naFila && (p.avisadoChegando || (distancia != null && distancia <= a.entrega.avisoChegandoMetros)),
    naFila,
    parada,
    totalParadas,
    entregadorPerto,
    imprevisto: p.retirada ? null : imprevisto,
    retirada: p.retirada,
    postcodeCozinha: a.entrega.cozinha.postcode,
  };
}
