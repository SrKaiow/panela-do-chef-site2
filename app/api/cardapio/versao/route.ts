import { NextResponse } from "next/server";
import { getCardapio } from "@/lib/dados";

export const dynamic = "force-dynamic";

/** "Impressão digital" do cardápio: muda quando preço, item ou estoque mudam (o site avisa para recarregar). */
export async function GET() {
  const texto = JSON.stringify(await getCardapio());
  const bytes = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(texto));
  const v = [...new Uint8Array(bytes)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
  return NextResponse.json({ v }, { headers: { "Cache-Control": "no-store" } });
}
