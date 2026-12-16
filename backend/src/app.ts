import cors from "cors";
import express from "express";
import type { Config } from "./config.ts";
import { readConfig } from "./config.ts";
import { errorHandler, notFound } from "./middleware/errors.ts";
import { createApiRouter } from "./routes/api.ts";
import { HttpError } from "./utils/http-error.ts";

export function createApp(config: Config = readConfig()) {
  const app = express();
  app.disable("x-powered-by");
  app.set("json escape", true);
  app.use((_req, res, next) => {
    res.set({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      "Referrer-Policy": "no-referrer",
    });
    next();
  });
  app.use(cors({
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type"],
    origin(origin, callback) {
      if (!origin) return callback(null, false);
      if (config.origins.has(origin)) return callback(null, true);
      callback(new HttpError(403, "ORIGIN_NOT_ALLOWED", "This browser origin is not allowed."));
    },
  }));
  app.use("/api", createApiRouter(config));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
