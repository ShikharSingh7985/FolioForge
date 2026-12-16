import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4317";
const apiURL = "http://127.0.0.1:4301";
const serverOptions = {
  cwd: fileURLToPath(new URL("..", import.meta.url)),
  reuseExistingServer: !process.env.CI,
  timeout: 30000,
};

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  use: {
    baseURL,
    browserName: "chromium",
    channel: process.env.FOLIOFORGE_BROWSER_CHANNEL || undefined,
    viewport: { width: 1440, height: 960 },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      ...serverOptions,
      command: "npm run start -w backend",
      url: apiURL + "/api/health",
      env: { HOST: "127.0.0.1", PORT: "4301", CORS_ORIGINS: baseURL },
    },
    {
      ...serverOptions,
      command: "npm run preview -w frontend -- --port 4317",
      url: baseURL + "/api/health",
      env: { FOLIOFORGE_API_PROXY_TARGET: apiURL },
    },
  ],
});
