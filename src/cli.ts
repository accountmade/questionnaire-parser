#!/usr/bin/env node
// CLI: qparse <file.xlsx|docx|pdf|csv> [--pretty] [--questions-only]

import { parseFile } from "./parse.js";

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  const pretty = args.includes("--pretty");
  const questionsOnly = args.includes("--questions-only");

  if (!file || args.includes("--help") || args.includes("-h")) {
    process.stderr.write(
      "Usage: qparse <file.xlsx|docx|pdf|csv> [--pretty] [--questions-only]\n\n" +
        "Parses a security questionnaire into structured JSON (questions + detected framework).\n" +
        "Nothing is sent anywhere; parsing is local.\n",
    );
    process.exit(file ? 0 : 1);
  }

  try {
    const result = await parseFile(file);
    const payload = questionsOnly ? result.questions : result;
    process.stdout.write(JSON.stringify(payload, null, pretty ? 2 : 0) + "\n");
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
}

main();
