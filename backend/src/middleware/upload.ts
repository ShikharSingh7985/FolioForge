import { extname } from "node:path";
import type { RequestHandler } from "express";
import multer from "multer";
import type { Config } from "../config.ts";
import { HttpError } from "../utils/http-error.ts";

export function createResumeUpload(config: Config): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.maxUploadBytes, files: 1, fields: 0, parts: 1, fieldNameSize: 32 },
    fileFilter(_req, file, callback) {
      if (file.mimetype.toLowerCase() !== "application/pdf" || extname(file.originalname).toLowerCase() !== ".pdf") {
        callback(new HttpError(415, "PDF_REQUIRED", "Upload a .pdf file with the application/pdf media type."));
      } else {
        callback(null, true);
      }
    },
  }).single("resume");
  const maxBodyBytes = config.maxUploadBytes + 64 * 1024;
  const tooLarge = () => new HttpError(413, "UPLOAD_TOO_LARGE", "The upload exceeds the allowed size.");
  let active = 0;

  return (req, res, next) => {
    if (!req.is("multipart/form-data")) {
      return next(new HttpError(415, "MULTIPART_REQUIRED", "Send multipart/form-data with a PDF in the resume field."));
    }
    if (Number(req.get("content-length")) > maxBodyBytes) {
      res.set("Connection", "close");
      return next(tooLarge());
    }
    if (active >= config.maxConcurrentUploads) {
      res.set({ "Retry-After": "1", Connection: "close" });
      return next(new HttpError(503, "UPLOAD_BUSY", "The server is processing other resumes. Try again shortly."));
    }
    active++;
    let done = false;
    let bytes = 0;
    const abort = (error: HttpError) => {
      if (done || res.destroyed) return;
      stopWatching();
      req.unpipe();
      req.resume();
      res.set("Connection", "close");
      next(error);
    };
    const count = (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > maxBodyBytes) abort(tooLarge());
    };
    const timer = setTimeout(() => abort(new HttpError(408, "UPLOAD_TIMEOUT", "The upload took too long. Please try again.")),
      config.uploadTimeoutMs);
    const stopWatching = () => {
      done = true;
      clearTimeout(timer);
      req.removeListener("data", count);
    };
    req.on("data", count);
    res.once("close", () => {
      stopWatching();
      active--;
    });
    upload(req, res, (error?: unknown) => {
      if (done || res.destroyed) return;
      stopWatching();
      if (error) return next(error);
      if (!req.file) return next(new HttpError(400, "FILE_REQUIRED", "Upload one PDF in the resume field."));
      next();
    });
  };
}

export function validatePdf(buffer: Buffer): void {
  if (!buffer.length) throw new HttpError(400, "EMPTY_UPLOAD", "The uploaded file is empty.");
  if (!/^%PDF-(?:1\.[0-7]|2\.0)(?:\r|\n)/u.test(buffer.subarray(0, 10).toString("latin1"))) {
    throw new HttpError(415, "INVALID_PDF_SIGNATURE", "The uploaded file does not have a supported PDF header.");
  }
  // PDF whitespace includes NUL padding after the end marker.
  // eslint-disable-next-line no-control-regex
  if (!/%%EOF[ \t\r\n\f\u0000]*$/u.test(buffer.subarray(-1024).toString("latin1"))) {
    throw new HttpError(422, "INVALID_PDF", "The PDF is incomplete or corrupted. Export a new PDF and try again.");
  }
}
