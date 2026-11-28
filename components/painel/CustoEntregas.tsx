"use client";

import { useEffect, useState } from "react";
import type { Relatorio } from "@/lib/db";
import { custoPorMilha, dieselPorMilha, milhasRodadas, montarSaidas, VEICULO_PADRAO, type Veiculo } from "@/lib/veiculo";

/**
 * Consumo do carro: quanto cada entrega custa de diesel (e desgaste) e se a taxa cobrada compensa.
 * Conta por entrega como ida e volta separada (pior caso): quando junta várias na mesma rota, sai mais barato.
 */
const gbp = (p: number) => (p < 0 ? "-£" : "£") + (Math.abs(p) / 100).toFixed(2);
const FAIXAS = [
  { ate: 1, rotulo: "até 1 mi" }, { ate: 2, rotulo: "1 a 2 mi" }, { ate: 3, rotulo: "2 a 3 mi" },
  { ate: 5, rotulo: "3 a 5 mi" }, { ate: 99, rotulo: "mais de 5 mi" },
];
type Aviso = (a: { tipo: "ok" | "erro"; texto: string }) => void;

export default function CustoEntregas({ rel, avisar }: { rel: Relatorio; avisar: Aviso }) {
  const [v, setV] = useState<Veiculo>(VEICULO_PADRAO);
  const [form, setForm] = useState({ precoLitro: "", milhasPorLitro: "", desgastePorMilha: "" });
  const [editando, setEditando] = useState(false);
  const [lista, setLista] = useState(false);

  useEffect(() => {
    fetch("/api/painel/veiculo", { cache: "no-store" }).then((r) => r.json()).then((d) => { if (d.precoLitro) setV(d); }).catch(() => {});
  }, []);

  async function salvar() {
    try {
      const r = await fetch("/api/painel/veiculo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...v, ...Object.fromEntries(Object.entries(form).filter(([, x]) => x !== "")) }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      setV(d); setEditando(false);
      avisar({ tipo: "ok", texto: "Dados do carro salvos." });
    } catch (e) {
      avisar({ tipo: "erro", texto: e instanceof Error ? e.message : "Não consegui salvar." });
    }
  }

  const porMilha = custoPorMilha(v);
  const linhas = rel.entregas.map((e) => {
    const mi = milhasRodadas(e.milhas, v);
    const diesel = mi * dieselPorMilha(v);
    const custo = mi * porMilha;
    return { ...e, mi, diesel, custo, sobra: e.taxa - custo };
  });
  // Conta real: por saída do carro (várias entregas na mesma viagem).
  const saidas = montarSaidas(rel.entregas, rel.cozinha, v);
  const miSaidas = saidas.reduce((s, x) => s + x.milhas, 0);
  const dieselSaidas = miSaidas * dieselPorMilha(v);
  const custoSaidas = miSaidas * porMilha;
  const taxasTotal = rel.entregas.reduce((s, e) => s + e.taxa, 0);
  const NOMES_DIA = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
  const porDia = rel.dias.map((d, i) => {
    const ss = saidas.filter((s) => s.data === d.data);
    const peds = ss.reduce((n, s) => n + s.pedidos.length, 0);
    const custo = ss.reduce((n, s) => n + s.milhas, 0) * porMilha;
    const taxas = ss.reduce((n, s) => n + s.pedidos.reduce((t, p) => t + p.taxa, 0), 0);
    return { dia: NOMES_DIA[i], saidas: ss.length, pedidos: peds, custo, taxas, vendas: d.total };
  });
  const soma = (k: "mi" | "diesel" | "custo" | "taxa" | "sobra") => linhas.reduce((s, l) => s + l[k], 0);
  const dieselLancado = rel.gastos.filter((g) => /combust|diesel|gasolina|shell|bp|esso/i.test(g.categoria + " " + g.descricao)).reduce((s, g) => s + g.valor, 0);
  const faixas = FAIXAS.map((f, i) => {
    const de = i ? FAIXAS[i - 1].ate : 0;
    const ls = linhas.filter((l) => l.milhas > de && l.milhas <= f.ate || (i === 0 && l.milhas === 0));
    // custo de uma entrega no meio da faixa (para as faixas sem entrega também)
    const meio = Math.min((de + Math.min(f.ate, 8)) / 2, 7);
    return { ...f, n: ls.length, taxaMedia: ls.length ? ls.reduce((s, l) => s + l.taxa, 0) / ls.length : null, custoTipico: milhasRodadas(meio, v) * porMilha };
  });

  return (
    <section className="sq-cartao">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <strong>🚗 Consumo do carro nas entregas</strong>
        <button className="sq-btn" onClick={() => { setForm({ precoLitro: String(v.precoLitro), milhasPorLitro: String(v.milhasPorLitro), desgastePorMilha: String(v.desgastePorMilha) }); setEditando(!editando); }}>
          {editando ? "Fechar" : "⚙ Dados do carro"}
        </button>
      </div>
      <p className="sq-sub" style={{ margin: 0 }}>
        Diesel a <strong>£{v.precoLitro.toFixed(2)}/L</strong> · <strong>{v.milhasPorLitro} milhas por litro</strong> (≈ {Math.round(20 / v.precoLitro * v.milhasPorLitro)} milhas com £20) · desgaste {gbp(v.desgastePorMilha * 100)}/milha
        {" "}→ cada milha custa <strong>{gbp(porMilha)}</strong> ({gbp(dieselPorMilha(v))} de diesel).
      </p>

      {editando && (
        <div className="rel-form">
          <label className="sq-campo">Diesel £/litro<input inputMode="decimal" value={form.precoLitro} onChange={(e) => setForm({ ...form, precoLitro: e.target.value })} /></label>
          <label className="sq-campo">Milhas por litro<input inputMode="decimal" value={form.milhasPorLitro} onChange={(e) => setForm({ ...form, milhasPorLitro: e.target.value })} /></label>
          <label className="sq-campo">Desgaste £/milha (pneu, óleo, revisão)<input inputMode="decimal" value={form.desgastePorMilha} onChange={(e) => setForm({ ...form, desgastePorMilha: e.target.value })} /></label>
          <button className="sq-btn sq-btn-primario" onClick={salvar}>Salvar</button>
          <p className="sq-sub" style={{ gridColumn: "1 / -1", margin: 0 }}>Dica: milhas por litro = milhas que você rodou com um tanque ÷ litros que colocou. Ex.: £20 a £1,90 = 10,5 L; se rodou 110 milhas, são 10,5 mi/L.</p>
        </div>
      )}

      <section className="sq-metricas" aria-label="Pedidos da semana">
        <div className="sq-cartao"><span className="sq-rotulo">Pedidos</span><strong className="num">{rel.totais.pedidos}</strong><span className="sq-sub">🚗 {rel.entregas.length} entregas + 🏠 {rel.coletas} coletas</span></div>
        <div className="sq-cartao"><span className="sq-rotulo">Saídas com o carro</span><strong className="num">{saidas.length}</strong><span className="sq-sub">média de {saidas.length ? (rel.entregas.length / saidas.length).toFixed(1) : "0"} pedidos por saída</span></div>
        <div className="sq-cartao"><span className="sq-rotulo">Rodou nas entregas</span><strong className="num">≈ {miSaidas.toFixed(0)} mi</strong><span className="sq-sub">diesel ≈ <strong>{gbp(dieselSaidas)}</strong> + {gbp(custoSaidas - dieselSaidas)} de desgaste</span></div>
        <div className={"sq-cartao rel-resultado " + (taxasTotal - custoSaidas >= 0 ? "pos" : "neg")}><span className="sq-rotulo">Sobra real das entregas</span><strong className="num">{gbp(taxasTotal - custoSaidas)}</strong><span className="sq-sub">taxas {gbp(taxasTotal)} − carro · {rel.entregas.length ? gbp(custoSaidas / rel.entregas.length) : "—"} por pedido</span></div>
      </section>

      <div className="sq-tabela-caixa">
        <table className="sq-tabela">
          <thead><tr><th>Dia</th><th className="direita">Saídas</th><th className="direita">Entregas</th><th className="direita">Custo do carro</th><th className="direita">Taxas</th><th className="direita">Vendas</th></tr></thead>
          <tbody>
            {porDia.map((d) => (
              <tr key={d.dia}><td>{d.dia}</td><td className="direita num">{d.saidas || "—"}</td><td className="direita num">{d.pedidos || "—"}</td><td className="direita num">{d.saidas ? gbp(d.custo) : "—"}</td><td className="direita num">{d.saidas ? gbp(d.taxas) : "—"}</td><td className="direita num">{d.vendas ? gbp(d.vendas) : "—"}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="sq-sub" style={{ margin: 0 }}>Saída = cada vez que o carro sai: pedidos que saíram até 15 min um do outro contam como a mesma viagem (cozinha → clientes → cozinha).</p>

      <strong style={{ marginTop: 6 }}>Se cada entrega fosse uma viagem sozinha (pior caso)</strong>
      <section className="sq-metricas" aria-label="Resumo do carro">
        <div className="sq-cartao"><span className="sq-rotulo">Entregas</span><strong className="num">{linhas.length}</strong><span className="sq-sub">≈ {soma("mi").toFixed(0)} milhas (ida e volta)</span></div>
        <div className="sq-cartao"><span className="sq-rotulo">Diesel das entregas</span><strong className="num rel-vermelho">{gbp(soma("diesel"))}</strong><span className="sq-sub">+ {gbp(soma("custo") - soma("diesel"))} de desgaste</span></div>
        <div className="sq-cartao"><span className="sq-rotulo">Taxas cobradas</span><strong className="num rel-verde">{gbp(soma("taxa"))}</strong><span className="sq-sub">média {linhas.length ? gbp(soma("taxa") / linhas.length) : "—"} por entrega</span></div>
        <div className={"sq-cartao rel-resultado " + (soma("sobra") >= 0 ? "pos" : "neg")}><span className="sq-rotulo">Sobra das entregas</span><strong className="num">{gbp(soma("sobra"))}</strong><span className="sq-sub">taxas − diesel − desgaste</span></div>
      </section>
      <p className="sq-sub" style={{ margin: 0 }}>
        Diesel lançado nos gastos desta semana: <strong>{gbp(dieselLancado)}</strong>
        {dieselLancado > 0 && soma("diesel") > 0 ? ` (as entregas explicam uns ${Math.min(100, Math.round(soma("diesel") / dieselLancado * 100))}%: o resto é ida ao mercado, uso pessoal, etc.)` : ""}.
      </p>

      <div className="sq-tabela-caixa">
        <table className="sq-tabela">
          <thead><tr><th>Distância</th><th className="direita">Entregas</th><th className="direita">Taxa média cobrada</th><th className="direita">Custo do carro</th><th className="direita">Sobra</th></tr></thead>
          <tbody>
            {faixas.map((f) => {
              const sobra = f.taxaMedia != null ? f.taxaMedia - f.custoTipico : null;
              return (
                <tr key={f.rotulo}>
                  <td>{f.rotulo}</td>
                  <td className="direita num">{f.n || "—"}</td>
                  <td className="direita num">{f.taxaMedia != null ? gbp(f.taxaMedia) : "—"}</td>
                  <td className="direita num">≈ {gbp(f.custoTipico)}</td>
                  <td className={"direita num " + (sobra == null ? "" : sobra >= 0 ? "rel-verde" : "rel-vermelho")}>{sobra == null ? "—" : gbp(sobra)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="sq-sub" style={{ margin: 0 }}>
        A conta é por entrega, como se cada uma fosse uma viagem de ida e volta (rua ≈ {v.fatorEstrada}× a linha reta). Quando você junta várias entregas na mesma rota, o custo real cai.
        Ela não inclui o seu tempo, o seguro nem o imposto do carro.
      </p>

      {linhas.length > 0 && (
        <>
          <button className="sq-link" onClick={() => setLista(!lista)}>{lista ? "Esconder" : "Ver"} entrega por entrega</button>
          {lista && (
            <div className="sq-tabela-caixa">
              <table className="sq-tabela">
                <thead><tr><th>Pedido</th><th className="direita">Distância</th><th className="direita">Rodado</th><th className="direita">Diesel</th><th className="direita">Custo total</th><th className="direita">Taxa</th><th className="direita">Sobra</th></tr></thead>
                <tbody>
                  {linhas.map((l) => (
                    <tr key={l.numero}>
                      <td>#{l.numero} <span className="sq-sub">{l.data.slice(8)}/{l.data.slice(5, 7)}</span></td>
                      <td className="direita num">{l.milhas.toFixed(1)} mi</td>
                      <td className="direita num">{l.mi.toFixed(1)} mi</td>
                      <td className="direita num">{gbp(l.diesel)}</td>
                      <td className="direita num">{gbp(l.custo)}</td>
                      <td className="direita num">{l.taxa ? gbp(l.taxa) : "grátis"}</td>
                      <td className={"direita num " + (l.sobra >= 0 ? "rel-verde" : "rel-vermelho")}>{gbp(l.sobra)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
