export interface SampleInvoiceMeta {
  id: string;
  title: string;
  fileName: string;
  publicPath: string;
  mimeType: string;
  scenarioTag: string;
  expectedOutcome: "SAFE_TO_APPROVE" | "NEEDS_HUMAN_REVIEW" | "HOLD_DO_NOT_PAY";
  description: string;
}

export const SAMPLE_INVOICES: SampleInvoiceMeta[] = [
  {
    id: "01-clean",
    title: "01. Clean Digital PDF",
    fileName: "01-clean-office-supplies.pdf",
    publicPath: "/samples/01-clean-office-supplies.pdf",
    mimeType: "application/pdf",
    scenarioTag: "Clean",
    expectedOutcome: "SAFE_TO_APPROVE",
    description: "Apex Office Supplies — clean PDF, valid PO, exact math.",
  },
  {
    id: "02-duplicate",
    title: "02. Duplicate (Already Paid)",
    fileName: "02-duplicate-roadworks.pdf",
    publicPath: "/samples/02-duplicate-roadworks.pdf",
    mimeType: "application/pdf",
    scenarioTag: "Duplicate",
    expectedOutcome: "HOLD_DO_NOT_PAY",
    description: "Thames Valley Roadworks INV-2026-0891 — already paid in ledger.",
  },
  {
    id: "03-math-error",
    title: "03. Math Overcharge (+£300)",
    fileName: "03-math-error-it-services.pdf",
    publicPath: "/samples/03-math-error-it-services.pdf",
    mimeType: "application/pdf",
    scenarioTag: "Math Error",
    expectedOutcome: "HOLD_DO_NOT_PAY",
    description: "Northbridge IT — total printed as £2,880 instead of £2,580.",
  },
  {
    id: "04-messy-scan",
    title: "04. Skewed Scan + Ambiguous Date",
    fileName: "04-messy-scan-landscaping.png",
    publicPath: "/samples/04-messy-scan-landscaping.png",
    mimeType: "image/png",
    scenarioTag: "Messy Scan",
    expectedOutcome: "NEEDS_HUMAN_REVIEW",
    description: "GreenScape scan — tilted, noisy, missing PO, ambiguous 04/05/2026.",
  },
  {
    id: "05-emergency",
    title: "05. Blurry Scan + Missing Inv #",
    fileName: "05-messy-emergency-plumbing.png",
    publicPath: "/samples/05-messy-emergency-plumbing.png",
    mimeType: "image/png",
    scenarioTag: "Critical",
    expectedOutcome: "HOLD_DO_NOT_PAY",
    description: "RapidResponse Plumbing — blurred scan, missing invoice #, >£5k, bad due date.",
  },
  {
    id: "06-near-dup",
    title: "06. Discount + Near-Duplicate",
    fileName: "06-catering-discount-near-dup.pdf",
    publicPath: "/samples/06-catering-discount-near-dup.pdf",
    mimeType: "application/pdf",
    scenarioTag: "Near-Dup",
    expectedOutcome: "NEEDS_HUMAN_REVIEW",
    description: "Civic Catering — new invoice # but identical £1,140 total from same week.",
  },
];
