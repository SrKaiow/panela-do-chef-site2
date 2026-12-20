/**
 * Textos que vão para o açougue (WhatsApp): cada pedido com o NOME DO CLIENTE,
 * para o açougue etiquetar cada peça e o Chef saber para quem entregar.
 * Sem emoji: o WhatsApp no computador troca vários por "?" quando vêm pelo link.
 */
/** Uma carne para produzir. pecas = peças inteiras (kg é o peso aproximado delas); doKit = é a carne que já vem no kit (origem). */
export type LinhaCarne = { nome: string; kg: number; detalhes: string[]; origem: string | null; pecas?: number; doKit?: boolean };
export type PedidoCarne = { numero: number; criadoEm: string; nome: string; status: string; pago: boolean; agendadoPara: string | null; carnes: LinhaCarne[]; kg: number };

export const kg = (n: number) => `${n % 1 ? n.toFixed(1).replace(".", ",") : n}kg`;
const FUSO = "Europe/London";
const PARTICULAS = new Set(["da", "de", "do", "das", "dos", "e", "di", "du"]);

/** "gislene ruiz" -> "Gislene Ruiz"; "lorrana gomes da silva" -> "Lorrana Gomes da Silva" */
export function nomeCliente(nome: string) {
  return nome.trim().split(/\s+/).map((w, i) => (i > 0 && PARTICULAS.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
}

/** "Fraldinha recheada · 1,5kg" -> "Fraldinha recheada" (o peso já vem na frente) */
const nomeCarne = (nome: string) => nome.replace(/\s*·\s*[\d,.]+\s*kg$/i, "").trim();
const lista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : xs[0] ?? "");

/** "Costela desossada recheada (Bacon e Queijo) · pré-assada" (crua em maiúsculo, para ninguém errar) */
export function descricaoCarne(l: LinhaCarne) {
  let recheio = "", preparo = "";
  const outros: string[] = [];
  for (const d of l.detalhes) {
    const i = d.indexOf(": ");
    const chave = i > 0 ? d.slice(0, i) : "", valor = i > 0 ? d.slice(i + 2).trim() : d.trim();
    if (/recheio/i.test(chave)) recheio = lista(valor.replace(/\s*\(([^)]*)\)/g, ", $1").split(/\s*,\s*/).filter(Boolean));
    else if (/receber/i.test(chave)) preparo = /crua/i.test(valor) ? "CRUA" : valor.toLowerCase();
    else if (valor) outros.push(d);
  }
  return `${nomeCarne(l.nome)}${recheio ? ` (${recheio})` : ""}${preparo ? ` · ${preparo}` : ""}${outros.length ? ` · ${outros.join(", ")}` : ""}`;
}
const pecasTexto = (n: number) => `${n} ${n === 1 ? "peça" : "peças"}`;
/** Quantidade: "2kg" ou, para peça inteira, "1 peça (~2,5kg)". */
export const quantidade = (l: { kg: number; pecas?: number }) => (l.pecas ? `${pecasTexto(l.pecas)}${l.kg ? ` (~${kg(l.kg)})` : ""}` : kg(l.kg));
/** "1kg Costela desossada recheada (Bacon e Queijo) · pré-assada" · peça inteira: "1 Frango inteiro recheado, ~2,5kg (…) · assada" */
export function linhaCarne(l: LinhaCarne) {
  if (!l.pecas) return `${kg(l.kg)} ${descricaoCarne(l)}`;
  const [nome, ...resto] = descricaoCarne(l).split(/(?= \(| · )/);
  return `${l.pecas} ${nome}${l.kg ? `, ~${kg(l.kg)}` : ""}${resto.join("")}`;
}
const temAprox = (ps: { carnes: LinhaCarne[] }[]) => ps.some((p) => p.carnes.some((l) => l.pecas && l.kg));

const chaveDia = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: FUSO }) : "~");
export const diaEntrega = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: FUSO }) : "a combinar";
const quando = (d: Date) => d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: FUSO });

/** Um pedido só (botão de cada pedido no painel). */
export function mensagemPedido(p: PedidoCarne) {
  return [
    `*Novo pedido de carnes · Panela do Chef*`,
    `Cliente: *${nomeCliente(p.nome)}* (pedido #${p.numero})`,
    ``,
    ...p.carnes.map((l) => `- ${linhaCarne(l)}`),
    ``,
    `Total: *${temAprox([p]) ? "~" : ""}${kg(p.kg)}*`,
    `Entrega da ceia: ${diaEntrega(p.agendadoPara)}`,
    `Por favor, coloque o nome do cliente na peça. Obrigado!`,
  ].join("\n");
}

/** Lista completa: total por carne + cada cliente separado (por dia de entrega, em ordem alfabética, numerado). */
export function listaCompleta(pedidos: PedidoCarne[], agora = new Date()) {
  const totalKg = pedidos.reduce((s, p) => s + p.kg, 0);
  const til = temAprox(pedidos) ? "~" : "";
  const porCarne = new Map<string, { kg: number; pecas: number }>();
  for (const p of pedidos) for (const l of p.carnes) {
    const a = porCarne.get(nomeCarne(l.nome)) ?? { kg: 0, pecas: 0 };
    a.kg += l.kg; a.pecas += l.pecas ?? 0;
    porCarne.set(nomeCarne(l.nome), a);
  }
  const dias = new Map<string, PedidoCarne[]>();
  for (const p of pedidos) { const k = chaveDia(p.agendadoPara); dias.set(k, [...(dias.get(k) ?? []), p]); }
  const linhas: string[] = [
    `*Carnes da Ceia de Natal · Panela do Chef*`,
    `Lista completa: *${pedidos.length} ${pedidos.length === 1 ? "cliente" : "clientes"} · ${til}${kg(totalKg)}* (pedidos até ${quando(agora)})`,
    ``,
    `*TOTAL POR CARNE*`,
    ...[...porCarne.entries()].sort((a, b) => b[1].kg - a[1].kg || a[0].localeCompare(b[0], "pt-BR")).map(([n, q]) => `- ${n}: ${quantidade({ kg: q.kg, pecas: q.pecas || undefined })}`),
  ];
  let n = 0;
  for (const k of [...dias.keys()].sort()) {
    const doDia = dias.get(k)!.sort((a, b) => nomeCliente(a.nome).localeCompare(nomeCliente(b.nome), "pt-BR") || a.numero - b.numero);
    const kgDia = doDia.reduce((s, p) => s + p.kg, 0);
    linhas.push(``, `--------------------`, `*${diaEntrega(doDia[0].agendadoPara).toUpperCase()}* · ${doDia.length} ${doDia.length === 1 ? "cliente" : "clientes"} · ${temAprox(doDia) ? "~" : ""}${kg(kgDia)}`, `--------------------`);
    for (const p of doDia) {
      n += 1;
      linhas.push(``, `*${n}. ${nomeCliente(p.nome)}* · pedido #${p.numero} · ${temAprox([p]) ? "~" : ""}${kg(p.kg)}`, ...p.carnes.map((l) => `- ${linhaCarne(l)}`));
    }
  }
  linhas.push(``, `Total: *${til}${kg(totalKg)}* em ${pedidos.length} ${pedidos.length === 1 ? "cliente" : "clientes"}`, `Por favor, coloque o nome do cliente em cada peça, pra eu saber pra quem entregar. Obrigado!`);
  return linhas.join("\n");
}
