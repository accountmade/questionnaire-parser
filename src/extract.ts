// QUESTION EXTRACTION — turn raw rows (spreadsheet/csv) or text (docx/pdf) into a
// normalized question list. Generic heuristics only; no per-framework branch.

import { ANY_ID_PATTERN } from "./fingerprints.js";
import type { Question } from "./types.js";

const idRe = ANY_ID_PATTERN ? new RegExp(ANY_ID_PATTERN) : null;

const QUESTION_HEADER_HINTS = ["question", "description", "requirement", "control", "inquiry", "assessment"];
const ID_HEADER_HINTS = ["id", "ref", "number", "no.", "control id", "question id"];
const SECTION_HEADER_HINTS = ["domain", "category", "section", "area", "topic"];
// Response/notes columns must never be mistaken for the question column in the
// unlabelled widest-column fallback.
const ANSWER_HEADER_HINTS = [
  "response",
  "answer",
  "comment",
  "additional information",
  "notes",
  "status",
  "evidence",
  "vendor",
];

function firstIdIn(s: string): string | undefined {
  if (!idRe) return undefined;
  const m = s.match(idRe);
  return m ? m[0] : undefined;
}

/** Extract questions from tabular rows (already stringified cells). */
export function extractFromRows(rows: string[][], sheetName?: string): Question[] {
  const nonEmpty = rows.filter((r) => r.some((c) => c && c.trim()));
  if (nonEmpty.length === 0) return [];

  // Find a header row within the first few rows. A header is recognized by ANY known
  // column label (question / id / section / response), not just the question column —
  // so a table whose question column is titled e.g. "Prompt" is still anchored, and
  // the response/notes columns are known and excluded downstream.
  const HEADER_HINTS = [
    ...QUESTION_HEADER_HINTS,
    ...ID_HEADER_HINTS,
    ...SECTION_HEADER_HINTS,
    ...ANSWER_HEADER_HINTS,
  ];
  let headerIdx = -1;
  for (let i = 0; i < Math.min(nonEmpty.length, 8); i++) {
    const cells = nonEmpty[i].map((c) => (c ?? "").toLowerCase());
    // Header-like rows are several short labels, not one long sentence.
    const looksLikeHeaderRow =
      cells.filter(Boolean).length >= 2 && cells.every((c) => !c || c.length <= 40);
    if (looksLikeHeaderRow && cells.some((c) => HEADER_HINTS.some((h) => c.includes(h)))) {
      headerIdx = i;
      break;
    }
  }

  const header = headerIdx >= 0 ? nonEmpty[headerIdx].map((c) => (c ?? "").toLowerCase()) : [];
  const dataRows = nonEmpty.slice(headerIdx + 1);

  // Match hints in priority order so a strong hint ("question") beats a weaker one
  // that also appears elsewhere (e.g. "control" inside a "Control ID" header).
  const colBy = (hints: string[], skip = -1): number => {
    for (const hint of hints) {
      const idx = header.findIndex((h, i) => i !== skip && h.includes(hint));
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const idCol = colBy(ID_HEADER_HINTS);
  let qCol = colBy(QUESTION_HEADER_HINTS, idCol);
  const sectionCol = colBy(SECTION_HEADER_HINTS);

  // No labelled question column → pick the column with the longest total text,
  // skipping columns whose header names a response/notes field.
  if (qCol < 0) {
    const answerCols = new Set(
      header
        .map((h, i) => (ANSWER_HEADER_HINTS.some((a) => h.includes(a)) ? i : -1))
        .filter((i) => i >= 0),
    );
    const widths: number[] = [];
    for (const row of dataRows) {
      row.forEach((cell, i) => {
        if (answerCols.has(i)) return;
        widths[i] = (widths[i] ?? 0) + (cell ? cell.trim().length : 0);
      });
    }
    qCol = widths.reduce((best, w, i) => (w > (widths[best] ?? -1) ? i : best), 0);
  }

  const questions: Question[] = [];
  for (const row of dataRows) {
    const cells = row.map((c) => (c ?? "").trim());
    const filled = cells.filter(Boolean);
    if (filled.length === 0) continue;

    let text = qCol >= 0 ? cells[qCol] : "";
    if (!text) text = filled.sort((a, b) => b.length - a.length)[0] ?? "";
    // Skip section-divider rows (a single short label spanning the row).
    if (filled.length === 1 && text.length < 60 && !text.includes("?") && !firstIdIn(text)) continue;
    if (!text || text.length < 3) continue;

    const id = (idCol >= 0 ? firstIdIn(cells[idCol]) : undefined) ?? firstIdIn(cells.join(" "));
    const section = (sectionCol >= 0 ? cells[sectionCol] : undefined) || sheetName || undefined;

    questions.push({ ...(id ? { id } : {}), text, ...(section ? { section } : {}) });
  }
  return questions;
}

/** Extract questions from free text (docx/pdf). Line-based heuristics. */
export function extractFromText(text: string): Question[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const questions: Question[] = [];
  let section: string | undefined;

  for (const line of lines) {
    const id = firstIdIn(line);
    const looksLikeQuestion =
      Boolean(id) ||
      /\?\s*$/.test(line) ||
      // Bullets and outline numbering, including dotted forms like "1.1.1 …".
      /^\s*(?:\d+(?:\.\d+)*[.)]?|[-*•])\s+\S/.test(line);

    // A short heading with no question mark becomes the running section.
    if (!looksLikeQuestion && line.length <= 60 && /^[A-Z0-9]/.test(line) && !/[.?]$/.test(line)) {
      section = line;
      continue;
    }

    // Wrapped continuation: a lowercase-initial line (with no ID of its own) that
    // follows a question still lacking its terminal "?" is a spilled-over fragment —
    // fold it back, even if the fragment itself ends in "?". Checked before the
    // new-question branch precisely because such a fragment can look like a question.
    const prev = questions[questions.length - 1];
    if (prev && !id && /^[a-z(]/.test(line) && !/\?\s*$/.test(prev.text)) {
      prev.text = `${prev.text} ${line}`.trim();
      continue;
    }

    if (!looksLikeQuestion) continue;
    if (line.length < 8) continue;

    questions.push({ ...(id ? { id } : {}), text: line, ...(section ? { section } : {}) });
  }
  return questions;
}
