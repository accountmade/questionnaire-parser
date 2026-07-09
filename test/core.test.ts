import { test } from "node:test";
import assert from "node:assert/strict";

import { extractFromRows, extractFromText } from "../src/extract.js";
import { detectFrameworks, pickPrimary } from "../src/detect.js";

test("extractFromRows: pulls id, text, and section from a labelled table", () => {
  const rows = [
    ["Control ID", "Question", "Domain"],
    ["IAM-14", "Is multi-factor authentication enforced for privileged access?", "Identity & Access Management"],
    ["CEK-03", "Are encryption keys managed in a dedicated KMS or HSM?", "Cryptography, Encryption & Key Management"],
  ];
  const qs = extractFromRows(rows, "CAIQ");
  assert.equal(qs.length, 2);
  assert.equal(qs[0].id, "IAM-14");
  assert.match(qs[0].text, /multi-factor/);
  assert.equal(qs[0].section, "Identity & Access Management");
  assert.equal(qs[1].id, "CEK-03");
});

test("extractFromRows: skips section-divider rows", () => {
  const rows = [
    ["ID", "Question"],
    ["Identity & Access Management"], // divider (single short label)
    ["IAM-01", "Is access provisioned on a least-privilege basis?"],
  ];
  const qs = extractFromRows(rows);
  assert.equal(qs.length, 1);
  assert.equal(qs[0].id, "IAM-01");
});

test("extractFromRows: falls back to the widest column when no header is labelled", () => {
  const rows = [
    ["1", "Do you maintain a documented incident response plan with a defined breach-notification window?"],
    ["2", "Short"],
  ];
  const qs = extractFromRows(rows);
  assert.equal(qs.length, 2);
  assert.match(qs[0].text, /incident response/);
});

test("extractFromText: captures id-bearing and question-mark lines with running section", () => {
  const text = [
    "Identity & Access Management",
    "IAM-14 Is MFA enforced for all administrative accounts?",
    "Do you review access rights at least quarterly?",
    "This is just a narrative sentence with no question.",
  ].join("\n");
  const qs = extractFromText(text);
  assert.equal(qs.length, 2);
  assert.equal(qs[0].id, "IAM-14");
  assert.equal(qs[0].section, "Identity & Access Management");
  assert.match(qs[1].text, /quarterly/);
});

test("detectFrameworks: identifies CAIQ from control-ID grammar + header", () => {
  const qs = [
    { id: "IAM-14", text: "Is MFA enforced?" },
    { id: "CEK-03", text: "Keys in a KMS?" },
    { id: "BCR-01", text: "DR tested?" },
  ];
  const raw = "Consensus Assessment Initiative Questionnaire (CAIQ v4) — Cloud Controls Matrix";
  const signals = detectFrameworks(qs, raw, ["CAIQ"]);
  const primary = pickPrimary(signals);
  assert.equal(primary?.framework, "caiq");
  assert.equal(primary?.confidence, "high");
});

test("detectFrameworks: bespoke questionnaire yields no primary", () => {
  const qs = [
    { text: "How do you handle customer data?" },
    { text: "Describe your security program." },
  ];
  const signals = detectFrameworks(qs, "Vendor security questionnaire");
  assert.equal(pickPrimary(signals), null);
});

test("detectFrameworks: HECVAT from section-prefixed IDs + header + tab", () => {
  const qs = [
    { id: "GNRL-01", text: "Describe your product." },
    { id: "DOCU-13", text: "Provide your information security policy." },
    { id: "ITAC-04", text: "Is MFA enforced for administrative access?" },
    { id: "HLDR-03", text: "Is there a documented disaster recovery plan?" },
  ];
  const raw = "Higher Education Community Vendor Assessment Toolkit (HECVAT) - Lite";
  const primary = pickPrimary(detectFrameworks(qs, raw, ["HECVAT - Lite | Vendor Response"]));
  assert.equal(primary?.framework, "hecvat");
  assert.equal(primary?.confidence, "high");
});

test("detectFrameworks: NIST SP 800-171 from 3.x.y IDs + CUI header", () => {
  const qs = [
    { id: "3.1.1", text: "Limit system access to authorized users." },
    { id: "3.5.3", text: "Use multifactor authentication." },
    { id: "3.13.11", text: "Employ FIPS-validated cryptography." },
    { id: "3.14.2", text: "Provide protection from malicious code." },
  ];
  const raw = "NIST SP 800-171 Rev 2 — Protecting Controlled Unclassified Information in Nonfederal Systems";
  const primary = pickPrimary(detectFrameworks(qs, raw));
  assert.equal(primary?.framework, "nist_800_171");
});

test("detectFrameworks: CMMC practice IDs beat the 800-171 controls they embed", () => {
  const qs = [
    { id: "AC.L2-3.1.1", text: "Authorized access control." },
    { id: "SI.L2-3.14.2", text: "Malicious code protection." },
    { id: "IA.L2-3.5.3", text: "Multifactor authentication." },
  ];
  const raw = "CMMC Level 2 Assessment Guide — Cybersecurity Maturity Model Certification";
  const signals = detectFrameworks(qs, raw);
  assert.equal(pickPrimary(signals)?.framework, "cmmc");
  // The embedded "3.x.y" tails still register 800-171 as a secondary cross-signal.
  assert.ok(signals.some((s) => s.framework === "nist_800_171"));
});

test("detectFrameworks: PCI SAQ and CIS Controls detect from header text alone", () => {
  const pci = detectFrameworks(
    [{ text: "Are firewall configuration standards documented?" }],
    "Payment Card Industry Data Security Standard — Self-Assessment Questionnaire D",
  );
  assert.equal(pickPrimary(pci)?.framework, "pci_saq");

  const cis = detectFrameworks(
    [{ text: "Do you maintain an inventory of enterprise assets?" }],
    "CIS Critical Security Controls v8 — Center for Internet Security",
  );
  assert.equal(pickPrimary(cis)?.framework, "cis_controls");
});

test("detectFrameworks: a dedicated DPA is detected but does not displace a real SIG", () => {
  const dpa = detectFrameworks(
    [{ text: "Does the processor engage sub-processors?" }],
    "Data Processing Agreement — Article 28 of the GDPR obligations for processors",
  );
  assert.equal(pickPrimary(dpa)?.framework, "dpa_gdpr");

  // A SIG that merely mentions "gdpr" in passing must NOT surface a DPA signal.
  const sig = detectFrameworks(
    [{ id: "A.1.1", text: "Is there a risk program?" }, { id: "K.2", text: "Threat assessment?" }],
    "Standardized Information Gathering (SIG) Core — references gdpr compliance",
    ["SIG Core"],
  );
  assert.equal(pickPrimary(sig)?.framework, "sig");
  assert.ok(!sig.some((s) => s.framework === "dpa_gdpr"));
});

test("detectFrameworks: generic 3.x.y section numbers without a header yield no primary", () => {
  const qs = [
    { id: "3.1.1", text: "Overview of the vendor." },
    { id: "3.2.1", text: "Company history and background." },
  ];
  const signals = detectFrameworks(qs, "Vendor onboarding form. Section 3.1.1 Overview. Section 3.2.1 History.");
  assert.equal(pickPrimary(signals), null);
});

test("extractFromRows: does not mistake a Response column for the question", () => {
  const rows = [
    ["Ref", "Prompt", "Response", "Additional Information"],
    [
      "1",
      "Do you encrypt data at rest?",
      "Yes — AES-256 across all production data stores, verified quarterly by our security team.",
      "See SOC 2 report section 4.",
    ],
  ];
  const qs = extractFromRows(rows);
  assert.equal(qs.length, 1);
  // "Prompt" is not a labelled question hint, so the widest-column fallback runs —
  // and must skip the longer Response/Additional Information columns.
  assert.match(qs[0].text, /encrypt data at rest/);
});

test("extractFromText: captures dotted outline numbering and joins wrapped lines", () => {
  const text = [
    "Access Control",
    "3.1.1 Limit information system access to authorized",
    "users and processes acting on behalf of authorized users?",
    "3.5.3 Do you use multifactor authentication for local and network access?",
  ].join("\n");
  const qs = extractFromText(text);
  assert.equal(qs.length, 2);
  assert.equal(qs[0].section, "Access Control");
  // The wrapped continuation line is folded into the first question.
  assert.match(qs[0].text, /acting on behalf of authorized users/);
  assert.match(qs[1].text, /multifactor authentication/);
});
