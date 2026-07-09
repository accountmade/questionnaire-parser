// questionnaire-parser — parse a SIG / CAIQ / VSA security questionnaire
// (xlsx, docx, pdf, csv) into structured JSON. Ingest + normalize + detect only —
// no answers, no auto-fill, no ranking.

export { parseFile, parseBuffer } from "./parse.js";
export { detectFrameworks, pickPrimary } from "./detect.js";
export { extractFromRows, extractFromText } from "./extract.js";
export { FINGERPRINTS } from "./fingerprints.js";
export type { ParseResult, Question, FrameworkSignal, Confidence } from "./types.js";
