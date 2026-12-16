import type { ResumeLine, ResumePage } from "../types/resume.ts";
import { readDates } from "../parsers/dates.ts";
import { getHeading } from "../parsers/sections.ts";
import { cleanText, uniqueText } from "../utils/text.ts";

export interface TextRun {
  text: string;
  x: number;
  end: number;
  y: number;
  size: number;
}

export interface LinkArea {
  url: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function groupRows(runs: TextRun[]): TextRun[][] {
  const rows: TextRun[][] = [];
  for (const run of runs.sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.at(-1);
    const first = row?.[0];
    if (row && first && run.y - first.y <= Math.max(2, Math.min(run.size, first.size) * 0.27)) {
      row.push(run);
    } else {
      rows.push([run]);
    }
  }
  return rows;
}

function splitRow(row: TextRun[]): TextRun[][] {
  const cells: TextRun[][] = [];
  let end = -Infinity;
  for (const run of row.sort((a, b) => a.x - b.x)) {
    if (run.x - end > Math.max(18, run.size * 2.5)) cells.push([]);
    cells.at(-1)?.push(run);
    end = Math.max(end, run.end);
  }
  return cells;
}

interface Cell extends ResumeLine {
  end: number;
}

function makeCell(runs: TextRun[]): Cell {
  const first = runs[0];
  let text = "";
  let end = first.x;
  let size = first.size;
  for (const run of runs) {
    const gap = run.x - end;
    if (text && gap > Math.max(1, run.size * 0.12)) text += " ";
    text += run.text;
    end = Math.max(run.end, end);
    size = Math.max(run.size, size);
  }
  return { text: cleanText(text), links: [], x: first.x, end, y: first.y, size, column: "main" };
}

function findGutter(rows: Cell[][], width: number): number | undefined {
  // Repeated left edges identify candidate columns even when baselines do not coincide.
  const substantive = new Set(rows.flat().filter((cell) => /\p{L}{3}/u.test(cell.text) && readDates(cell.text).rest));
  const content = [...substantive];
  const anchors = new Map<number, Cell[]>();
  for (const cell of content) {
    if (cell.x < width * 0.24 || cell.x > width * 0.76) continue;
    const anchor = Math.round(cell.x / 8) * 8;
    const cells = anchors.get(anchor) ?? [];
    cells.push(cell);
    anchors.set(anchor, cells);
  }
  let best: { gutter: number; score: number } | undefined;
  for (const aligned of anchors.values()) {
    if (aligned.length < 2) continue;
    const gutter = Math.min(...aligned.map((cell) => cell.x)) - 6;
    const left = content.filter((cell) => cell.x < gutter - 20 && cell.end <= gutter + 2);
    const right = content.filter((cell) => cell.x >= gutter && cell.x <= gutter + 28);
    const headings = Number(left.some((cell) => getHeading(cell.text))) + Number(right.some((cell) => getHeading(cell.text)));
    const paired = rows.filter((row) => row.some((cell) => cell.end <= gutter + 2) &&
      row.some((cell) => cell.x >= gutter && cell.x <= gutter + 28 && substantive.has(cell))).length;
    // A compact column can have just a heading and one line when both columns have their own headings.
    if (left.length < 3 || right.length < 2 || (headings < 2 && paired < 3)) continue;
    const overlap = Math.min(left.at(-1)!.y, right.at(-1)!.y) - Math.max(left[0].y, right[0].y);
    if (overlap < 16) continue;
    const crossing = content.filter((cell) => cell.y >= Math.min(left[0].y, right[0].y) &&
      cell.y <= right.at(-1)!.y && cell.x < gutter && cell.end > gutter + 8).length;
    if (crossing > 2 && crossing * 2 >= right.length) continue;
    const score = Math.min(left.length, right.length) + paired * 2 + headings * 3 - crossing * 2;
    if (!best || score > best.score) best = { gutter, score };
  }
  return best?.gutter;
}

function mergeCells(cells: Cell[], areas: LinkArea[], column: ResumeLine["column"]): ResumeLine {
  const [first] = cells;
  const urls = areas.filter((area) => cells.some((cell) => area.left < cell.end + 2 &&
    area.right > cell.x - 2 && area.top < cell.y + 3 && area.bottom > cell.y - cell.size))
    .map((area) => area.url);
  return {
    text: cells.map((cell) => cell.text).join(" | "),
    links: [...new Set(urls)],
    x: first.x, y: first.y, size: Math.max(...cells.map((cell) => cell.size)), column,
  };
}

export function reconstructPage(number: number, width: number, height: number,
  runs: TextRun[], links: LinkArea[]): ResumePage {
  const rows = groupRows(runs).map((row) => splitRow(row).map(makeCell).filter((cell) => cell.text))
    .filter((row) => row.length);
  const gutter = findGutter(rows, width);
  const main: ResumeLine[] = [];
  const right: ResumeLine[] = [];
  for (const row of rows) {
    const leftCells = row.filter((cell) => gutter === undefined || cell.x < gutter);
    const rightCells = row.filter((cell) => gutter !== undefined && cell.x >= gutter);
    if (leftCells.length) main.push(mergeCells(leftCells, links, "main"));
    if (rightCells.length) right.push(mergeCells(rightCells, links, "right"));
  }
  const lines = [...main, ...right].filter((line) => {
    const atMargin = line.y > height * 0.94 || line.y < height * 0.04;
    return !atMargin || !/^(?:page\s+)?\d{1,3}(?:\s*(?:of|\/)\s*\d{1,3})?$/iu.test(line.text);
  });
  return { number, height, lines };
}

export function hasReadableText(page: ResumePage): boolean {
  const distinct = uniqueText(page.lines.map((line) => line.text));
  return /\p{L}{2}/u.test(distinct.join(" "));
}
