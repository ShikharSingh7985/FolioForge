// Strip control and bidi override characters while retaining printable resume text.
// eslint-disable-next-line no-control-regex
const nonPrinting = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu;

export const bulletPattern = /^(?:[•●▪◦‣∙►*–—-]\s*|\d{1,2}[.)]\s+)/u;

export function cleanText(value: string): string {
  return value.normalize("NFKC")
    .replace(nonPrinting, "")
    .replace(/\s+/gu, " ")
    .trim();
}

export function uniqueText(values: Iterable<string>): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const raw of values) {
    const value = cleanText(raw);
    const key = value.toLowerCase();
    if (value && !seen.has(key)) {
      seen.add(key);
      unique.push(value);
    }
  }
  return unique;
}
