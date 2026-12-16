import sampleUrl from "../../../backend/test/fixtures/software-engineer.pdf?inline";

const configuredLimit = Number(import.meta.env.VITE_MAX_UPLOAD_MB);
export const maxUploadMB = Number.isInteger(configuredLimit) && configuredLimit >= 1 && configuredLimit <= 20 ? configuredLimit : 5;
const bytesPerMB = 1024 * 1024;

export function checkFile(file: File): string | undefined {
  if (!/\.pdf$/iu.test(file.name) ||
    (file.type && !["application/pdf", "application/octet-stream"].includes(file.type.toLowerCase()))) {
    return "Choose a PDF resume. Export your document as a .pdf file and try again.";
  }
  if (file.size === 0) return "This PDF is empty. Export a new copy and try again.";
  if (file.size > maxUploadMB * bytesPerMB) return "This PDF exceeds " + maxUploadMB + " MB. Compress it or export a smaller copy.";
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  const formatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
  return bytes < bytesPerMB ? formatter.format(bytes / 1024) + " KB" : formatter.format(bytes / bytesPerMB) + " MB";
}

export async function getSampleResume(signal: AbortSignal): Promise<File> {
  const response = await fetch(sampleUrl, { signal });
  if (!response.ok) throw new Error("The sample PDF could not be loaded. Try again or choose your own PDF.");
  const pdf = await response.blob();
  if (!pdf.size) throw new Error("The sample PDF is empty. Reload the page or choose your own PDF.");
  return new File([pdf], "FolioForge-sample-resume.pdf", { type: "application/pdf" });
}
