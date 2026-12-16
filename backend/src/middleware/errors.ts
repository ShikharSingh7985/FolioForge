import type { ErrorRequestHandler, RequestHandler } from "express";
import { MulterError } from "multer";
import { HttpError } from "../utils/http-error.ts";

const multipartErrors = new Set(["Multipart: Boundary not found", "Unexpected end of form",
  "Unexpected end of file", "Malformed part header"]);

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new HttpError(404, "NOT_FOUND", "This API route does not exist."));
};

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.destroyed) return;
  if (res.headersSent) return next(error);
  let failure: HttpError;
  if (error instanceof HttpError) {
    failure = error;
  } else if (error instanceof MulterError) {
    failure = error.code === "LIMIT_FILE_SIZE" ?
      new HttpError(413, "UPLOAD_TOO_LARGE", "The PDF exceeds the allowed upload size.") :
      new HttpError(400, "UNEXPECTED_UPLOAD_FIELD", "Send exactly one PDF in the resume field without extra fields.");
  } else if (error instanceof Error && multipartErrors.has(error.message)) {
    failure = new HttpError(400, "MALFORMED_MULTIPART", "The multipart upload is incomplete or malformed.");
  } else {
    failure = new HttpError(500, "INTERNAL_ERROR", "The server could not process the request.");
  }
  res.status(failure.status).json({ success: false, error: { code: failure.code, message: failure.message } });
};
