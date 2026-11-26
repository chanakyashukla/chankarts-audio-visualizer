import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// ChankArts Audio Visualizer - Vite configuration.
// Tauri expects a fixed dev port; the window talks to 127.0.0.1 only.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
    host: "127.0.0.1",
  },
  envPrefix: ["VITE_", "TAURI_"],
  build: {
    target: "es2021",
    minify: "esbuild",
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
  },
});
