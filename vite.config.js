import { defineConfig } from "vite";
import { resolve } from "node:path";
import { pageLayout } from "./src/site/layout.js";

const pages = [
  "index.html", "servicios/index.html", "experiencia-3d/index.html",
  "bombeo-solar/index.html", "obras/index.html", "testimonios/index.html",
  "empresa/index.html", "zonas/index.html", "consulta/index.html", "visor/index.html",
  "404.html",
];

export default defineConfig(() => ({
  plugins: [
    {
      name: "emana-layout",
      transformIndexHtml(html) {
        return pageLayout(html);
      },
    },
  ],
  appType: "mpa",
  server: { port: 5173, strictPort: true },
  build: { rollupOptions: { input: pages.map((page) => resolve(page)) } },
}));
