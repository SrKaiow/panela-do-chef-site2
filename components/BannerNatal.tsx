/**
 * Banner da Ceia de Natal no topo da página inicial, de ponta a ponta. Leva para a página da ceia.
 * Depois que esgota, vira o aviso de "esgotamos" com o agradecimento do Chef.
 */
export default function BannerNatal({ esgotada = false }: { esgotada?: boolean }) {
  if (esgotada) {
    return (
      <a href="/natal" className="bn esgotada" aria-label="Ceia de Natal esgotada: veja o recado do Chef Kaio">
        <span className="bn-foto" aria-hidden="true" />
        <span className="bn-miolo">
          <span className="bn-noel" aria-hidden="true">🎄</span>
          <span className="bn-textos">
            <span className="bn-sobre">Ceia de Natal · Panela do Chef <span className="bn-selo">Esgotada</span></span>
            <strong className="bn-titulo">Esgotamos! Muito obrigado</strong>
            <span className="bn-sub">As encomendas da ceia estão encerradas e batemos o nosso recorde de vendas. Deus abençoe todos que fizeram o seu pedido! 🙏</span>
          </span>
          <span className="bn-botao">Ver recado do Chef <span aria-hidden="true">→</span></span>
        </span>
      </a>
    );
  }
  return (
    <a href="/natal" className="bn" aria-label="Ceia de Natal: monte o seu kit natalino">
      <span className="bn-foto" aria-hidden="true" />
      <span className="bn-miolo">
        <span className="bn-noel" aria-hidden="true">🎅</span>
        <span className="bn-textos">
          <span className="bn-sobre">Ceia de Natal · Panela do Chef</span>
          <strong className="bn-titulo">Monte o seu kit natalino</strong>
          <span className="bn-sub">Ceias completas: Chester, peru, pernil, carnes recheadas e porções. Encomendas até 20/12 às 17h · entrega grátis.</span>
        </span>
        <span className="bn-botao">Montar minha ceia <span aria-hidden="true">→</span></span>
      </span>
    </a>
  );
}
