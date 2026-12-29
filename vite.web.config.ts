import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  root: "src/web",
  publicDir: false,
  build: {
    outDir: "../../web-dist",
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:8787",
      "/auth": "http://127.0.0.1:8787",
      "/mcp": "http://127.0.0.1:8787",
      "/sandbox": "http://127.0.0.1:8787",
      "/dev-oidc": "http://127.0.0.1:8787",
    },
  },
});
