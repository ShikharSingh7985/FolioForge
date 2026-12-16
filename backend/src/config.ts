import { z } from "zod";

export type Config = ReturnType<typeof readConfig>;

const integer = (minimum: number, maximum: number, fallback: number) =>
  z.coerce.number().int().min(minimum).max(maximum).default(fallback);

const envSchema = z.object({
  HOST: z.string().trim().min(1).default("127.0.0.1"),
  PORT: integer(1, 65535, 3001),
  CORS_ORIGINS: z.string().default("http://localhost:5173,http://127.0.0.1:5173"),
  MAX_UPLOAD_MB: integer(1, 20, 5),
  MAX_PDF_PAGES: integer(1, 40, 12),
  MAX_TEXT_CHARS: integer(1000, 250000, 80000),
  PROCESSING_TIMEOUT_MS: integer(100, 30000, 8000),
  UPLOAD_TIMEOUT_MS: integer(1000, 60000, 15000),
  MAX_CONCURRENT_UPLOADS: integer(1, 8, 2),
});

export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error("Invalid configuration for " + parsed.error.issues.map((issue) => issue.path[0]).join(", "));
  }
  const values = parsed.data;
  const origins = new Set<string>();
  for (const entry of values.CORS_ORIGINS.split(",").map((value) => value.trim()).filter(Boolean)) {
    const url = URL.parse(entry);
    if (!url || !["http:", "https:"].includes(url.protocol) || url.origin !== entry || url.hostname.includes("*")) {
      throw new Error("CORS_ORIGINS must contain exact HTTP(S) origins without a trailing slash.");
    }
    origins.add(url.origin);
  }
  return {
    host: values.HOST,
    port: values.PORT,
    origins,
    maxUploadBytes: values.MAX_UPLOAD_MB * 1024 * 1024,
    maxPages: values.MAX_PDF_PAGES,
    maxTextChars: values.MAX_TEXT_CHARS,
    processingTimeoutMs: values.PROCESSING_TIMEOUT_MS,
    uploadTimeoutMs: values.UPLOAD_TIMEOUT_MS,
    maxConcurrentUploads: values.MAX_CONCURRENT_UPLOADS,
  };
}
