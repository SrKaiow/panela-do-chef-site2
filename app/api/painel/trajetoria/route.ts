import { NextResponse } from "next/server";
import { logado } from "@/lib/auth";
import { historicoPedidosSquare } from "@/lib/square";
import { exec, lerConfig, salvarConfig } from "@/lib/db";
import { AJUSTES_TRAJETORIA } from "@/lib/trajetoriaAjustes";
import { gerarCodigo, lerResgates, lerVoucherCfg, normPostcode, type ClienteTrajetoria } from "@/lib/retrospectiva";
import { getAjustes } from "@/lib/dados";

export const dynamic = "force-dynamic";

/** Início do site novo: antes disso os pedidos vêm da Square (site antigo + maquininha); depois, do nosso banco. */
const INICIO_SITE_NOVO = "2026-11-18T00:00:00Z";
/** Número da própria loja: não entra como cliente. */
const DA_LOJA = new Set(["7511505131"]);

const chave = (t: string | null | undefined) => (t ?? "").replace(/\D/g, "").slice(-10);

/**
 * "Sua trajetória 2026": junta o histórico da Square (site antigo + maquininha) com os pedidos do site novo, por telefone.
 * Só para o dono logado. GET = último resultado salvo; GET ?gerar=1 = refaz e salva; ?pagina=N lista 100 clientes por vez.
 */
export async function GET(req: Request) {
  if (!(await logado("painel"))) return NextResponse.json({ erro: "Entre de novo." }, { status: 401 });
  const u = new URL(req.url);
  const pagina = Math.max(0, Number(u.searchParams.get("pagina") ?? 0) || 0);
  try {
    // Diagnóstico: todos os pedidos (Square + site novo) cujo nome bate com ?busca= (sem acento), com e sem telefone.
    const busca = u.searchParams.get("busca");
    if (busca) {
      const sem = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const alvo = sem(busca);
      const achados: { origem: string; data: string; nome: string; tel: string; total: number; estado: string; fonte: string; pag: string }[] = [];
      for (const o of await historicoPedidosSquare("2025-12-01T00:00:00Z")) {
        if (!sem(o.nome ?? "").includes(alvo)) continue;
        achados.push({ origem: "square", data: o.criado, nome: o.nome ?? "", tel: chave(o.telefone), total: o.total, estado: o.estado, fonte: o.fonte, pag: o.pagamentos.join(",") });
      }
      const r = await exec("SELECT telefone, nome, criado_em, total, status FROM pedidos WHERE criado_em >= ? LIMIT 20000", [INICIO_SITE_NOVO]);
      for (const row of r.rows) {
        if (!sem(String(row.nome)).includes(alvo)) continue;
        achados.push({ origem: "site", data: String(row.criado_em), nome: String(row.nome), tel: chave(String(row.telefone)), total: Number(row.total), estado: String(row.status), fonte: "", pag: "" });
      }
      return NextResponse.json({ busca, n: achados.length, achados: achados.sort((x, y) => x.data.localeCompare(y.data)) });
    }
    let dados = await lerConfig<{ geradoEm: string; clientes: ClienteTrajetoria[]; semTelefone: number }>("trajetoria-2026");
    if (u.searchParams.get("gerar") === "1" || !dados) {
      const P = new Map<string, ClienteTrajetoria & { nomes: Map<string, number>; itens: Map<string, number>; pcs: Set<string> }>();
      // postcode da cozinha = coleta na porta: não identifica ninguém
      const cozinha = normPostcode((await getAjustes()).entrega.cozinha.postcode);
      // Telefones da mesma pessoa contam como um só (o primeiro da lista é o principal).
      const principal = new Map<string, string>();
      for (const a of AJUSTES_TRAJETORIA) for (const n of a.numeros) principal.set(n, a.numeros[0]);
      const somar = (telOriginal: string, nome: string | null, data: string, total: number, itens: [string, number][], origem: "antigo" | "novo", postcode: string | null = null) => {
        const tel = principal.get(telOriginal) ?? telOriginal;
        if (!tel || tel.length < 10 || DA_LOJA.has(tel)) return;
        let x = P.get(tel);
        if (!x) {
          x = { telefone: tel, nome: "", pedidos: 0, valor: 0, primeiro: data, ultimo: data, favoritos: [], antigo: 0, novo: 0, nomes: new Map(), itens: new Map(), pcs: new Set() };
          P.set(tel, x);
        }
        x.pedidos++;
        x.valor += total;
        x[origem]++;
        if (data < x.primeiro) x.primeiro = data;
        if (data > x.ultimo) x.ultimo = data;
        if (nome?.trim()) x.nomes.set(nome.trim(), (x.nomes.get(nome.trim()) ?? 0) + 1);
        for (const [n, q] of itens) if (n && !/taxa de entrega/i.test(n)) x.itens.set(n, (x.itens.get(n) ?? 0) + q);
        const pc = normPostcode(postcode);
        if (pc && pc !== cozinha) x.pcs.add(pc);
      };

      // 1) Square antes do site novo: só pedidos concluídos/abertos com valor (sem carrinho abandonado, cancelado ou "sem venda").
      const sq = await historicoPedidosSquare("2025-12-01T00:00:00Z");
      let semTelefone = 0;
      for (const o of sq) {
        // Depois do site novo, os pedidos do site já vêm do nosso banco; da Square só entram links avulsos e maquininha.
        if (o.criado >= INICIO_SITE_NOVO && (o.fonte === "Panela do Chef Website" || /^\d+$/.test(o.ref ?? ""))) continue;
        if (o.criado >= INICIO_SITE_NOVO && !o.pagamentos.length) continue;
        if (!(o.estado === "COMPLETED" || o.estado === "OPEN") || o.total <= 0 || o.pagamentos.includes("NO_SALE")) continue;
        if (!o.pagamentos.length && !o.fonte.startsWith("Square Online")) continue;
        const tel = chave(o.telefone);
        if (!tel) { semTelefone++; continue; }
        somar(tel, o.nome, o.criado, o.total, o.itens, "antigo", o.postcode);
      }

      // 2) Site novo: tudo que não foi cancelado nem ficou esperando cartão (dinheiro e "na conta" entram).
      const r = await exec(
        `SELECT telefone, nome, criado_em, total, itens, postcode, retirada FROM pedidos
         WHERE status NOT IN ('cancelado', 'aguardando_pagamento') AND criado_em >= ? ORDER BY criado_em ASC LIMIT 20000`,
        [INICIO_SITE_NOVO],
      );
      for (const row of r.rows) {
        if (/teste/i.test(String(row.nome))) continue;
        let itens: [string, number][] = [];
        try { itens = (JSON.parse(String(row.itens)) as { nome: string; qtd: number }[]).map((l) => [l.nome, l.qtd]); } catch {}
        somar(chave(String(row.telefone)), String(row.nome), String(row.criado_em), Number(row.total), itens, "novo", Number(row.retirada) ? null : String(row.postcode ?? ""));
      }

      // Mesma pessoa com outro número: mesmo primeiro nome no mesmo postcode (fora o pódio, que o Chef ajustou).
      type Reg = ClienteTrajetoria & { nomes: Map<string, number>; itens: Map<string, number>; pcs: Set<string> };
      const ajustados = new Set(AJUSTES_TRAJETORIA.flatMap((a) => a.numeros));
      const primeiro = (r: Reg) => ([...r.nomes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "")
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z ]/g, " ").trim().split(/\s+/)[0] ?? "";
      const dono = new Map<Reg, Reg>();
      const raiz = (r: Reg): Reg => { let x = r; while (dono.has(x)) x = dono.get(x)!; return x; };
      const porChave = new Map<string, Reg>();
      for (const r of [...P.values()] as Reg[]) {
        if (ajustados.has(r.telefone)) continue;
        const pn = primeiro(r);
        if (pn.length < 2) continue;
        for (const pc of r.pcs) {
          const k = `${pc}|${pn}`;
          const outro = porChave.get(k);
          if (!outro) { porChave.set(k, r); continue; }
          const a = raiz(outro), b = raiz(r);
          if (a === b) continue;
          const [alvo, junto] = a.pedidos >= b.pedidos ? [a, b] : [b, a];
          alvo.pedidos += junto.pedidos; alvo.valor += junto.valor; alvo.antigo += junto.antigo; alvo.novo += junto.novo;
          if (junto.primeiro < alvo.primeiro) alvo.primeiro = junto.primeiro;
          if (junto.ultimo > alvo.ultimo) alvo.ultimo = junto.ultimo;
          for (const [n, q] of junto.nomes) alvo.nomes.set(n, (alvo.nomes.get(n) ?? 0) + q);
          for (const [n, q] of junto.itens) alvo.itens.set(n, (alvo.itens.get(n) ?? 0) + q);
          for (const p2 of junto.pcs) alvo.pcs.add(p2);
          alvo.outrosTelefones = [...(alvo.outrosTelefones ?? []), junto.telefone, ...(junto.outrosTelefones ?? [])];
          dono.set(junto, alvo);
          P.delete(junto.telefone);
        }
      }

      const clientes: ClienteTrajetoria[] = [...P.values()]
        .map(({ nomes, itens, pcs, ...x }) => ({
          ...x,
          postcodes: [...pcs],
          nome: [...nomes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "",
          favoritos: [...itens.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3),
        }))
        .map((x) => {
          const a = AJUSTES_TRAJETORIA.find((y) => y.numeros[0] === x.telefone);
          if (!a) return x;
          const pedidos = a.pedidos ?? x.pedidos; // o número do Chef manda (pódio definido por ele)
          const valor = a.ticket && pedidos > x.pedidos ? Math.max(x.valor, pedidos * a.ticket) : x.valor;
          return { ...x, nome: a.nome, cidade: a.cidade || x.cidade, pedidos, valor, posicao: a.posicao, ajustado: pedidos !== x.pedidos || valor !== x.valor };
        })
        .sort((a, b) => b.pedidos - a.pedidos || b.valor - a.valor);
      // Posição fixada à mão (ex.: Stefany em 5º).
      for (const fixo of clientes.filter((c) => c.posicao).sort((a, b) => (a.posicao ?? 0) - (b.posicao ?? 0))) {
        clientes.splice(clientes.indexOf(fixo), 1);
        clientes.splice(Math.min((fixo.posicao ?? 1) - 1, clientes.length), 0, fixo);
      }
      // presente: cada cliente tem um código fixo (refazer não troca o código de ninguém)
      const antes = new Map((dados?.clientes ?? []).map((c) => [c.telefone, c.voucher]));
      const usados = new Set<string>();
      for (const c of clientes) {
        let v = antes.get(c.telefone);
        while (!v || usados.has(v)) v = gerarCodigo();
        c.voucher = v; usados.add(v);
      }
      dados = { geradoEm: new Date().toISOString(), clientes, semTelefone };
      await salvarConfig("trajetoria-2026", dados);
    }
    const c = dados.clientes;
    return NextResponse.json({
      voucher: await lerVoucherCfg(),
      geradoEm: dados.geradoEm,
      clientes: c.length,
      pedidos: c.reduce((s, x) => s + x.pedidos, 0),
      valor: c.reduce((s, x) => s + x.valor, 0),
      semTelefone: dados.semTelefone,
      pagina,
      lista: c.slice(pagina * 100, pagina * 100 + 100),
    });
  } catch (e) {
    return NextResponse.json({ erro: String(e) }, { status: 500 });
  }
}

/** Configura os presentes: { ativo, pct, dias, inicio, fim, ateCupom, premioTop, topN, lancada } (só o que vier muda). */
export async function POST(req: Request) {
  if (!(await logado("painel"))) return NextResponse.json({ erro: "Entre de novo." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const atual = await lerVoucherCfg();
  const data = (v: unknown, padrao: string) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : padrao);
  const novo = {
    ativo: typeof b.ativo === "boolean" ? b.ativo : atual.ativo,
    pct: Number.isFinite(Number(b.pct)) && b.pct !== undefined ? Math.min(50, Math.max(0, Math.round(Number(b.pct)))) : atual.pct,
    dias: Number.isFinite(Number(b.dias)) && b.dias !== undefined ? Math.min(30, Math.max(1, Math.round(Number(b.dias)))) : atual.dias,
    inicio: data(b.inicio, atual.inicio),
    fim: data(b.fim, atual.fim),
    ateCupom: data(b.ateCupom, atual.ateCupom),
    premioTop: typeof b.premioTop === "string" && b.premioTop.trim() ? b.premioTop.trim().slice(0, 80) : atual.premioTop,
    topN: Number.isFinite(Number(b.topN)) && b.topN !== undefined ? Math.min(10, Math.max(0, Math.round(Number(b.topN)))) : atual.topN,
    lancada: typeof b.lancada === "boolean" ? b.lancada : atual.lancada,
  };
  await salvarConfig("retrospectiva-voucher", novo);
  // testes: apaga os desbloqueios (o prazo do pódio, em dias úteis, volta a contar quando a pessoa abrir)
  if (b.limparResgates === true) await salvarConfig("retrospectiva-resgates", {});
  // ou só alguns telefones (testes), sem mexer no de mais ninguém
  if (Array.isArray(b.limparResgates)) {
    const r = await lerResgates();
    for (const t of b.limparResgates) delete r[String(t).replace(/\D/g, "").slice(-10)];
    await salvarConfig("retrospectiva-resgates", r);
  }
  return NextResponse.json({ ok: true, voucher: novo });
}
