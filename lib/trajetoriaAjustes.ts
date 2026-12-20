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
};

export const AJUSTES_TRAJETORIA: AjusteCliente[] = [
  { nome: "Isabella Antonia", cidade: "Epsom", numeros: ["7308407288"], pedidos: 202, ticket: 800 },
  { nome: "Thales", cidade: "Epsom", numeros: ["7479419441"], pedidos: 55, ticket: 1000 },
  { nome: "Thayná Tamanini", cidade: "Epsom", numeros: ["7842555664", "7749752055"], pedidos: 48 },
  { nome: "José Júnior", cidade: "Mitcham", numeros: ["7561499025"], pedidos: 42 },
  { nome: "Stefany", cidade: "Chessington", numeros: ["7759096383"], posicao: 5 },
  { nome: "Gheovana", cidade: "", numeros: ["7561302086"], posicao: 6 },
];
