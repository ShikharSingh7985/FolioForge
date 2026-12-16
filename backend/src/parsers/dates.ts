import type { DateRange } from "../validators/profile.ts";

const month = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const year = "(?:19|20)\\d{2}";
const monthNumber = "(?:0?[1-9]|1[0-2])";
const date = "(?:" + month + "\\.?[ ./-]+(?:\\d{1,2},?\\s+)?(?:" + year + "|['’]\\d{2})" +
  "|" + year + "[-/.]" + monthNumber + "(?:[-/.]\\d{1,2})?" +
  "|" + monthNumber + "[-/.]" + year + "|" + year + ")";
const current = "(?:present|current|ongoing|today|now)";
const rangePattern = new RegExp("(?<![\\p{L}\\d/])(" + date + ")\\s*(?:[-–—−]|\\bto\\b|\\bthrough\\b)\\s*(" +
  date + "|" + current + ")(?![\\p{L}\\d/])", "iu");
const yearPattern = new RegExp("(?<![\\p{L}\\d/])(" + date + ")\\s*(?:[)\\]]\\s*)?$", "iu");

export function readDates(text: string, includeSingle = true): { dates?: DateRange; rest: string } {
  const range = rangePattern.exec(text);
  const match = range ?? (includeSingle ? yearPattern.exec(text) : null);
  if (!match) return { rest: text };
  const left = text.slice(0, match.index).replace(/(?:[\s|,;·:]+|[(\[])+$/u, "");
  const right = text.slice(match.index + match[0].length).replace(/^[\s)\]|,;·]+/u, "");
  return {
    dates: range ? { start: range[1], end: range[2] } : { start: match[1] },
    rest: [left, right].filter(Boolean).join(/\|\s*$/u.test(text.slice(0, match.index)) ? " | " : " "),
  };
}
