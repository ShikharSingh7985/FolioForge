import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { AnnotationMode, getDocument, OPS, Util, VerbosityLevel } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { PDFPageProxy } from "pdfjs-dist";
import type { Config } from "../config.ts";
import type { ProcessingWarning, ResumePage } from "../types/resume.ts";
import { HttpError } from "../utils/http-error.ts";
import { hasReadableText, reconstructPage } from "./pdf-layout.ts";
import type { LinkArea, TextRun } from "./pdf-layout.ts";

const packagePath = dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));
const assetPath = (name: string) => join(packagePath, name) + "/";
const paintOperators = new Set<number>([
  OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintInlineImageXObjectGroup, OPS.paintImageXObjectRepeat,
  OPS.paintImageMaskXObject, OPS.paintImageMaskXObjectGroup, OPS.paintImageMaskXObjectRepeat,
  OPS.constructPath, OPS.fill, OPS.stroke, OPS.shadingFill,
]);

export type ExtractionLimits = Pick<Config, "maxPages" | "maxTextChars">;

function validAnnotationUrl(value: unknown): value is string {
  return typeof value === "string" && value.length <= 2048 && /^(?:https?:\/\/|mailto:|tel:)/iu.test(value);
}

async function readPage(page: PDFPageProxy, budget: { chars: number; runs: number }): Promise<ResumePage> {
  const viewport = page.getViewport({ scale: 1 });
  const runs: TextRun[] = [];
  const reader = page.streamTextContent().getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      for (const item of value.items) {
        if (!("str" in item)) continue;
        budget.chars -= item.str.length;
        budget.runs--;
        if (budget.chars < 0 || budget.runs < 0) {
          throw new HttpError(422, "TEXT_LIMIT_EXCEEDED", "The PDF contains too much or overly complex text. Upload a shorter resume.");
        }
        if (!item.str.trim()) continue;
        const transform = Util.transform(viewport.transform, item.transform);
        const [, rise, , , x, y] = transform;
        const size = Math.hypot(transform[2], transform[3]) || item.height || 10;
        if (![x, y, item.width, size].every(Number.isFinite) || Math.abs(rise) > Math.abs(transform[0])) continue;
        if (y < 0 || y > viewport.height + size || x > viewport.width || x + item.width < 0) continue;
        runs.push({ text: item.str, x, end: x + item.width, y, size });
      }
    }
  } finally {
    reader.releaseLock();
  }
  const links: LinkArea[] = [];
  const annotations = await page.getAnnotations({ intent: "display" });
  if (annotations.length > 500) {
    throw new HttpError(422, "ANNOTATION_LIMIT_EXCEEDED", "The PDF contains too many annotations. Export a simpler PDF and try again.");
  }
  for (const { subtype, url, unsafeUrl, rect } of annotations) {
    if (subtype !== "Link" || !Array.isArray(rect) || rect.length !== 4 || !rect.every(Number.isFinite)) continue;
    const target = validAnnotationUrl(url) ? url : unsafeUrl;
    if (!validAnnotationUrl(target)) continue;
    const [x1, y1] = viewport.convertToViewportPoint(rect[0], rect[1]);
    const [x2, y2] = viewport.convertToViewportPoint(rect[2], rect[3]);
    links.push({ url: target, left: Math.min(x1, x2), right: Math.max(x1, x2), top: Math.min(y1, y2), bottom: Math.max(y1, y2) });
  }
  return reconstructPage(page.pageNumber, viewport.width, viewport.height, runs, links);
}

export async function extractResume(data: Uint8Array, limits: ExtractionLimits) {
  const task = getDocument({
    data,
    stopAtErrors: true,
    verbosity: VerbosityLevel.ERRORS,
    cMapUrl: assetPath("cmaps"),
    standardFontDataUrl: assetPath("standard_fonts"),
    useSystemFonts: false,
    useWorkerFetch: false,
    useWasm: false,
    isOffscreenCanvasSupported: false,
    isImageDecoderSupported: false,
    maxImageSize: 4_000_000,
    enableXfa: false,
    disableFontFace: true,
  });
  const pages: ResumePage[] = [];
  const skipped: number[] = [];
  const warnings: ProcessingWarning[] = [];
  try {
    const pdf = await task.promise;
    if (pdf.numPages > limits.maxPages) {
      throw new HttpError(422, "PAGE_LIMIT_EXCEEDED", "This PDF exceeds the configured page limit of " + limits.maxPages + ".");
    }
    const { info } = await pdf.getMetadata();
    if (("EncryptFilterName" in info && info.EncryptFilterName) || await pdf.getPermissions() !== null) {
      throw new HttpError(422, "ENCRYPTED_PDF", "Remove password protection from the PDF and upload it again.");
    }
    const budget = { chars: limits.maxTextChars, runs: Math.min(limits.maxTextChars, 15000) };
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const extracted = await readPage(page, budget);
      if (hasReadableText(extracted)) pages.push(extracted);
      else skipped.push(pageNumber);
      page.cleanup();
    }
    if (!pages.length) {
      for (const number of skipped) {
        const page = await pdf.getPage(number);
        // A failed graphics probe does not change the selectable-text requirement.
        const hasGraphics = await page.getOperatorList({ annotationMode: AnnotationMode.DISABLE })
          .then(({ fnArray }) => fnArray.some((fn) => paintOperators.has(fn)), () => true);
        if (hasGraphics) {
          throw new HttpError(422, "NO_EXTRACTABLE_TEXT", "The PDF has no selectable resume text. Export a text-selectable PDF or apply OCR before uploading.");
        }
      }
      throw new HttpError(422, "EMPTY_PDF", "The PDF has no readable resume content. Export a PDF with selectable text or apply OCR if it is a scan.");
    }
    if (skipped.length) warnings.push({
      code: "PAGES_WITHOUT_TEXT", pages: skipped, message: "Some pages had no readable text and were skipped.",
    });
    return { pages, warnings };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (error instanceof Error && error.name === "PasswordException") {
      throw new HttpError(422, "ENCRYPTED_PDF", "Remove password protection from the PDF and upload it again.");
    }
    throw new HttpError(422, "INVALID_PDF", "The PDF could not be read. Export or download a new copy and try again.");
  } finally {
    await task.destroy().catch(() => {});
  }
}
