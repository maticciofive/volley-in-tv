import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { splitFeedPlugin } from "./scripts/split-feed.mjs";

export default defineConfig({
  // GitHub Pages usa la sottocartella, il Worker Cloudflare (WORKERS_CI) la radice del dominio.
  base: process.env.WORKERS_CI ? "/" : "/volley-in-tv/",
  plugins: [react(), tailwindcss(), splitFeedPlugin()],
  server: { port: 3000, strictPort: true },
});
