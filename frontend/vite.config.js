import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "./", // caminhos relativos: a mesma build serve local e no GitHub Pages (D23)
  server: {
    fs: { allow: [".."] }, // permite importar ../shared/canonical-url.js
  },
});
