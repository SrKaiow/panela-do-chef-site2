import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Chef Kaio na capa da revista Convida Marketing",
  description: "De Goiás a Londres: a trajetória do Chef Kaio Martins e da Panela do Chef, capa da revista Convida Marketing, edição 06 (julho de 2026).",
  alternates: { canonical: "/revista" },
  openGraph: { images: [{ url: "/fotos/revista/capa.webp", alt: "Chef Kaio na capa da revista Convida Marketing" }] },
};

/** Revista no site oficial da editora (FlipHTML5): a página 24 é a matéria. */
const REVISTA = "https://online.fliphtml5.com/convidamarketing/jndt/";

const TRAJETORIA = [
  { icone: "🇧🇷", titulo: "Caldas Novas, Goiás", texto: "Kaio Martins cresceu no interior de Goiás e se apaixonou pela cozinha ainda criança, preparando refeições em casa." },
  { icone: "✈️", titulo: "Rumo ao Reino Unido", texto: "Casado e pai de família, trocou o Brasil pela Inglaterra em busca de um futuro melhor. Os primeiros anos foram de adaptação: idioma novo, longe de casa e muito trabalho." },
  { icone: "👨‍🍳", titulo: "Experiência internacional", texto: "Estudou, aprendeu inglês e passou por cozinhas como Preto Restaurant, Fogo de Chão, um restaurante italiano com 3 estrelas Michelin e o Tucano Brazilian Restaurant, em Dublin." },
  { icone: "🍲", titulo: "Nasce a Panela do Chef", texto: "O primeiro espaço abriu no mercado de Tooting Broadway, em Londres. Hoje a Panela do Chef tem cozinha própria e delivery, e atende brasileiros, ingleses e gente do mundo todo." },
  { icone: "📖", titulo: "Além da cozinha", texto: "No Instagram @ochefkaio ele divide a rotina e a paixão pela gastronomia, e criou um e-book com mais de 500 receitas." },
];

export default function Revista() {
  return (
    <main className="rv">
      <header className="rv-topo">
        <a href="/" className="rv-voltar">← Voltar para o cardápio</a>
        <a href="/"><img src="/fotos/logo-panela-do-chef.png" alt="Panela do Chef" className="rv-logo" /></a>
      </header>

      <section className="rv-hero">
        <div className="rv-hero-texto">
          <span className="tag promo">Na capa</span>
          <h1>De Goiás <em>a Londres</em></h1>
          <p className="rv-sub">
            O Chef Kaio é capa da <strong>revista Convida Marketing</strong> (edição 06, julho de 2026), com a história de como ele
            construiu uma marca de gastronomia brasileira no Reino Unido.
          </p>
          <div className="rv-acoes">
            <a className="botao" href="#materia">Ler a matéria</a>
            <a className="botao vazado" href={`${REVISTA}#p=24`} target="_blank" rel="noopener noreferrer">Abrir a revista ↗</a>
          </div>
        </div>
        <a className="rv-capa" href="/fotos/revista/capa.webp" target="_blank" rel="noopener">
          <img src="/fotos/revista/capa.webp" alt="Capa da revista Convida Marketing, edição 06, com o Chef Kaio" />
        </a>
      </section>

      <section className="rv-bloco">
        <p className="olho">A trajetória em resumo</p>
        <ol className="rv-linha">
          {TRAJETORIA.map((t) => (
            <li key={t.titulo}>
              <span className="rv-icone" aria-hidden="true">{t.icone}</span>
              <div><h2>{t.titulo}</h2><p>{t.texto}</p></div>
            </li>
          ))}
        </ol>
        <blockquote className="rv-frase">
          “Cozinhar faz parte de quem eu sou.”
          <cite>Kaio Martins, na revista Convida Marketing</cite>
        </blockquote>
      </section>

      <section className="rv-bloco" id="materia">
        <p className="olho">A matéria</p>
        <h2 className="titulo-secao">Leia <em>página por página</em></h2>
        <p className="rv-dica">Toque numa página para abrir em tamanho grande e ler com calma.</p>
        <div className="rv-paginas">
          {[
            { src: "/fotos/revista/capa.webp", alt: "Capa da revista" },
            { src: "/fotos/revista/pagina-1.webp", alt: "Página 1 da matéria: De Goiás a Londres" },
            { src: "/fotos/revista/pagina-2.webp", alt: "Página 2 da matéria: O nascimento do Panela do Chef" },
          ].map((p) => (
            <a key={p.src} href={p.src} target="_blank" rel="noopener"><img src={p.src} alt={p.alt} loading="lazy" /><span>Toque para ampliar</span></a>
          ))}
        </div>
      </section>

      <section className="rv-bloco">
        <p className="olho">Revista digital</p>
        <h2 className="titulo-secao">Folheie a <em>edição completa</em></h2>
        <p className="rv-dica">A revista oficial da Convida Marketing: dá para virar as páginas e dar zoom.</p>
        <div className="rv-livro">
          <iframe src={`${REVISTA}#p=24`} title="Revista Convida Marketing, edição 06: matéria sobre o Chef Kaio" loading="lazy" allowFullScreen />
        </div>
        <a className="botao vazado rv-cheia" href={`${REVISTA}#p=24`} target="_blank" rel="noopener noreferrer">Abrir em tela cheia ↗</a>
      </section>

      <section className="rv-fim">
        <h2>Agora é a sua vez de <em>provar</em></h2>
        <p>O sabor que levou o Chef Kaio à capa, feito na hora e entregue na sua porta.</p>
        <a className="botao" href="/#cardapio">Ver o cardápio →</a>
      </section>
    </main>
  );
}
