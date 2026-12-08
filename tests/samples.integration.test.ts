import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY, INITIAL_LEDGER_RECORDS } from "@/lib/ledger";
import { parseInvoiceText } from "@/lib/local-parser";
import { extractPdfTextWithLayout } from "@/lib/pdf-text";
import { verifyInvoice } from "@/lib/verifier";

const SAMPLES_DIR = path.join(process.cwd(), "public", "samples");
const REF_DATE = new Date("2026-12-08T12:00:00Z");

async function extractPdfSample(fileName: string) {
  const bytes = await fs.readFile(path.join(SAMPLES_DIR, fileName));
  const combined = await extractPdfTextWithLayout(new Uint8Array(bytes));
  const parsed = parseInvoiceText(combined, "local-pdf-text", "DMY");
  const verification = verifyInvoice(
    parsed,
    INITIAL_LEDGER_RECORDS,
    DEFAULT_POLICY,
    REF_DATE
  );
  return { combined, parsed, verification };
}

describe("PDF test invoices end-to-end (local PDF extractor + verifier)", () => {
  it("01-clean-office-supplies.pdf -> SAFE_TO_APPROVE", async () => {
    const { parsed, verification } = await extractPdfSample(
      "01-clean-office-supplies.pdf"
    );
    expect(parsed.vendorName).toContain("Apex Office Supplies");
    expect(parsed.invoiceNumber).toBe("AOS-10482");
    expect(parsed.poNumber).toBe("PO-2026-4550");
    expect(parsed.total).toBe(732);
    expect(verification.verdict).toBe("SAFE_TO_APPROVE");
  });

  it("02-duplicate-roadworks.pdf -> HOLD_DO_NOT_PAY (duplicate)", async () => {
    const { parsed, verification } = await extractPdfSample(
      "02-duplicate-roadworks.pdf"
    );
    expect(parsed.invoiceNumber).toBe("INV-2026-0891");
    expect(verification.verdict).toBe("HOLD_DO_NOT_PAY");
    expect(verification.duplicateMatches[0]?.matchType).toBe("exact");
  });

  it("03-math-error-it-services.pdf -> HOLD_DO_NOT_PAY (math mismatch +300)", async () => {
    const { parsed, verification } = await extractPdfSample(
      "03-math-error-it-services.pdf"
    );
    expect(parsed.invoiceNumber).toBe("NB-2026-419");
    expect(parsed.subtotal).toBe(2150);
    expect(parsed.taxAmount).toBe(430);
    expect(parsed.total).toBe(2880);
    expect(verification.verdict).toBe("HOLD_DO_NOT_PAY");
    expect(verification.mathChecks.grandTotalDiff).toBe(300);
  });

  it("06-catering-discount-near-dup.pdf -> NEEDS_HUMAN_REVIEW (near-duplicate)", async () => {
    const { parsed, verification } = await extractPdfSample(
      "06-catering-discount-near-dup.pdf"
    );
    expect(parsed.invoiceNumber).toBe("CC-7745");
    expect(parsed.total).toBe(1140);
    expect(verification.verdict).toBe("NEEDS_HUMAN_REVIEW");
    expect(verification.duplicateMatches[0]?.matchType).toBe("near_duplicate");
  });
});

describe("Messy PNG scan OCR output -> parser + verifier", () => {
  it("04-messy-scan-landscaping.png -> NEEDS_HUMAN_REVIEW (missing PO, ambiguous date, stale)", () => {
    const tesseractOutput = `GreenScape Parks g Grounds INVOICE
Meadow Yard, Swindon SN1 3ki
Bill To: Oakridge City Council Invoice No: GS-4189
PO Number: N/a Invoice Date: 04/05/2026
Due Date: 03/06/2026
Description Qty Unit Total
Memorial Park Hedge Trimming 12 £45.00 £540.00
Green Waste Disposal Skip 2 £85.00 £170.00
Subtotal: £710.00
VAT (20%): £142.00
Total Due: £852.00`;

    const parsed = parseInvoiceText(tesseractOutput, "local-ocr", "DMY");
    const verification = verifyInvoice(
      parsed,
      INITIAL_LEDGER_RECORDS,
      DEFAULT_POLICY,
      REF_DATE
    );

    expect(parsed.invoiceNumber).toBe("GS-4189");
    expect(parsed.poNumber).toBeNull();
    expect(parsed.rawInvoiceDate).toBe("04/05/2026");
    expect(parsed.total).toBe(852);
    expect(verification.verdict).toBe("NEEDS_HUMAN_REVIEW");
    expect(
      verification.issues.some((i) => i.id === "date-ambiguous-invoice")
    ).toBe(true);
    expect(verification.issues.some((i) => i.id === "policy-missing-po")).toBe(
      true
    );
  });

  it("05-messy-emergency-plumbing.png -> HOLD_DO_NOT_PAY (missing inv #, bad due date, catches OCR £6375 misread)", () => {
    const tesseractOutput = `RapidResponse Plumbing & Heating STATEMENT
24hr Emergency Civic Contractors
To: Oakridge City Council Invoice No: [UNASSIGNED]
Invoice Date: 2026-12-04
Due Date: 2026-11-28
Work Carried Out Qty Rate Amount
Town Hall Boiler Valve Replacement 1 £4875.00 £4875.00
Emergency Night Callout 1 £500.00 £500.00
Subtotal: £6375.00
VAT (20%): £1075.00
Total Due: £6450.00`;

    const parsed = parseInvoiceText(tesseractOutput, "local-ocr", "DMY");
    const verification = verifyInvoice(
      parsed,
      INITIAL_LEDGER_RECORDS,
      DEFAULT_POLICY,
      REF_DATE
    );

    expect(parsed.invoiceNumber).toBeNull();
    expect(parsed.subtotal).toBe(6375);
    expect(parsed.total).toBe(6450);
    expect(verification.verdict).toBe("HOLD_DO_NOT_PAY");
    expect(
      verification.issues.some((i) => i.id === "missing-invoiceNumber")
    ).toBe(true);
    expect(
      verification.issues.some((i) => i.id === "date-due-before-invoice")
    ).toBe(true);
    expect(verification.issues.some((i) => i.id === "math-subtotal")).toBe(
      true
    );
  });
});
