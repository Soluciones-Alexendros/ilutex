import { defineConfig } from "vite";

export default defineConfig({
  root: "src",
  publicDir: "../public",
  clearScreen: false,
  // Loopback explícito: no exponer el servidor de desarrollo a la red.
  server: { host: "127.0.0.1", port: 1420, strictPort: true },
  build: { outDir: "../dist", emptyOutDir: true },
});