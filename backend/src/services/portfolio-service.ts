import { Worker } from "node:worker_threads";
import type { Config } from "../config.ts";
import { HttpError } from "../utils/http-error.ts";
import type { WorkerInput, WorkerReply } from "./pdf-worker.ts";

type Result = Extract<WorkerReply, { ok: true }>["result"];
const workerUrl = new URL(import.meta.url.endsWith(".ts") ? "./pdf-worker.ts" : "./pdf-worker.js", import.meta.url);

export async function generatePortfolio(buffer: Buffer, config: Config, signal: AbortSignal): Promise<Result> {
  signal.throwIfAborted();
  const data = Uint8Array.from(buffer);
  const worker = new Worker(workerUrl, {
    workerData: { data, limits: { maxPages: config.maxPages, maxTextChars: config.maxTextChars } } satisfies WorkerInput,
    transferList: [data.buffer],
    resourceLimits: { maxOldGenerationSizeMb: 192, maxYoungGenerationSizeMb: 32 },
    execArgv: [],
    stdout: true,
    stderr: true,
  });
  // PDF diagnostics can contain text from the uploaded document.
  worker.stdout.resume();
  worker.stderr.resume();
  let timer: NodeJS.Timeout | undefined;
  let abort: (() => void) | undefined;
  try {
    return await new Promise<Result>((resolve, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener("abort", abort, { once: true });
      timer = setTimeout(() => reject(new HttpError(422, "PROCESSING_TIMEOUT",
        "The PDF took too long to process. Upload a shorter or simpler PDF.")), config.processingTimeoutMs);
      worker.once("message", (reply: WorkerReply) => {
        if (reply.ok) resolve(reply.result);
        else reject(new HttpError(reply.status, reply.code, reply.message));
      });
      worker.once("error", (error: NodeJS.ErrnoException) => reject(error.code === "ERR_WORKER_OUT_OF_MEMORY" ?
        new HttpError(422, "PDF_RESOURCE_LIMIT", "The PDF is too complex to process. Export a simpler PDF and try again.") : error));
      worker.once("exit", () => reject(new HttpError(500, "PROCESSING_FAILED", "The resume could not be processed.")));
    });
  } finally {
    clearTimeout(timer);
    if (abort) signal.removeEventListener("abort", abort);
    await worker.terminate();
  }
}
