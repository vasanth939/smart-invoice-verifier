import {
  DuplicateMatch,
  ExtractedInvoice,
  LedgerRecord,
  CouncilPolicy,
  TrustVerdict,
  VerificationIssue,
  VerificationResult,
  LineItemDiscrepancy,
} from "./types";

const LEGAL_SUFFIXES = new Set([
  "ltd",
  "limited",
  "inc",
  "incorporated",
  "llc",
  "plc",
  "co",
  "company",
  "corp",
  "corporation",
  "gmbh",
  "llp",
]);

export function normalizeVendorName(name: string | null | undefined): string {
  if (!name) return "";
  const cleaned = name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 0 && !LEGAL_SUFFIXES.has(token));
  return cleaned.join(" ").trim();
}

export function normalizeInvoiceNumber(
  inv: string | null | undefined
): string {
  if (!inv) return "";
  return inv
    .toLowerCase()
    .replace(/^(?:invoice|inv)\s*(?:no\.?|number|#)\s*[:#-]?\s*/i, "")
    .replace(/^(?:invoice|no\.?|#)\s*[:#-]?\s*/i, "")
    .replace(/[^a-z0-9]/g, "");
}

function tokenJaccardSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const setA = new Set(a.split(" ").filter(Boolean));
  const setB = new Set(b.split(" ").filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function parseIsoDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d;
}

export function isAmbiguousSlashDate(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(raw.trim());
  if (!match) return false;
  const first = Number(match[1]);
  const second = Number(match[2]);
  return first >= 1 && first <= 12 && second >= 1 && second <= 12 && first !== second;
}

function formatMoney(amount: number, currency: string): string {
  const symbol =
    currency === "GBP"
      ? "£"
      : currency === "USD"
        ? "$"
        : currency === "EUR"
          ? "€"
          : `${currency} `;
  return `${symbol}${amount.toFixed(2)}`;
}

export function verifyInvoice(
  invoice: ExtractedInvoice,
  ledger: LedgerRecord[],
  policy: CouncilPolicy,
  referenceDate: Date = new Date()
): VerificationResult {
  const issues: VerificationIssue[] = [];
  const duplicateMatches: DuplicateMatch[] = [];

  // 1. Missing required fields
  const requiredFields: Array<{
    key: keyof ExtractedInvoice;
    label: string;
    value: unknown;
  }> = [
    { key: "vendorName", label: "Vendor / Supplier Name", value: invoice.vendorName },
    { key: "invoiceNumber", label: "Invoice Number", value: invoice.invoiceNumber },
    { key: "invoiceDate", label: "Invoice Date", value: invoice.invoiceDate },
    { key: "total", label: "Invoice Total", value: invoice.total },
  ];

  for (const req of requiredFields) {
    const missing =
      req.value === null ||
      req.value === undefined ||
      (typeof req.value === "string" && req.value.trim() === "");
    if (missing) {
      issues.push({
        id: `missing-${req.key}`,
        severity: "blocker",
        category: "missing_field",
        field: req.key,
        title: `Missing required field: ${req.label}`,
        detail: `${req.label} could not be extracted from the invoice. Enter or verify it manually before approval.`,
      });
    }
  }

  // 2. Duplicate & near-duplicate detection against Council Ledger
  const normVendor = normalizeVendorName(invoice.vendorName);
  const normInvNum = normalizeInvoiceNumber(invoice.invoiceNumber);
  const parsedInvDate = parseIsoDate(invoice.invoiceDate);

  for (const record of ledger) {
    const recVendor = normalizeVendorName(record.vendorName);
    const recInvNum = normalizeInvoiceNumber(record.invoiceNumber);
    const vendorSim = tokenJaccardSimilarity(normVendor, recVendor);
    const vendorMatches =
      normVendor !== "" &&
      recVendor !== "" &&
      (normVendor === recVendor || vendorSim >= 0.65);

    const invMatches =
      normInvNum !== "" && recInvNum !== "" && normInvNum === recInvNum;

    if (vendorMatches && invMatches) {
      const reason = `Matches ledger record ${record.id} (${record.vendorName}, #${record.invoiceNumber}, status: ${record.status}, ${formatMoney(record.total, record.currency)} on ${record.invoiceDate}).`;
      duplicateMatches.push({
        ledgerRecord: record,
        matchType: "exact",
        reason,
      });
      issues.push({
        id: `dup-exact-${record.id}`,
        severity: "blocker",
        category: "duplicate",
        field: "invoiceNumber",
        title: `Duplicate invoice detected (${record.status})`,
        detail: `${reason} Paying this would result in a double payment.`,
      });
      continue;
    }

    if (invMatches && !vendorMatches) {
      const reason = `Invoice number #${record.invoiceNumber} already exists on ledger for "${record.vendorName}" (${record.status}).`;
      duplicateMatches.push({
        ledgerRecord: record,
        matchType: "near_duplicate",
        reason,
      });
      issues.push({
        id: `dup-invnum-${record.id}`,
        severity: "warning",
        category: "duplicate",
        field: "invoiceNumber",
        title: "Matching invoice number under a different vendor name",
        detail: `${reason} Confirm whether this is a supplier name variation or re-issued invoice.`,
      });
      continue;
    }

    // Near-duplicate: same vendor + identical total within 14 days
    if (
      vendorMatches &&
      invoice.total !== null &&
      Math.abs(invoice.total - record.total) <= 0.01
    ) {
      const recDate = parseIsoDate(record.invoiceDate);
      const daysApart =
        parsedInvDate && recDate
          ? Math.abs(
              (parsedInvDate.getTime() - recDate.getTime()) /
                (1000 * 60 * 60 * 24)
            )
          : null;

      if (daysApart === null || daysApart <= 14) {
        const reason = `Same supplier (${record.vendorName}) and identical amount (${formatMoney(record.total, record.currency)}) recorded on ${record.invoiceDate} under #${record.invoiceNumber} (${record.status}).`;
        duplicateMatches.push({
          ledgerRecord: record,
          matchType: "near_duplicate",
          reason,
        });
        issues.push({
          id: `dup-near-${record.id}`,
          severity: "warning",
          category: "duplicate",
          field: "total",
          title: "Potential near-duplicate invoice (same vendor & amount)",
          detail: `${reason} Verify this is a genuinely separate delivery and not a renumbered duplicate.`,
        });
      }
    }
  }

  // 3. Arithmetic & line-item math verification
  const lineItemDiscrepancies: LineItemDiscrepancy[] = [];
  let computedLineSum: number | null = null;

  if (invoice.lineItems.length > 0) {
    invoice.lineItems.forEach((item, idx) => {
      if (
        item.quantity !== null &&
        item.unitPrice !== null &&
        item.lineTotal !== null
      ) {
        const expected = roundMoney(item.quantity * item.unitPrice);
        const diff = roundMoney(item.lineTotal - expected);
        if (Math.abs(diff) > policy.mathTolerance) {
          lineItemDiscrepancies.push({
            index: idx,
            description: item.description || `Line ${idx + 1}`,
            expected,
            actual: item.lineTotal,
            diff,
          });
          issues.push({
            id: `math-line-${idx}`,
            severity: "blocker",
            category: "math",
            field: "lineItems",
            title: `Line item ${idx + 1} arithmetic mismatch`,
            detail: `"${item.description || `Line ${idx + 1}`}": ${item.quantity} × ${formatMoney(item.unitPrice, invoice.currency)} = ${formatMoney(expected, invoice.currency)}, but invoice lists ${formatMoney(item.lineTotal, invoice.currency)} (diff ${diff > 0 ? "+" : ""}${diff.toFixed(2)}).`,
          });
        }
      }
    });

    const allLineTotalsPresent = invoice.lineItems.every(
      (li) => li.lineTotal !== null
    );
    if (allLineTotalsPresent) {
      computedLineSum = roundMoney(
        invoice.lineItems.reduce((acc, li) => acc + (li.lineTotal ?? 0), 0)
      );
    }
  }

  let subtotalDiff: number | null = null;
  if (computedLineSum !== null && invoice.subtotal !== null) {
    subtotalDiff = roundMoney(invoice.subtotal - computedLineSum);
    if (Math.abs(subtotalDiff) > policy.mathTolerance) {
      issues.push({
        id: "math-subtotal",
        severity: "blocker",
        category: "math",
        field: "subtotal",
        title: "Subtotal does not match sum of line items",
        detail: `Line items sum to ${formatMoney(computedLineSum, invoice.currency)}, but invoice subtotal is ${formatMoney(invoice.subtotal, invoice.currency)} (difference ${subtotalDiff > 0 ? "+" : ""}${subtotalDiff.toFixed(2)}).`,
      });
    }
  }

  let expectedGrandTotal: number | null = null;
  let grandTotalDiff: number | null = null;
  const baseNet = invoice.subtotal ?? computedLineSum;
  if (baseNet !== null && invoice.total !== null) {
    const tax = invoice.taxAmount ?? 0;
    const discount = invoice.discountAmount ?? 0;
    expectedGrandTotal = roundMoney(baseNet + tax - discount);
    grandTotalDiff = roundMoney(invoice.total - expectedGrandTotal);
    if (Math.abs(grandTotalDiff) > policy.mathTolerance) {
      issues.push({
        id: "math-grand-total",
        severity: "blocker",
        category: "math",
        field: "total",
        title: "Invoice total does not match subtotal + tax - discount",
        detail: `Calculated ${formatMoney(baseNet, invoice.currency)} + tax ${formatMoney(tax, invoice.currency)}${discount ? ` - discount ${formatMoney(discount, invoice.currency)}` : ""} = ${formatMoney(expectedGrandTotal, invoice.currency)}, but invoice states ${formatMoney(invoice.total, invoice.currency)} (difference ${grandTotalDiff > 0 ? "+" : ""}${grandTotalDiff.toFixed(2)}).`,
      });
    }
  }

  if (invoice.total !== null && invoice.total <= 0) {
    issues.push({
      id: "math-non-positive-total",
      severity: "blocker",
      category: "math",
      field: "total",
      title: "Non-positive invoice total",
      detail: `Invoice total is ${formatMoney(invoice.total, invoice.currency)}. If this is a credit note, process via the credit-note workflow rather than standard payment.`,
    });
  }

  // 4. Date validity & ambiguity checks
  const parsedDueDate = parseIsoDate(invoice.dueDate);
  if (invoice.invoiceDate && !parsedInvDate) {
    issues.push({
      id: "date-invalid-invoice",
      severity: "blocker",
      category: "date",
      field: "invoiceDate",
      title: "Invalid or unparseable invoice date",
      detail: `Invoice date "${invoice.invoiceDate}" is not a valid calendar date.`,
    });
  }

  if (invoice.dueDate && !parsedDueDate) {
    issues.push({
      id: "date-invalid-due",
      severity: "warning",
      category: "date",
      field: "dueDate",
      title: "Unparseable due date",
      detail: `Due date "${invoice.dueDate}" could not be normalized cleanly.`,
    });
  }

  if (parsedInvDate && parsedDueDate && parsedDueDate.getTime() < parsedInvDate.getTime()) {
    issues.push({
      id: "date-due-before-invoice",
      severity: "blocker",
      category: "date",
      field: "dueDate",
      title: "Due date is earlier than invoice date",
      detail: `Due date (${invoice.dueDate}) precedes invoice date (${invoice.invoiceDate}). Check for OCR digit swap or supplier typo.`,
    });
  }

  if (isAmbiguousSlashDate(invoice.rawInvoiceDate)) {
    issues.push({
      id: "date-ambiguous-invoice",
      severity: "warning",
      category: "date",
      field: "invoiceDate",
      title: `Ambiguous date format "${invoice.rawInvoiceDate}"`,
      detail: `Both day and month values are ≤ 12. Assumed ${policy.dateLocaleAssumption} format (${invoice.invoiceDate}); verify against supplier locale.`,
    });
  }

  if (parsedInvDate) {
    const diffDays =
      (referenceDate.getTime() - parsedInvDate.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays > policy.staleInvoiceDays) {
      issues.push({
        id: "date-stale",
        severity: "warning",
        category: "date",
        field: "invoiceDate",
        title: `Stale invoice (${Math.floor(diffDays)} days old)`,
        detail: `Invoice is older than ${policy.staleInvoiceDays} days. Confirm it was not already settled in an earlier accounting period.`,
      });
    } else if (diffDays < -7) {
      issues.push({
        id: "date-future",
        severity: "warning",
        category: "date",
        field: "invoiceDate",
        title: "Future-dated invoice",
        detail: `Invoice date (${invoice.invoiceDate}) is more than 7 days in the future.`,
      });
    }
  }

  // 5. Confidence gating
  const criticalConfidenceFields: Array<{
    key: keyof ExtractedInvoice["fieldConfidence"];
    label: string;
  }> = [
    { key: "vendorName", label: "Vendor Name" },
    { key: "invoiceNumber", label: "Invoice Number" },
    { key: "invoiceDate", label: "Invoice Date" },
    { key: "total", label: "Invoice Total" },
  ];

  for (const cf of criticalConfidenceFields) {
    const level = invoice.fieldConfidence[cf.key];
    if (level === "low") {
      issues.push({
        id: `conf-low-${cf.key}`,
        severity: "blocker",
        category: "confidence",
        field: cf.key,
        title: `Low extraction confidence on ${cf.label}`,
        detail: `${cf.label} was difficult to read (blur, skew, or handwriting). Inspect the original document before approving.`,
      });
    } else if (level === "medium") {
      issues.push({
        id: `conf-med-${cf.key}`,
        severity: "warning",
        category: "confidence",
        field: cf.key,
        title: `Medium confidence on ${cf.label}`,
        detail: `Double-check ${cf.label} against the document image on the left.`,
      });
    }
  }

  if (invoice.fieldConfidence.lineItems === "low") {
    issues.push({
      id: "conf-low-lineItems",
      severity: "warning",
      category: "confidence",
      field: "lineItems",
      title: "Low confidence on line items table",
      detail: "Some line-item descriptions or numbers were unclear in the source document.",
    });
  }

  // 6. Council policy checks (PO requirement & supervisor sign-off)
  if (
    invoice.total !== null &&
    invoice.total >= policy.poRequiredThreshold &&
    (!invoice.poNumber || invoice.poNumber.trim() === "")
  ) {
    issues.push({
      id: "policy-missing-po",
      severity: "warning",
      category: "policy",
      field: "poNumber",
      title: `Missing Purchase Order (PO) for invoice ≥ ${formatMoney(policy.poRequiredThreshold, invoice.currency)}`,
      detail: `Council policy requires a valid PO reference for invoices at or above ${formatMoney(policy.poRequiredThreshold, invoice.currency)}.`,
    });
  }

  if (
    invoice.total !== null &&
    invoice.total >= policy.supervisorApprovalThreshold
  ) {
    issues.push({
      id: "policy-high-value",
      severity: "warning",
      category: "policy",
      field: "total",
      title: `High-value invoice (≥ ${formatMoney(policy.supervisorApprovalThreshold, invoice.currency)})`,
      detail: `Invoices at or above ${formatMoney(policy.supervisorApprovalThreshold, invoice.currency)} require second-line AP supervisor co-approval.`,
    });
  }

  if (invoice.extractionSource !== "claude-vision") {
    issues.push({
      id: "info-fallback-extractor",
      severity: "info",
      category: "confidence",
      title:
        invoice.extractionSource === "local-ocr"
          ? "Extracted using Local OCR fallback (no AI key)"
          : "Extracted using Local PDF text parser (no AI key)",
      detail:
        "Configure an Anthropic API key in Settings for multimodal Claude vision extraction on complex layouts and scans.",
    });
  }

  // Determine overall verdict
  const hasBlocker = issues.some((i) => i.severity === "blocker");
  const hasWarning = issues.some((i) => i.severity === "warning");

  let verdict: TrustVerdict = "SAFE_TO_APPROVE";
  let summary =
    "All required fields extracted with high confidence, arithmetic reconciles, and no duplicate or policy issues were detected.";

  if (hasBlocker) {
    verdict = "HOLD_DO_NOT_PAY";
    const blockers = issues.filter((i) => i.severity === "blocker");
    summary = `${blockers.length} critical blocker${blockers.length > 1 ? "s" : ""} found (${blockers.map((b) => b.title).slice(0, 2).join("; ")}). Do not pay until resolved.`;
  } else if (hasWarning) {
    verdict = "NEEDS_HUMAN_REVIEW";
    const warnings = issues.filter((i) => i.severity === "warning");
    summary = `No math errors or exact duplicates found, but ${warnings.length} item${warnings.length > 1 ? "s" : ""} require human confirmation before payment.`;
  }

  return {
    verdict,
    summary,
    issues,
    mathChecks: {
      lineItemDiscrepancies,
      computedLineSum,
      subtotalDiff,
      expectedGrandTotal,
      grandTotalDiff,
    },
    duplicateMatches,
  };
}
