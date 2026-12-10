import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import netlify from "@netlify/vite-plugin";

const chessComProxy = {
  "/chesscom": {
    target: "https://api.chess.com",
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/chesscom/, ""),
    headers: { "User-Agent": "EgorChessTrainer/1.0 (personal training app)" },
  },
};

export default defineConfig({
  plugins: [react(), ...(process.env.E2E ? [] : [netlify()])],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: chessComProxy,
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
    proxy: chessComProxy,
  },
});
