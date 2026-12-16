import type { RequestHandler } from "express";
import type { Config } from "../config.ts";
import { validatePdf } from "../middleware/upload.ts";
import { generatePortfolio } from "../services/portfolio-service.ts";
import { HttpError } from "../utils/http-error.ts";

export function createPortfolioController(config: Config): RequestHandler {
  return async (req, res) => {
    const file = req.file;
    delete req.file;
    if (!file) throw new HttpError(400, "FILE_REQUIRED", "Upload one PDF in the resume field.");
    validatePdf(file.buffer);
    const abort = new AbortController();
    const onClose = () => abort.abort();
    res.once("close", onClose);
    try {
      if (res.destroyed) return;
      const result = await generatePortfolio(file.buffer, config, abort.signal);
      if (!res.destroyed) res.json({ success: true, data: result });
    } finally {
      res.removeListener("close", onClose);
    }
  };
}
