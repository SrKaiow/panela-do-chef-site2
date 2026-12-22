import { NextResponse } from "next/server";
import { getAjustes } from "@/lib/dados";
import { estadoLoja, horariosParaAgendar } from "@/lib/horario";
import { avisoAtivo, especiaisFuturos, pausaEfetiva } from "@/lib/ajustes";

export const dynamic = "force-dynamic";

/** Aberto ou fechado agora, e os horários para agendar. A loja consulta a cada minuto. */
export async function GET() {
  const a = await getAjustes();
  return NextResponse.json(
    { estado: estadoLoja(a.horarios, pausaEfetiva(a), new Date(), avisoAtivo(a)?.ate, especiaisFuturos(a)), horarios: horariosParaAgendar(a.horarios, new Date(), 2, avisoAtivo(a)?.ate, especiaisFuturos(a)), aviso: avisoAtivo(a) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
