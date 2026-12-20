import { NextResponse } from "next/server";
import { getCardapio } from "@/lib/dados";
import { permitir, respostaLimite } from "@/lib/seguranca";
import { AJUSTES_TRAJETORIA } from "@/lib/trajetoriaAjustes";
import { chaveTel, hojeLondres, lerTrajetoria, lerVoucherCfg, montarPresente, primeiroNome, principalDe, registrarResgate, retrospectivaGeral } from "@/lib/retrospectiva";

export const dynamic = "force-dynamic";

const sem = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Entrada do site: a campanha está no ar? (ativa = dentro das datas; lancada = abre sozinha na página inicial)
 * e os dados gerais do vídeo/histórias (números do ano, carinho, pódio). Igual para todo mundo.
 */
export async function GET() {
  try {
    const cfg = await lerVoucherCfg();
    const hoje = hojeLondres();
    const ativa = cfg.ativo && hoje >= cfg.inicio && hoje <= cfg.fim;
    return NextResponse.json({ ok: true, ativa, lancada: cfg.lancada, dados: await retrospectivaGeral() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

/**
 * Retrospectiva de um cliente pelo telefone que ele usa nos pedidos.
 * Devolve só o primeiro nome e números (nada de endereço nem valores gastos).
 */
export async function POST(req: Request) {
  if (!(await permitir(req, "retro", 12, 10 * 60))) return respostaLimite("Muitas tentativas. Espera uns minutinhos e tenta de novo.");
  const b = await req.json().catch(() => ({}));
  const tel = chaveTel(b.telefone);
  if (tel.length < 10) return NextResponse.json({ ok: false, erro: "Digita o telefone completo (ex.: 07123 456789)." });
  const [dados, cfg, cardapio] = await Promise.all([lerTrajetoria(), lerVoucherCfg(), getCardapio()]);
  const lista = dados?.clientes ?? [];
  const alvo = principalDe(tel);
  const i = lista.findIndex((c) => c.telefone === alvo);
  if (i < 0) return NextResponse.json({ ok: false, erro: "Não achamos pedidos com esse número. Usa o telefone que você coloca nos pedidos 😉" });
  const c = lista[i];
  const rank = i + 1;
  const pct = Math.max(1, Math.ceil((rank / lista.length) * 100));
  // favorito com foto do cardápio (procura pelo nome)
  let favorito: { nome: string; vezes: number; imagem: string | null; batatas?: number; pasteis?: number } | null = null;
  const fav = c.favoritos?.[0];
  const acharItem = (nome: string) => {
    const alvoNome = sem(nome);
    return cardapio.itens.find((x) => sem(x.nome) === alvoNome)
      ?? cardapio.itens.find((x) => alvoNome.includes(sem(x.nome)) || sem(x.nome).includes(alvoNome));
  };
  if (fav && fav[0]) {
    const item = acharItem(fav[0]);
    favorito = { nome: item?.nome ?? fav[0], vezes: fav[1], imagem: item?.imagem ?? null };
  }
  // o que o Chef informou (pedidos por WhatsApp/dinheiro não ficaram no sistema): açaí, batatas e pastéis no ano
  const aj = AJUSTES_TRAJETORIA.find((a) => a.numeros[0] === c.telefone);
  if (aj?.acai) {
    const fotoAcai = (fav && /a[çc]a[ií]/i.test(fav[0]) ? acharItem(fav[0])?.imagem : null)
      ?? cardapio.itens.find((x) => x.id === "acai-500")?.imagem ?? null;
    favorito = { nome: "Açaí", vezes: aj.acai, imagem: fotoAcai, batatas: aj.batatas ?? 0, pasteis: aj.pasteis ?? 0 };
  }
  // presente: só durante a campanha; o prazo do pódio (dias úteis) conta do primeiro desbloqueio; os 20% têm data fixa
  let presente = null;
  if (cfg.ativo && c.voucher && hojeLondres() <= cfg.fim) {
    const quando = await registrarResgate(c.telefone);
    presente = montarPresente(c, rank, cfg, quando);
  }
  return NextResponse.json({
    ok: true,
    nome: primeiroNome(c.nome),
    pedidos: c.pedidos,
    desde: c.primeiro,
    favorito,
    rank,
    total: lista.length,
    topPct: pct,
    podio: rank <= 5 ? rank : null,
    presente,
  });
}
