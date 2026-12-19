import type { MetadataRoute } from "next";

/** Mapa do site para o Google (paneladochef.co.uk/sitemap.xml). */
export default function sitemap(): MetadataRoute.Sitemap {
  const agora = new Date();
  return [
    { url: "https://paneladochef.co.uk/", lastModified: agora, changeFrequency: "daily", priority: 1 },
    { url: "https://paneladochef.co.uk/natal", lastModified: agora, changeFrequency: "weekly", priority: 0.8 },
    { url: "https://paneladochef.co.uk/revista", lastModified: agora, changeFrequency: "monthly", priority: 0.6 },
    { url: "https://paneladochef.co.uk/privacidade", lastModified: agora, changeFrequency: "yearly", priority: 0.2 },
  ];
}
