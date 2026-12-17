import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const portfolioMotionModule = "virtual:portfolio-motion";
const portfolioMotionFile = fileURLToPath(new URL("./src/portfolio/portfolio-motion.js", import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "FOLIOFORGE_");
  const proxy = {
    "/api": { target: env.FOLIOFORGE_API_PROXY_TARGET || "http://127.0.0.1:3001", changeOrigin: true },
  };
  return {
    plugins: [react(), tailwindcss(), {
      name: "folioforge-portfolio-motion",
      resolveId(id) {
        if (id === portfolioMotionModule) return "\0" + id;
      },
      load(id) {
        if (id !== "\0" + portfolioMotionModule) return;
        this.addWatchFile(portfolioMotionFile);
        const script = readFileSync(portfolioMotionFile, "utf8").replace(/\r\n?/gu, "\n");
        const hash = "sha256-" + createHash("sha256").update(script).digest("base64");
        return "export default " + JSON.stringify({ script, hash }) + ";";
      },
    }],
    server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy },
    preview: { host: "127.0.0.1", port: 5173, strictPort: true, proxy },
  };
});
