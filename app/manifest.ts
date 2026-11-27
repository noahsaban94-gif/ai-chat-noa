import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/chat",
    name: "נועה — מדריכת הדלפק החכמה | ח. סבן",
    short_name: "נועה AI",
    description: "העוזרת האישית ומדריכת הדלפק החכמה של ח. סבן חומרי בניין (1994) בע״מ",
    start_url: "/chat",
    scope: "/",
    dir: "rtl",
    lang: "he",
    display: "standalone",
    background_color: "#fafaf9",
    theme_color: "#ffffff",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  }
}
