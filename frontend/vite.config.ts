import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const api = process.env.API_TARGET ?? "http://127.0.0.1:4000";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // One origin in development, as in production behind a proxy, so cookies behave the same.
    proxy: {
      "/api": api,
      "/socket.io": { target: api, ws: true },
    },
  },
});
