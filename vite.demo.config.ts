import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  root: "src/demo",
  base: "/pagewright/",
  publicDir: false,
  build: {
    outDir: "../../demo-dist",
    emptyOutDir: true,
  },
});
