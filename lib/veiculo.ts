/** Custo do carro nas entregas (diesel + desgaste), para ver se a taxa de entrega compensa. */
export type Veiculo = {
  /** Preço do diesel por litro (£). */
  precoLitro: number;
  /** Quantas milhas o carro faz com 1 litro. */
  milhasPorLitro: number;
  /** Pneus, óleo, manutenção, por milha (£). */
  desgastePorMilha: number;
  /** A rua é mais comprida que a linha reta: milhas reais ≈ linha reta × este fator. */
  fatorEstrada: number;
};

/** Padrão: £1,90/L e ~£20 = ~105 milhas (≈ 10,5 mi por litro), Mercedes C220d. */
export const VEICULO_PADRAO: Veiculo = { precoLitro: 1.9, milhasPorLitro: 10.5, desgastePorMilha: 0.1, fatorEstrada: 1.3 };

/** Custo (em pence) de rodar 1 milha. */
export const custoPorMilha = (v: Veiculo) => (v.precoLitro / v.milhasPorLitro + v.desgastePorMilha) * 100;
export const dieselPorMilha = (v: Veiculo) => (v.precoLitro / v.milhasPorLitro) * 100;
/** Milhas rodadas numa entrega (ida e volta pela rua). */
export const milhasRodadas = (linhaReta: number, v: Veiculo) => linhaReta * v.fatorEstrada * 2;

type Ponto = { lat: number; lng: number };
const milhasEntre = (a: Ponto, b: Ponto) => {
  const R = 3958.8, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

type Entrega = { numero: number; data: string; milhas: number; taxa: number; lat: number | null; lng: number | null; saiuEm: string | null; entregueEm: string | null };
export type Saida = { inicio: string; data: string; pedidos: Entrega[]; milhas: number };

/**
 * Junta as entregas em saídas do carro: pedidos que saíram até 15 min depois do primeiro da viagem vão juntos.
 * Sem hora de saída, usa a hora de entrega (até 25 min da anterior). Milhas da saída: cozinha -> clientes (na ordem em
 * que foram entregues) -> cozinha, pela rua (linha reta × fator).
 */
export function montarSaidas(entregas: Entrega[], cozinha: Ponto | undefined, v: Veiculo): Saida[] {
  const hora = (e: Entrega) => Date.parse(e.saiuEm ?? e.entregueEm ?? "") || 0;
  const ordenadas = [...entregas].sort((a, b) => hora(a) - hora(b) || a.numero - b.numero);
  const saidas: Saida[] = [];
  for (const e of ordenadas) {
    const atual = saidas[saidas.length - 1];
    const ultimo = atual?.pedidos[atual.pedidos.length - 1];
    const junto = atual && hora(e) && (
      e.saiuEm && atual.pedidos[0].saiuEm ? Date.parse(e.saiuEm) - Date.parse(atual.pedidos[0].saiuEm) <= 15 * 60_000
      : ultimo && hora(e) - hora(ultimo) <= 25 * 60_000
    );
    if (junto) atual.pedidos.push(e);
    else saidas.push({ inicio: e.saiuEm ?? e.entregueEm ?? "", data: e.data, pedidos: [e], milhas: 0 });
  }
  for (const s of saidas) {
    const pontos = s.pedidos
      .slice().sort((a, b) => (Date.parse(a.entregueEm ?? "") || 0) - (Date.parse(b.entregueEm ?? "") || 0))
      .filter((p) => p.lat != null && p.lng != null).map((p) => ({ lat: p.lat!, lng: p.lng! }));
    if (cozinha && pontos.length === s.pedidos.length) {
      let m = 0, atual: Ponto = cozinha;
      for (const pt of pontos) { m += milhasEntre(atual, pt); atual = pt; }
      m += milhasEntre(atual, cozinha);
      s.milhas = m * v.fatorEstrada;
    } else {
      // Sem coordenadas: vai e volta até o mais longe.
      s.milhas = Math.max(...s.pedidos.map((p) => p.milhas)) * v.fatorEstrada * 2;
    }
  }
  return saidas;
}
