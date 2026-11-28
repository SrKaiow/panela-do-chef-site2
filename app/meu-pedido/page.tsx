import Link from "next/link";
import LocalizarPedido from "@/components/LocalizarPedido";

export const metadata = { title: "Localizar meu pedido | Panela do Chef", robots: { index: false } };

export default function PaginaMeuPedido() {
  return (
    <>
      <header className="topo">
        <div className="miolo">
          <Link href="/" style={{ textDecoration: "none" }}><img src="/fotos/logo-panela-do-chef.png" alt="Panela do Chef" style={{ width: 130, height: "auto", display: "block" }} /></Link>
          <h1 style={{ margin: 0, fontSize: "1.5rem" }}>Localizar meu pedido</h1>
          <p className="slogan" style={{ margin: 0 }}>Fechou a página sem querer? Coloque o telefone e o postcode que você usou no pedido.</p>
        </div>
      </header>
      <main className="miolo" style={{ display: "grid", gap: 18, paddingBlock: "24px 80px", maxWidth: 560 }}>
        <LocalizarPedido />
        <Link href="/" className="secundario" style={{ textAlign: "center", textDecoration: "none" }}>Voltar ao cardápio</Link>
      </main>
    </>
  );
}
