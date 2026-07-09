// PARSE — dispatch a file to the right format adapter, extract questions, detect
// framework. Heavy format libraries are lazy-imported so the core (detect/extract)
// loads without them.

import { readFile } from "node:fs/promises";
import { basename, extname } from "node:path";

import { detectFrameworks, pickPrimary } from "./detect.js";
import { extractFromRows, extractFromText } from "./extract.js";
import type { ParseResult, Question } from "./types.js";

type Format = ParseResult["meta"]["format"];

function formatFromName(name: string): Format {
  const ext = extname(name).toLowerCase();
  if (ext === ".xlsx" || ext === ".xlsm") return "xlsx";
  if (ext === ".docx") return "docx";
  if (ext === ".pdf") return "pdf";
  if (ext === ".csv") return "csv";
  throw new Error(`Unsupported file type "${ext}". Supported: .xlsx .docx .pdf .csv`);
}

/** Minimal RFC-4180-ish CSV parser (handles quoted fields and embedded commas). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

async function xlsx(buf: Buffer): Promise<{ questions: Question[]; rawText: string; sheetNames: string[] }> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const questions: Question[] = [];
  const sheetNames: string[] = [];
  const textParts: string[] = [];
  wb.eachSheet((ws) => {
    sheetNames.push(ws.name);
    const rows: string[][] = [];
    ws.eachRow((r) => {
      const cells: string[] = [];
      r.eachCell({ includeEmpty: true }, (cell) => {
        cells.push(cell.text ?? String(cell.value ?? ""));
      });
      rows.push(cells);
      textParts.push(cells.join(" "));
    });
    questions.push(...extractFromRows(rows, ws.name));
  });
  return { questions, rawText: textParts.join("\n"), sheetNames };
}

async function docx(buf: Buffer): Promise<{ questions: Question[]; rawText: string }> {
  const mammoth = await import("mammoth");
  const { value } = await mammoth.extractRawText({ buffer: buf });
  return { questions: extractFromText(value), rawText: value };
}

async function pdf(buf: Buffer): Promise<{ questions: Question[]; rawText: string }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  const parts: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    // Group text items into lines by their y-position.
    const byLine = new Map<number, string[]>();
    for (const item of content.items as Array<{ str: string; transform: number[] }>) {
      const y = Math.round(item.transform[5]);
      if (!byLine.has(y)) byLine.set(y, []);
      byLine.get(y)!.push(item.str);
    }
    const lines = [...byLine.entries()].sort((a, b) => b[0] - a[0]).map(([, w]) => w.join(" "));
    parts.push(lines.join("\n"));
  }
  const text = parts.join("\n");
  return { questions: extractFromText(text), rawText: text };
}

async function csv(buf: Buffer): Promise<{ questions: Question[]; rawText: string }> {
  const text = buf.toString("utf8");
  const rows = parseCsv(text);
  return { questions: extractFromRows(rows), rawText: text };
}

/** Parse a buffer of a known format into a normalized, framework-detected result. */
export async function parseBuffer(buf: Buffer, format: Format, fileName?: string): Promise<ParseResult> {
  const out =
    format === "xlsx" ? await xlsx(buf)
    : format === "docx" ? await docx(buf)
    : format === "pdf" ? await pdf(buf)
    : await csv(buf);
  const sheetNames = ("sheetNames" in out ? out.sheetNames : undefined) as string[] | undefined;
  const frameworks = detectFrameworks(out.questions, out.rawText, sheetNames);
  return {
    questions: out.questions,
    rawText: out.rawText,
    ...(sheetNames ? { sheetNames } : {}),
    frameworks,
    primaryFramework: pickPrimary(frameworks),
    meta: { ...(fileName ? { file: fileName } : {}), format, questionCount: out.questions.length },
  };
}

/** Parse a file from disk. */
export async function parseFile(filePath: string): Promise<ParseResult> {
  const format = formatFromName(filePath);
  const buf = await readFile(filePath);
  return parseBuffer(buf, format, basename(filePath));
}
