/**
 * Ajustes manuais da "Sua trajetória 2026" informados pelo Chef Kaio (pedidos por WhatsApp/dinheiro que não ficaram registrados).
 * `pedidos` substitui a contagem do sistema quando for maior; `ticket` (pence) estima o valor (pedidos × ticket).
 * `numeros` junta vários telefones da mesma pessoa. `posicao` fixa o lugar no ranking (pódio público).
 */
export type AjusteCliente = {
  nome: string;
  cidade: string;
  numeros: string[]; // últimos 10 dígitos
  pedidos?: number;
  ticket?: number;
  posicao?: number;
  /** O que a pessoa pediu no ano (informado pelo Chef): aparece no "queridinho do ano". */
  acai?: number;
  batatas?: number;
  pasteis?: number;
};

/**
 * Pódio 2026 definido pelo Chef (20/12): Isabella, Thayná, Stefany, José Júnior, Gheovana, Thales, Christiane,
 * com os números do pódio na mesma ordem. Isabella: 157 açaís de 202 pedidos (o resto entre batatas e pastéis);
 * os demais seguem a mesma proporção.
 */
export const AJUSTES_TRAJETORIA: AjusteCliente[] = [
  { nome: "Isabella Antonia", cidade: "Epsom", numeros: ["7308407288"], pedidos: 202, ticket: 800, posicao: 1, acai: 157, batatas: 23, pasteis: 22 },
  { nome: "Thayná Tamanini", cidade: "Epsom", numeros: ["7842555664", "7749752055"], pedidos: 55, posicao: 2, acai: 43, batatas: 6, pasteis: 6 },
  { nome: "Stefany", cidade: "Chessington", numeros: ["7759096383"], pedidos: 48, posicao: 3, acai: 37, batatas: 6, pasteis: 5 },
  { nome: "José Júnior", cidade: "Mitcham", numeros: ["7561499025"], pedidos: 42, posicao: 4, acai: 33, batatas: 5, pasteis: 4 },
  { nome: "Gheovana", cidade: "", numeros: ["7561302086"], pedidos: 16, posicao: 5, acai: 12, batatas: 2, pasteis: 2 },
  { nome: "Thales", cidade: "Epsom", numeros: ["7479419441"], pedidos: 13, posicao: 6, acai: 10, batatas: 2, pasteis: 1 },
  { nome: "Christiane", cidade: "", numeros: ["7593119684"], pedidos: 13, posicao: 7, acai: 10, batatas: 2, pasteis: 1 },
];
