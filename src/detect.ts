// FRAMEWORK DETECTION — one generic scorer over FINGERPRINTS. No per-framework
// branch. ID-grammar + header/tab strings first, count second. Returns every
// framework above threshold, primary first.

import { FINGERPRINTS, type FrameworkFingerprint } from "./fingerprints.js";
import type { Confidence, FrameworkSignal, Question } from "./types.js";

const ID_MATCH_WEIGHT = 3;
const HEADER_HIT_WEIGHT = 6;
const TAB_HIT_WEIGHT = 5;
const COUNT_BONUS = 4;
// Grammars generic enough that ID matches alone shouldn't imply high confidence
// (SIG's A.1.2 numbering, HECVAT's 3–4-letter codes, 800-171's bare 3.x.y). These
// need corroborating header/tab text to reach "high".
const WEAK_ID_FRAMEWORKS = new Set(["sig", "hecvat", "nist_800_171"]);
const CROSSMAP_PRIMARY_FACTOR = 0.6;

export function detectFrameworks(
  questions: Question[],
  rawText: string,
  sheetNames: string[] = [],
): FrameworkSignal[] {
  const qText = questions.map((q) => `${q.id ?? ""} ${q.text} ${q.section ?? ""}`).join("\n");
  const lowerText = `${rawText}\n${qText}`.toLowerCase();
  const idSpace = `${questions.map((q) => q.id ?? "").join("\n")}\n${rawText}`;
  const lowerTabs = sheetNames.map((s) => s.toLowerCase());

  const signals: FrameworkSignal[] = [];

  for (const fp of FINGERPRINTS) {
    const evidence: string[] = [];
    let score = 0;

    let matchedIdCount = 0;
    if (fp.idPattern) {
      matchedIdCount = countUniqueMatches(idSpace, fp.idPattern);
      if (matchedIdCount > 0) {
        const weight = WEAK_ID_FRAMEWORKS.has(fp.id) ? ID_MATCH_WEIGHT * 0.4 : ID_MATCH_WEIGHT;
        score += matchedIdCount * weight;
        evidence.push(`${matchedIdCount} control ID${matchedIdCount === 1 ? "" : "s"} match the ${fp.name} grammar`);
      }
    }

    const headerHits = fp.headerStrings.filter((s) => lowerText.includes(s));
    if (headerHits.length > 0) {
      score += headerHits.length * HEADER_HIT_WEIGHT;
      evidence.push(`title/header text: ${headerHits.map((h) => `"${h}"`).join(", ")}`);
    }

    const tabHits = (fp.tabNameStrings ?? []).filter((s) => lowerTabs.some((t) => t.includes(s)));
    if (tabHits.length > 0) {
      score += tabHits.length * TAB_HIT_WEIGHT;
      evidence.push(`worksheet tab named for ${fp.name}`);
    }

    if (fp.approxSize && questions.length >= fp.approxSize.min * 0.6) {
      score += COUNT_BONUS;
    }

    if (score <= 0 || evidence.length === 0) continue;

    signals.push({
      framework: fp.id,
      name: fp.name,
      confidence: confidenceOf(fp, matchedIdCount, headerHits.length, tabHits.length),
      evidence,
      matchedIdCount,
      source: fp.source,
      score,
    });
  }

  signals.sort((a, b) => primaryScore(b) - primaryScore(a));
  return signals;
}

/** The best non-ambiguous match, or null when the questionnaire is bespoke. */
export function pickPrimary(signals: readonly FrameworkSignal[]): FrameworkSignal | null {
  const top = signals[0];
  if (!top) return null;
  if (top.confidence === "low") return null;
  return top;
}

function primaryScore(sig: FrameworkSignal): number {
  const fp = FINGERPRINTS.find((f) => f.id === sig.framework);
  return fp?.crossMap ? sig.score * CROSSMAP_PRIMARY_FACTOR : sig.score;
}

function confidenceOf(fp: FrameworkFingerprint, idCount: number, headerHits: number, tabHits: number): Confidence {
  const strongId = !WEAK_ID_FRAMEWORKS.has(fp.id);
  if (strongId && idCount >= 8) return "high";
  if (headerHits >= 2) return "high";
  if (strongId && idCount >= 3 && headerHits >= 1) return "high";
  if ((strongId && idCount >= 3) || headerHits >= 1 || tabHits >= 1) return "medium";
  return "low";
}

function countUniqueMatches(text: string, pattern: string): number {
  const re = new RegExp(pattern, "g");
  const seen = new Set<string>();
  for (const m of text.matchAll(re)) seen.add(m[0].toUpperCase());
  return seen.size;
}
