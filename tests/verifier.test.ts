import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY, INITIAL_LEDGER_RECORDS } from "@/lib/ledger";
import { parseInvoiceText } from "@/lib/local-parser";
import { ExtractedInvoice } from "@/lib/types";
import {
  isAmbiguousSlashDate,
  normalizeInvoiceNumber,
  normalizeVendorName,
  verifyInvoice,
} from "@/lib/verifier";

function makeCleanInvoice(
  overrides: Partial<ExtractedInvoice> = {}
): ExtractedInvoice {
  return {
    vendorName: "Apex Office Supplies Ltd",
    invoiceNumber: "AOS-10482",
    invoiceDate: "2026-12-03",
    rawInvoiceDate: "2026-12-03",
    dueDate: "2027-01-02",
    rawDueDate: "2027-01-02",
    poNumber: "PO-2026-4550",
    currency: "GBP",
    subtotal: 610,
    taxAmount: 122,
    discountAmount: 0,
    total: 732,
    lineItems: [
      {
        id: "li-1",
        description: "Recycled A4 Paper",
        quantity: 10,
        unitPrice: 24.5,
        lineTotal: 245,
        confidence: "high",
      },
      {
        id: "li-2",
        description: "Laser Toner",
        quantity: 4,
        unitPrice: 68,
        lineTotal: 272,
        confidence: "high",
      },
      {
        id: "li-3",
        description: "Lever Arch Files",
        quantity: 5,
        unitPrice: 18.6,
        lineTotal: 93,
        confidence: "high",
      },
    ],
    fieldConfidence: {
      vendorName: "high",
      invoiceNumber: "high",
      invoiceDate: "high",
      dueDate: "high",
      poNumber: "high",
      currency: "high",
      subtotal: "high",
      taxAmount: "high",
      total: "high",
      lineItems: "high",
    },
    extractionSource: "claude-vision",
    extractionNotes: [],
    ...overrides,
  };
}

describe("Normalization helpers", () => {
  it("normalizes vendor names by stripping legal suffixes and punctuation", () => {
    expect(normalizeVendorName("Thames Valley Roadworks Ltd.")).toBe(
      "thames valley roadworks"
    );
    expect(normalizeVendorName("Civic Catering & Events Co.")).toBe(
      "civic catering and events"
    );
  });

  it("normalizes invoice numbers consistently", () => {
    expect(normalizeInvoiceNumber("INV-2026-0891")).toBe("inv20260891");
    expect(normalizeInvoiceNumber("Invoice # INV 2026/0891")).toBe("inv20260891");
  });

  it("flags ambiguous slash dates where day and month are both <= 12", () => {
    expect(isAmbiguousSlashDate("04/05/2026")).toBe(true);
    expect(isAmbiguousSlashDate("18/05/2026")).toBe(false);
    expect(isAmbiguousSlashDate("06/06/2026")).toBe(false);
  });
});

describe("verifyInvoice deterministic checks", () => {
  const refDate = new Date("2026-12-08T12:00:00Z");

  it("approves a clean invoice with matching math, PO, and no duplicates", () => {
    const result = verifyInvoice(
      makeCleanInvoice(),
      INITIAL_LEDGER_RECORDS,
      DEFAULT_POLICY,
      refDate
    );
    expect(result.verdict).toBe("SAFE_TO_APPROVE");
    expect(result.issues.filter((i) => i.severity !== "info")).toHaveLength(0);
  });

  it("blocks an exact duplicate invoice already marked PAID", () => {
    const dup = makeCleanInvoice({
      vendorName: "Thames Valley Roadworks Limited",
      invoiceNumber: "INV-2026-0891",
      invoiceDate: "2026-11-12",
      poNumber: "PO-2026-4412",
      subtotal: 3566.67,
      taxAmount: 713.33,
      total: 4280,
      lineItems: [],
    });
    const result = verifyInvoice(
      dup,
      INITIAL_LEDGER_RECORDS,
      DEFAULT_POLICY,
      refDate
    );
    expect(result.verdict).toBe("HOLD_DO_NOT_PAY");
    expect(result.duplicateMatches[0]?.matchType).toBe("exact");
    expect(result.issues.some((i) => i.category === "duplicate")).toBe(true);
  });

  it("blocks when grand total disagrees with subtotal + tax", () => {
    const mathErr = makeCleanInvoice({
      vendorName: "Northbridge IT Managed Services",
      invoiceNumber: "NB-2026-419",
      subtotal: 2150,
      taxAmount: 430,
      total: 2880,
      lineItems: [
        {
          id: "1",
          description: "Firewall Monitoring",
          quantity: 1,
          unitPrice: 1450,
          lineTotal: 1450,
          confidence: "high",
        },
        {
          id: "2",
          description: "Audit Hours",
          quantity: 7,
          unitPrice: 100,
          lineTotal: 700,
          confidence: "high",
        },
      ],
    });
    const result = verifyInvoice(
      mathErr,
      INITIAL_LEDGER_RECORDS,
      DEFAULT_POLICY,
      refDate
    );
    expect(result.verdict).toBe("HOLD_DO_NOT_PAY");
    expect(result.mathChecks.grandTotalDiff).toBe(300);
  });

  it("flags near-duplicate when same vendor and amount appear within 14 days", () => {
    const nearDup = makeCleanInvoice({
      vendorName: "Civic Catering & Events Co.",
      invoiceNumber: "CC-7745",
      invoiceDate: "2026-12-04",
      poNumber: "PO-2026-4518",
      subtotal: 1050,
      discountAmount: 100,
      taxAmount: 190,
      total: 1140,
      lineItems: [
        {
          id: "1",
          description: "Buffet Catering",
          quantity: 60,
          unitPrice: 16,
          lineTotal: 960,
          confidence: "high",
        },
        {
          id: "2",
          description: "Tea Service",
          quantity: 2,
          unitPrice: 45,
          lineTotal: 90,
          confidence: "high",
        },
      ],
    });
    const result = verifyInvoice(
      nearDup,
      INITIAL_LEDGER_RECORDS,
      DEFAULT_POLICY,
      refDate
    );
    expect(result.verdict).toBe("NEEDS_HUMAN_REVIEW");
    expect(result.duplicateMatches[0]?.matchType).toBe("near_duplicate");
  });

  it("blocks when due date precedes invoice date or invoice number is missing", () => {
    const bad = makeCleanInvoice({
      invoiceNumber: null,
      invoiceDate: "2026-12-04",
      dueDate: "2026-11-28",
      total: 6450,
      subtotal: 5375,
      taxAmount: 1075,
      poNumber: null,
      lineItems: [],
    });
    const result = verifyInvoice(
      bad,
      INITIAL_LEDGER_RECORDS,
      DEFAULT_POLICY,
      refDate
    );
    expect(result.verdict).toBe("HOLD_DO_NOT_PAY");
    expect(result.issues.some((i) => i.id === "missing-invoiceNumber")).toBe(
      true
    );
    expect(
      result.issues.some((i) => i.id === "date-due-before-invoice")
    ).toBe(true);
    expect(result.issues.some((i) => i.id === "policy-high-value")).toBe(true);
  });
});

describe("Local text parser", () => {
  it("parses standard text invoice fields and detects ambiguous DMY date", () => {
    const raw = `GreenScape Parks & Grounds
Invoice No: GS-4189
Invoice Date: 04/05/2026
Due Date: 03/06/2026
PO Number: N/A
Memorial Park Hedge Trimming   12   £45.00   £540.00
Green Waste Disposal Skip      2    £85.00   £170.00
Subtotal: £710.00
VAT (20%): £142.00
Total Due: £852.00`;

    const parsed = parseInvoiceText(raw, "local-ocr", "DMY");
    expect(parsed.vendorName).toBe("GreenScape Parks & Grounds");
    expect(parsed.invoiceNumber).toBe("GS-4189");
    expect(parsed.invoiceDate).toBe("2026-05-04");
    expect(parsed.rawInvoiceDate).toBe("04/05/2026");
    expect(parsed.poNumber).toBeNull();
    expect(parsed.total).toBe(852);
    expect(parsed.lineItems).toHaveLength(2);
  });
});
