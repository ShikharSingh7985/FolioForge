import { parentPort, workerData } from "node:worker_threads";
import { parseResume } from "../parsers/resume-parser.ts";
import { HttpError } from "../utils/http-error.ts";
import { extractResume } from "./pdf-extractor.ts";
import type { ExtractionLimits } from "./pdf-extractor.ts";

export interface WorkerInput {
  data: Uint8Array;
  limits: ExtractionLimits;
}

export type WorkerReply =
  | { ok: true; result: ReturnType<typeof parseResume> }
  | { ok: false; status: number; code: string; message: string };

if (!parentPort) throw new Error("The PDF service requires a worker thread.");

let reply: WorkerReply;
try {
  const { data, limits } = workerData as WorkerInput;
  const { pages, warnings } = await extractResume(data, limits);
  reply = { ok: true, result: parseResume(pages, warnings) };
} catch (error) {
  if (error instanceof HttpError) reply = { ok: false, status: error.status, code: error.code, message: error.message };
  else reply = { ok: false, status: 500, code: "PROCESSING_FAILED", message: "The resume could not be processed." };
}
parentPort.postMessage(reply);
