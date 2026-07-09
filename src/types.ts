// questionnaire-parser — public types.

export type Confidence = "high" | "medium" | "low";

export interface Question {
  /** Control/question ID if one was found in the row/line, e.g. "IAM-14". */
  id?: string;
  /** The question text. */
  text: string;
  /** Section / domain / worksheet the question came from, if known. */
  section?: string;
}

export interface FrameworkSignal {
  framework: string;
  name: string;
  confidence: Confidence;
  evidence: string[];
  matchedIdCount: number;
  source: string;
  score: number;
}

export interface ParseResult {
  /** Normalized questions extracted from the file. */
  questions: Question[];
  /** All raw text, for framework header matching. */
  rawText: string;
  /** Worksheet/tab names, when the source was a spreadsheet. */
  sheetNames?: string[];
  /** Detected frameworks, primary first (empty when the questionnaire is bespoke). */
  frameworks: FrameworkSignal[];
  /** The single best framework, or null when bespoke/ambiguous. */
  primaryFramework: FrameworkSignal | null;
  meta: {
    /** Source file name. */
    file?: string;
    /** Detected format. */
    format: "xlsx" | "docx" | "pdf" | "csv";
    questionCount: number;
  };
}
