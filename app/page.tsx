import Loja from "@/components/Loja";
import BannerNatal from "@/components/BannerNatal";
import { ehItemNatal, encomendaAberta, mostrarBannerNatal } from "@/lib/natal";
import ContarVisita from "@/components/ContarVisita";
import PessoasOnline from "@/components/PessoasOnline";
import PedidoAndamento from "@/components/PedidoAndamento";
import { NaCozinha, SobreChef } from "@/components/Historia";
import { getAjustes, getCardapio, provedorCartao } from "@/lib/dados";
import { avisoAtivo, especiaisFuturos, pausaEfetiva, publicos, telefoneBonito, whatsappInternacional } from "@/lib/ajustes";
import AvisoFechadoHoje from "@/components/AvisoFechadoHoje";
import DadosGoogle from "@/components/DadosGoogle";
import SoColeta from "@/components/SoColeta";
import AvisoRetrospectiva from "@/components/AvisoRetrospectiva";
import { estadoLoja, horariosParaAgendar } from "@/lib/horario";

import Avaliacoes, { type Depoimento } from "@/components/Avaliacoes";
import avaliacoesJson from "@/data/avaliacoes.json";
import { listarAvaliacoes } from "@/lib/db";

// A página busca as avaliações aprovadas a cada visita.
export const dynamic = "force-dynamic";

async function depoimentos(): Promise<Depoimento[]> {
  const fixas: Depoimento[] = avaliacoesJson.fixas.map((d) => ({ ...d, local: d.local || null }));
  try {
    const novas = await listarAvaliacoes(true);
    return [
      ...novas.map((a) => ({ nome: a.nome, local: a.local, nota: a.nota, texto: a.texto, verificado: a.pedidoNumero != null, data: a.criadoEm, fotoPedido: a.foto ?? undefined, foto: a.avatar ?? undefined, assunto: a.assunto ?? undefined })),
      ...fixas,
    ];
  } catch {
    return fixas; // se o banco estiver fora do ar, o site continua mostrando as fixas
  }
}

export default async function Home() {
  const [lista, ajustes, cardapio] = await Promise.all([depoimentos(), getAjustes(), getCardapio()]);
  const loja = publicos(ajustes, provedorCartao());
  const agora = new Date();
  const estado = estadoLoja(ajustes.horarios, pausaEfetiva(ajustes, agora), agora, avisoAtivo(ajustes, agora)?.ate, especiaisFuturos(ajustes, agora));
  const horarios = horariosParaAgendar(ajustes.horarios, agora, 2, avisoAtivo(ajustes, agora)?.ate, especiaisFuturos(ajustes, agora));
  // A Ceia de Natal tem página própria (/natal): fica fora do cardápio do dia.
  const cardapioDoDia = { ...cardapio, categorias: cardapio.categorias.filter((c) => !ehItemNatal(c.id)), itens: cardapio.itens.filter((i) => !ehItemNatal(i.categoria)) };

  return (
    <>
      <DadosGoogle ajustes={ajustes} />
      {loja.soColeta && <SoColeta fechaAs={estado.aberto ? estado.fechaAs : null} abre={!estado.aberto && estado.proxima ? { quando: estado.proxima.quando, hora: estado.proxima.abre } : null} />}
      <ContarVisita />
      <AvisoRetrospectiva />
      <PessoasOnline />
      <PedidoAndamento />
      {mostrarBannerNatal() && <BannerNatal esgotada={!encomendaAberta()} />}
      <Loja cardapio={cardapioDoDia} loja={loja} estadoInicial={estado} horariosIniciais={horarios} pausado={pausaEfetiva(ajustes, agora)} />
      {loja.aviso && <AvisoFechadoHoje aviso={loja.aviso} />}
      <NaCozinha />
      <SobreChef />

      <Avaliacoes lista={lista} clientes={loja.clientesSatisfeitos} />

      <div className="bandeira" aria-hidden="true" />
      <footer className="rodape miolo">
        <div className="rodape-col">
          <img className="logo-rodape" src="/fotos/logo-panela-do-chef.png" alt="Panela do Chef" />
          <span>{loja.slogan}</span>
        </div>
        <div className="rodape-col">
          <span>
            WhatsApp: <a href={`https://wa.me/${whatsappInternacional(loja.telefone)}`} target="_blank" rel="noreferrer">{telefoneBonito(loja.telefone)}</a>
          </span>
          <span>
            E-mail: <a href={`mailto:${loja.email}`}>{loja.email}</a>
          </span>
          <span>
            Instagram: <a href={`https://instagram.com/${loja.instagram}`} target="_blank" rel="noreferrer">@{loja.instagram}</a>
          </span>
          {loja.grupoVip && (
            <span>
              Promoções primeiro no <a href={loja.grupoVip} target="_blank" rel="noreferrer">Grupo VIP do WhatsApp</a>
            </span>
          )}
          <span>Entregamos em {loja.regiao}</span>
          <span>
            <a href="/meu-pedido">📦 Localizar meu pedido</a> · <a href="/privacidade">Privacidade</a> · <a href="#cardapio">Alergênicos</a>
          </span>
          <span>© {new Date().getFullYear()} PANELA DO CHEF LTD · Empresa registrada na Inglaterra e País de Gales, nº 16939262</span>
        </div>
      </footer>
    </>
  );
}
