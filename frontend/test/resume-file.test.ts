import { expect, it } from "vitest";
import { checkFile, formatFileSize, maxUploadMB } from "../src/lib/resume-file";

it("accepts PDFs even when the OS provides no specific MIME type", () => {
  for (const type of ["", "application/pdf", "application/octet-stream"]) {
    expect(checkFile(new File(["fixture"], "resume.PDF", { type }))).toBeUndefined();
  }
});

it("rejects conflicting file metadata and empty files", () => {
  expect(checkFile(new File(["fixture"], "resume.txt", { type: "application/pdf" }))).toContain("Choose a PDF");
  expect(checkFile(new File(["fixture"], "resume.pdf", { type: "text/plain" }))).toContain("Choose a PDF");
  expect(checkFile(new File([], "resume.pdf"))).toContain("empty");
});

it("applies the configured byte limit and displays file sizes", () => {
  const maximum = maxUploadMB * 1024 * 1024;
  expect(checkFile(new File([new Uint8Array(maximum)], "resume.pdf"))).toBeUndefined();
  expect(checkFile(new File([new Uint8Array(maximum + 1)], "resume.pdf"))).toContain("exceeds");
  expect(formatFileSize(1024)).toBe("1 KB");
  expect(formatFileSize(maximum)).toBe(maxUploadMB + " MB");
});
