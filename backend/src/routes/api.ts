import { Router } from "express";
import type { Config } from "../config.ts";
import { createPortfolioController } from "../controllers/portfolio-controller.ts";
import { createResumeUpload } from "../middleware/upload.ts";

export function createApiRouter(config: Config): Router {
  const router = Router();
  router.get("/health", (_req, res) => {
    res.json({ success: true, data: { status: "ok" } });
  });
  router.post("/portfolio/generate", createResumeUpload(config), createPortfolioController(config));
  return router;
}
