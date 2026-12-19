/**
 * Ceia de Natal em inglês (para o público britânico dos anúncios).
 * Só traduz o que aparece na tela: o pedido continua indo para a cozinha em português.
 */
const D: Record<string, string> = {
  // Kits
  "até 3/4 pessoas": "serves 3–4",
  "até 7/9 pessoas": "serves 7–9",
  "10/15 pessoas": "serves 10–15",
  "1 Chester inteiro recheado": "1 whole stuffed Chester (Christmas chicken)",
  "1 Chester inteiro recheado com batatas e calabresa": "1 whole Chester stuffed with potatoes and calabresa sausage",
  "1 frango assado com batata e cebola": "1 roast chicken with potatoes and onions",
  "1 frango recheado": "1 stuffed chicken",
  "1kg de arroz (à grega ou branco)": "1kg rice (Greek-style or white)",
  "1kg de farofa temperada": "1kg seasoned farofa",
  "1kg de frango recheado": "1kg stuffed chicken",
  "1 frango inteiro recheado (~2,5kg)": "1 whole stuffed chicken (~2.5kg)",
  "1kg de maionese completa": "1kg Brazilian potato salad",
  "1kg de vinagrete (abacaxi ou tradicional)": "1kg vinaigrette salsa (pineapple or classic)",
  "2kg de arroz (branco ou à grega)": "2kg rice (white or Greek-style)",
  "2kg de cupim recheado": "2kg stuffed beef hump (cupim)",
  "2kg de farofa natalina com bacon": "2kg Christmas farofa with bacon",
  "2kg de maionese completa": "2kg Brazilian potato salad",
  "2kg de pernil com osso": "2kg bone-in roast pork leg (pernil)",
  "2kg de purê de banana-da-terra cremoso": "2kg creamy plantain mash",
  "2kg de vinagrete (tradicional ou de abacaxi)": "2kg vinaigrette salsa (classic or pineapple)",
  "3kg de arroz (branco ou à grega)": "3kg rice (white or Greek-style)",
  "3kg de arroz (natalino ou branco)": "3kg rice (Christmas or white)",
  "500g de farofa": "500g farofa",
  "500g de maionese completa": "500g Brazilian potato salad",
  "500g de vinagrete": "500g vinaigrette salsa",
  "Pudim tradicional de 1kg incluso": "1kg traditional pudim (flan) included",
  "Mousse de maracujá de 1kg incluso": "1kg passion fruit mousse included",
  "Salpicão completo": "Chicken salpicão salad",

  // Carnes por kg
  "Frango desossado recheado": "Stuffed boneless chicken",
  "Frango recheado": "Stuffed chicken",
  "Peru recheado": "Stuffed turkey",
  "Lombo recheado": "Stuffed pork loin",
  "Panceta recheada": "Stuffed pork belly",
  "Pernil temperado": "Seasoned pork leg (pernil)",
  "Leitão recheado": "Stuffed suckling pig",
  "Pernil desossado temperado": "Seasoned boneless pork leg",
  "Paleta de porco temperada": "Seasoned pork shoulder",
  "Costela desossada recheada": "Stuffed boneless beef ribs",
  "Costela tradicional (sem recheio)": "Traditional beef ribs (no stuffing)",
  "Fraldinha recheada": "Stuffed flank steak (fraldinha)",
  "Maminha recheada": "Stuffed rump tail (maminha)",
  "Picanha recheada": "Stuffed picanha",
  "Lagarto recheado": "Stuffed silverside (lagarto)",
  "peça inteira ~2,5kg": "whole piece ~2.5kg",
  "Peça inteira de aproximadamente 2,5kg, recheada e temperada.": "Whole piece of about 2.5kg, stuffed and seasoned.",
  "Cupim inteiro marinado": "Whole marinated beef hump (cupim)",
  "Preço por kg: escolha quantos kg no + e −.": "Price per kg: use + and − to choose how many kg.",
  "Sob consulta: fale com a gente no WhatsApp.": "Price on request: message us on WhatsApp.",

  // Doces
  "Chocotone recheado": "Filled chocolate panettone (Chocotone)",
  "O mais pedido! Chocotone de 1kg recheado: Ninho com Nutella, doce de leite, brigadeiro ou brigadeiro com Ninho.":
    "Our best seller! 1kg chocolate panettone filled with Ninho milk & Nutella, dulce de leche, brigadeiro or brigadeiro with Ninho.",
  "Travessa de morango ou uva": "Strawberry or grape trifle",
  "Camadas de creme, fruta e chocolate. Escolha morango ou uva. P (4 a 6 pessoas) £30 · G (10 a 12 pessoas) £60.":
    "Layers of cream, fruit and chocolate. Choose strawberry or grape. Small (serves 4–6) £30 · Large (serves 10–12) £60.",
  "Pudim tradicional": "Traditional pudim (Brazilian flan)",
  "Pudim de leite tradicional com calda de caramelo. Tamanho único.": "Classic milk flan with caramel sauce. One size.",
  "Mousse na travessa": "Mousse dish",
  "Mousse de maracujá na travessa": "Passion fruit mousse dish",
  "Travessa de 1kg de mousse de maracujá, feita pelo Chef. Cremosa e geladinha, perfeita para fechar a ceia.": "1kg dish of passion fruit mousse, made by the Chef. Creamy and chilled, perfect to finish the feast.",
  "Travessa de 1kg. Escolha o sabor: maracujá, morango, limão ou chocolate.": "1kg dish. Choose your flavour: passion fruit, strawberry, lime or chocolate.",
  "Mini cesta de Natal": "Mini Christmas hamper",
  "1 caixa com 3 pães de mel": "1 box of 3 honey cakes (pão de mel)",
  "1 Chocotone no pote com acessórios": "1 Chocotone pot with accessories",
  "1 caixa com 6 brigadeiros": "1 box of 6 brigadeiros",
  "Chocotone no pote": "Chocotone pot",
  "Ninho com Nutella, doce de leite ou brigadeiro.": "Ninho milk & Nutella, dulce de leche or brigadeiro.",
  "Brigadeiros 20g": "Brigadeiros 20g",
  "caixa": "box",
  "Brigadeiros de Ninho e tradicionais, decorados com carimbos natalinos. Caixa com 4 (£8), 6 (£10) ou 8 (£12).":
    "Ninho and classic brigadeiros, decorated with Christmas stamps. Box of 4 (£8), 6 (£10) or 8 (£12).",
  "Brigadeiro artesanal 40g": "Handmade brigadeiro 40g",
  "Brigadeiro tradicional de 40g na cúpula individual. Preço por unidade.": "Classic 40g brigadeiro in an individual dome. Price per piece.",
  "Pães de mel 80g": "Honey cakes 80g",
  "caixa com 3": "box of 3",
  "Caixa com 3 pães de mel cobertos com chocolate.": "Box of 3 chocolate-coated honey cakes.",

  // Porções
  "Arroz branco": "White rice",
  "Arroz à grega": "Greek-style rice",
  "Arroz natalino": "Christmas rice",
  "Farofa natalina": "Christmas farofa",
  "Vinagrete tradicional": "Classic vinaigrette salsa",
  "Vinagrete de abacaxi": "Pineapple vinaigrette salsa",
  "Maionese caseira completa": "Homemade Brazilian potato salad",
  "Salpicão de frango completo": "Chicken salpicão salad",
  "Salada tropical premium": "Premium tropical salad",
  "Tropeiro completo do Chef": "Chef's complete feijão tropeiro (Brazilian beans with bacon & farofa)",
  "1,5kg": "1.5kg",
  "Porção extra para a sua ceia.": "Extra portion for your feast.",
  "Escolha o tamanho: 1kg (£25) ou 2kg (£40).": "Choose the size: 1kg (£25) or 2kg (£40).",

  // Escolhas
  "Arroz": "Rice",
  "Vinagrete": "Vinaigrette salsa",
  "Recheio": "Filling",
  "Tamanho": "Size",
  "Caixa": "Box",
  "Sabor": "Flavour",
  "Fruta": "Fruit",
  "🥩 Quer mais carne? (cada + = 1kg)": "🥩 Want more meat? (each + = 1kg)",
  "Calabresa": "Calabresa sausage",
  "Queijo": "Cheese",
  "Cenoura": "Carrot",
  "Linguicinha": "Pork sausage",
  "Tempero do Chef": "Chef's seasoning",
  "P · 4 a 6 pessoas": "Small · serves 4–6",
  "G · 10 a 12 pessoas": "Large · serves 10–12",
  "Caixa com 4 unidades": "Box of 4",
  "Caixa com 6 unidades": "Box of 6",
  "Caixa com 8 unidades": "Box of 8",
  "Ninho com Nutella": "Ninho milk & Nutella",
  "Doce de leite": "Dulce de leche",
  "Brigadeiro com Ninho": "Brigadeiro with Ninho",
  "Maracujá": "Passion fruit",
  "Morango": "Strawberry",
  "Limão": "Lime",
  "Uva": "Grape",

  // Ponto da carne
  "Como quer receber a carne?": "How would you like your meat?",
  "Crua": "Raw",
  "Pré-assada": "Part-roasted",
  "Assada": "Fully roasted",
  "Recomendado": "Recommended",
  "Temperada, para você assar em casa": "Seasoned, ready for you to roast at home",
  "Só finalizar 25 a 30 min no forno: chega quente e suculenta na mesa": "Just finish 25–30 min in the oven: hot and juicy on the table",
  "Pronta para servir, sem usar o seu forno": "Ready to serve, no oven needed",
  // Datas e categorias
  "Quinta, 24/12 · véspera de Natal (à tarde)": "Thursday 24th December · Christmas Eve (afternoon)",
  "Ceia de Natal": "Christmas Feast",
};

/** Traduz um texto da ceia (inteiro, ou pedaço por pedaço separado por " · " / ", "). */
export function emIngles(s: string): string {
  if (!s) return s;
  if (D[s]) return D[s];
  const q = s.match(/^(\d+)× (.+)$/);
  if (q) return `${q[1]}× ${emIngles(q[2])}`;
  if (s.includes(" · ")) return s.split(" · ").map(emIngles).join(" · ");
  if (s.includes(", ")) return s.split(", ").map(emIngles).join(", ");
  const kv = s.match(/^([^:]+): (.+)$/);
  if (kv && D[kv[1]]) return `${D[kv[1]]}: ${emIngles(kv[2])}`;
  return s;
}

export type Idioma = "pt" | "en";
export const CHAVE_IDIOMA = "panela-idioma";

/** Idioma inicial: ?lang= na URL, depois o que a pessoa escolheu antes, depois o idioma do celular. */
export function idiomaInicial(): Idioma {
  try {
    const u = new URLSearchParams(window.location.search).get("lang");
    if (u === "en" || u === "pt") return u;
    const s = localStorage.getItem(CHAVE_IDIOMA);
    if (s === "en" || s === "pt") return s;
  } catch { /* sem armazenamento */ }
  return /^pt/i.test(navigator.language || "") ? "pt" : "en";
}

/** "Thursday 24 December, 2:00 pm" (horário de Londres). */
export function quandoEn(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Europe/London" });
}
