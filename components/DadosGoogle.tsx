import type { Ajustes } from "@/lib/ajustes";

const DIAS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * Ficha do restaurante para o Google (schema.org): nome, endereço em Epsom, horários, área de entrega,
 * cardápio e pedido online. É o que ajuda a aparecer em "brazilian food near me" e no mapa.
 */
export default function DadosGoogle({ ajustes }: { ajustes: Ajustes }) {
  const dados = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    "@id": "https://paneladochef.co.uk/#restaurante",
    name: "Panela do Chef",
    alternateName: "Panela do Chef Epsom",
    description: "Brazilian food and açaí delivery in Epsom, Surrey, by Chef Kaio.",
    url: "https://paneladochef.co.uk/",
    image: ["https://paneladochef.co.uk/fotos/chef-kaio-flambando.jpg", "https://paneladochef.co.uk/icon-512.png"],
    logo: "https://paneladochef.co.uk/icon-512.png",
    telephone: "+44" + ajustes.telefone.replace(/\D/g, "").replace(/^0/, ""),
    email: ajustes.email,
    servesCuisine: ["Brazilian", "Açaí", "Street food"],
    priceRange: "££",
    currenciesAccepted: "GBP",
    paymentAccepted: "Cash, Credit Card, Apple Pay, Google Pay",
    menu: "https://paneladochef.co.uk/#cardapio",
    acceptsReservations: false,
    address: { "@type": "PostalAddress", addressLocality: "Epsom", addressRegion: "Surrey", postalCode: ajustes.entrega.cozinha.postcode, addressCountry: "GB" },
    geo: { "@type": "GeoCoordinates", latitude: ajustes.entrega.cozinha.lat, longitude: ajustes.entrega.cozinha.lng },
    areaServed: ["Epsom", "Ewell", "Stoneleigh", "Worcester Park", "Chessington", "Sutton", "Cheam", "Leatherhead", "Ashtead", "Banstead", "Tolworth", "Surbiton"].map((n) => ({ "@type": "Place", name: n })),
    openingHoursSpecification: ajustes.horarios.flatMap((h, i) => (h ? [{ "@type": "OpeningHoursSpecification", dayOfWeek: DIAS[i], opens: h[0], closes: h[1] }] : [])),
    sameAs: [`https://www.instagram.com/${ajustes.instagram}`],
    potentialAction: { "@type": "OrderAction", target: { "@type": "EntryPoint", urlTemplate: "https://paneladochef.co.uk/", actionPlatform: ["http://schema.org/DesktopWebPlatform", "http://schema.org/MobileWebPlatform"] }, deliveryMethod: ["http://purl.org/goodrelations/v1#DeliveryModeOwnFleet", "http://purl.org/goodrelations/v1#DeliveryModePickUp"] },
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(dados) }} />;
}
