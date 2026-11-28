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
