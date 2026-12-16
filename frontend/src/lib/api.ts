import { profileSchema } from "@folioforge/backend/profile";
import { z } from "zod";

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").trim().replace(/\/+$/u, "");
const warningSchema = z.object({ code: z.string(), message: z.string().min(1), pages: z.array(z.number().int()).optional() });
const success = z.object({
  success: z.literal(true),
  data: z.object({ profile: profileSchema, warnings: z.array(warningSchema) }),
});
const failure = z.object({
  success: z.literal(false),
  error: z.object({ code: z.string(), message: z.string().min(1) }),
});
const responseSchema = z.discriminatedUnion("success", [success, failure]);

export type GenerationResult = z.infer<typeof success>["data"];

export function generatePortfolio(file: File, signal: AbortSignal, onUploadComplete: () => void): Promise<GenerationResult> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    const form = new FormData();
    const pdf = file.type === "application/pdf" ? file : new Blob([file], { type: "application/pdf" });
    form.append("resume", pdf, file.name);

    xhr.open("POST", apiBase + "/api/portfolio/generate");
    xhr.responseType = "json";
    xhr.timeout = 85000;
    xhr.upload.addEventListener("load", onUploadComplete, { once: true });
    xhr.addEventListener("load", () => {
      const result = responseSchema.safeParse(xhr.response);
      if (result.success) {
        if (!result.data.success) return reject(new Error(result.data.error.message));
        if (xhr.status >= 200 && xhr.status < 300) return resolve(result.data.data);
      }
      if (xhr.status >= 500) return reject(new Error("The conversion service is unavailable right now. Please try again shortly."));
      reject(new Error("The conversion service returned an unexpected response. Please try again."));
    }, { once: true });
    xhr.addEventListener("error", () => reject(new Error("Could not reach the conversion service. Check your connection and try again.")), { once: true });
    xhr.addEventListener("timeout", () => reject(new Error("The request timed out. Try again or upload a shorter PDF.")), { once: true });
    xhr.addEventListener("abort", () => reject(signal.reason ?? new DOMException("Upload cancelled", "AbortError")), { once: true });
    const removeAbortListener = () => signal.removeEventListener("abort", abort);
    xhr.addEventListener("loadend", removeAbortListener, { once: true });
    signal.addEventListener("abort", abort, { once: true });
    try {
      xhr.send(form);
    } catch (error) {
      removeAbortListener();
      reject(error);
    }
  });
}
