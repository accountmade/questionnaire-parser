// FRAMEWORK FINGERPRINTS — the sourced detection table (DATA, not code). detect.ts
// runs one generic scorer over these entries; adding a framework means adding an
// entry here, never a new code branch.

export interface FrameworkFingerprint {
  id: string;
  name: string;
  /** Control/question-ID grammar (compiled global in detect). */
  idPattern?: string;
  /** Lowercased substrings matched against the questionnaire's full text. */
  headerStrings: string[];
  /** Lowercased substrings matched against xlsx tab names. */
  tabNameStrings?: string[];
  /** Rough question/control range — weak tiebreaker only. */
  approxSize?: { min: number; max: number };
  /** SOC 2 / ISO usually appear as MAPPINGS inside another questionnaire. */
  crossMap?: boolean;
  /** Public source the fingerprint derives from. */
  source: string;
}

export const FINGERPRINTS: readonly FrameworkFingerprint[] = [
  {
    id: "caiq",
    name: "CAIQ v4 (CSA Cloud Controls Matrix)",
    idPattern:
      "\\b(?:A&A|AIS|BCR|CCC|CEK|DCS|DSP|GRC|HRS|IAM|IPY|IVS|LOG|SEF|STA|TVM|UEM)-\\d{2}(?:\\.\\d+)?\\b",
    headerStrings: ["consensus assessment", "caiq", "cloud controls matrix", "ssrm", "csa star"],
    approxSize: { min: 197, max: 300 },
    source: "CSA Cloud Controls Matrix / CAIQ v4 (cloudsecurityalliance.org)",
  },
  {
    id: "sig",
    name: "SIG (Shared Assessments)",
    idPattern: "\\b[A-V]\\.\\d{1,2}(?:\\.\\d{1,2})*\\b",
    headerStrings: [
      "standardized information gathering",
      "shared assessments",
      "sig core",
      "sig lite",
      "sig detail",
      "sig 2024",
      "sig 2025",
    ],
    tabNameStrings: ["sig"],
    approxSize: { min: 120, max: 900 },
    source: "Shared Assessments SIG (sharedassessments.org)",
  },
  {
    id: "soc2",
    name: "SOC 2 (Trust Services Criteria)",
    idPattern: "\\b(?:CC[1-9]|A1|PI1|C1|P[1-8])\\.\\d\\b",
    headerStrings: ["trust services criteria", "soc 2", "soc2", "aicpa"],
    crossMap: true,
    source: "AICPA Trust Services Criteria (CC1–CC9)",
  },
  {
    id: "iso27001",
    name: "ISO/IEC 27001 (Annex A)",
    // Annex A control refs. 2022 layout is A.5–A.8; 2013 was A.5–A.18. Match both
    // so either edition is detected (both are "ISO 27001").
    idPattern: "\\bA\\.(?:5|6|7|8|9|1[0-8])\\.\\d{1,2}\\b",
    headerStrings: ["iso 27001", "iso/iec 27001", "27001:2022", "27001:2013", "annex a"],
    crossMap: true,
    source: "ISO/IEC 27001 Annex A (iso.org)",
  },
  {
    id: "hecvat",
    name: "HECVAT (Higher Education Community Vendor Assessment Toolkit)",
    // Section-prefixed IDs, e.g. GNRL-01, DOCU-13, ITAC-04, HLDR-03. 3–4 caps, two
    // digits, optional trailing letter. Broad grammar → weak-weighted; the very
    // distinctive header text carries detection.
    idPattern: "\\b[A-Z]{3,4}-\\d{2}[a-z]?\\b",
    headerStrings: [
      "hecvat",
      "higher education community vendor assessment",
      "higher education information security council",
    ],
    tabNameStrings: ["hecvat", "vendor response"],
    approxSize: { min: 60, max: 400 },
    source: "EDUCAUSE HECVAT (educause.edu/hecvat)",
  },
  {
    id: "nist_800_171",
    name: "NIST SP 800-171 (CUI)",
    // 110 requirements in 14 families, all under section 3: 3.<family 1-14>.<n>.
    // Numeric grammar is generic → weak-weighted; the CUI/800-171 header carries it.
    idPattern: "\\b3\\.(?:1[0-4]|[1-9])\\.\\d{1,2}\\b",
    headerStrings: [
      "nist sp 800-171",
      "800-171",
      "controlled unclassified information",
      "nonfederal systems",
    ],
    approxSize: { min: 110, max: 320 },
    source: "NIST SP 800-171 (csrc.nist.gov)",
  },
  {
    id: "cmmc",
    name: "CMMC (Cybersecurity Maturity Model Certification)",
    // Practice IDs: <DOMAIN>.L<level>-3.<family>.<n>, e.g. AC.L2-3.1.1, SI.L2-3.14.2.
    // 14 domains carried over from 800-171. Highly distinctive → near-zero FP.
    idPattern:
      "\\b(?:AC|AT|AU|CA|CM|IA|IR|MA|MP|PE|PS|RA|SC|SI)\\.L[1-3]-3\\.\\d{1,2}\\.\\d{1,2}\\b",
    headerStrings: ["cmmc", "cybersecurity maturity model certification"],
    source: "DoD CMMC (dodcio.defense.gov/cmmc)",
  },
  {
    id: "pci_saq",
    name: "PCI DSS Self-Assessment Questionnaire (SAQ)",
    // Requirement numbers (1.1, 12.10.1) are too generic to grammar-match; the
    // distinctive header text is the signal.
    headerStrings: [
      "payment card industry data security standard",
      "pci dss",
      "self-assessment questionnaire",
      "saq d",
      "saq a-ep",
    ],
    source: "PCI SSC SAQ (pcisecuritystandards.org)",
  },
  {
    id: "cis_controls",
    name: "CIS Critical Security Controls (v8)",
    // 18 controls / 153 safeguards. Safeguard numbers (1.1 … 18.5) are too generic
    // to grammar-match; header text is the signal.
    headerStrings: [
      "cis critical security controls",
      "cis controls",
      "critical security controls",
      "center for internet security",
    ],
    source: "CIS Critical Security Controls v8 (cisecurity.org)",
  },
  {
    id: "dpa_gdpr",
    name: "Data Processing Agreement / GDPR questionnaire",
    // Privacy/DPA questionnaires are bespoke; only the distinctive DPA phrasing is a
    // low-FP signal (bare "gdpr" alone appears inside many security questionnaires,
    // so it is intentionally excluded). Treated as a cross-map so it never displaces
    // a real primary framework.
    headerStrings: [
      "data processing agreement",
      "data processing addendum",
      "data protection addendum",
      "article 28 of the gdpr",
    ],
    crossMap: true,
    source: "EU GDPR Art. 28 / standard DPA questionnaire",
  },
  {
    id: "vsaq_google",
    name: "Google VSAQ",
    headerStrings: [
      "vendor security assessment questionnaire",
      "vsaq",
      "webapp.json",
      "security_privacy_programs",
    ],
    source: "Google VSAQ (github.com/google/vsaq)",
  },
  {
    id: "vsa_alliance",
    name: "Vendor Security Alliance (VSA)",
    headerStrings: ["vendor security alliance", "vsa-core", "vsa-full"],
    source: "Vendor Security Alliance questionnaire (vendorsecurityalliance.org)",
  },
];

/** Union of every fingerprint ID grammar — used to spot an ID anywhere in a cell/line. */
export const ANY_ID_PATTERN = FINGERPRINTS.filter((f) => f.idPattern)
  .map((f) => `(?:${f.idPattern})`)
  .join("|");
