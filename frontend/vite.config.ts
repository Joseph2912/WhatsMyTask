import path from "path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    proxy: {
      "/messages": "http://localhost:3001",
      "/analyze":  "http://localhost:3001",
      "/tasks":    "http://localhost:3001",
      "/eod":      "http://localhost:3001",
      "/usage":    "http://localhost:3001",
      "/ping":     "http://localhost:3001",
    },
  },
})
