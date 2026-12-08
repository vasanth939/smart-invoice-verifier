import { ConfidenceLevel, ExtractedInvoice, ExtractionSource, LineItem } from "./types";

const MONTHS: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function normalizeDateString(
  raw: string | null | undefined,
  locale: "DMY" | "MDY" = "DMY"
): string | null {
  if (!raw) return null;
  const s = raw.trim();

  // ISO: YYYY-MM-DD
  const iso = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(s);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]);
    const d = Number(iso[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  // Numeric: DD/MM/YYYY or MM/DD/YYYY
  const slash = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(s);
  if (slash) {
    const a = Number(slash[1]);
    const b = Number(slash[2]);
    let y = Number(slash[3]);
    if (y < 100) y += 2000;

    let day: number;
    let month: number;
    if (a > 12) {
      day = a;
      month = b;
    } else if (b > 12) {
      month = a;
      day = b;
    } else if (locale === "DMY") {
      day = a;
      month = b;
    } else {
      month = a;
      day = b;
    }

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // Named month: "12 Nov 2026" or "Nov 12, 2026"
  const dmyText = /^(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})$/.exec(s);
  if (dmyText) {
    const day = Number(dmyText[1]);
    const month = MONTHS[dmyText[2].toLowerCase()];
    const year = Number(dmyText[3]);
    if (month && day >= 1 && day <= 31) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  const mdyText = /^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(s);
  if (mdyText) {
    const month = MONTHS[mdyText[1].toLowerCase()];
    const day = Number(mdyText[2]);
    const year = Number(mdyText[3]);
    if (month && day >= 1 && day <= 31) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  return null;
}

function parseMoney(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[£$€,\s]/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : null;
}

function detectCurrency(text: string): string {
  if (text.includes("£") || /\bGBP\b/i.test(text)) return "GBP";
  if (text.includes("€") || /\bEUR\b/i.test(text)) return "EUR";
  if (text.includes("$") || /\bUSD\b/i.test(text)) return "USD";
  return "GBP";
}

const SKIP_VENDOR_PATTERN =
  /^(invoice|tax invoice|bill to|ship to|remit to|city council|accounts payable|date|due date|po\b|purchase order|page \d)/i;

function extractVendor(lines: string[]): string | null {
  for (const line of lines) {
    const m = /^(?:from|supplier|vendor)\s*[:\-]\s*(.+)$/i.exec(line);
    if (m && m[1].trim().length > 2) return m[1].trim();
  }

  // Often the supplier company name is in the first 5 non-empty lines
  for (const line of lines.slice(0, 6)) {
    const trimmed = line
      .trim()
      .replace(/\s+(?:tax\s+invoice|invoice|statement)$/i, "")
      .trim();
    if (trimmed.length < 3 || trimmed.length > 75) continue;
    if (SKIP_VENDOR_PATTERN.test(trimmed)) continue;
    if (/^\d+$/.test(trimmed)) continue;
    if (/^vat\s*(no|reg|#)/i.test(trimmed)) continue;
    return trimmed;
  }
  return null;
}

function extractInvoiceNumber(text: string): string | null {
  const patterns = [
    /(?:invoice\s*(?:no\.?|number|#)|inv\s*(?:no\.?|#))\s*[:\-]?\s*([A-Za-z0-9][A-Za-z0-9\-/]{2,25})/i,
    /\b(INV[-/]\d{4}[-/]\d+|AOS[-/]\d+|NB[-/]\d{4}[-/]\d+|CC[-/]\d+|GS[-/]\d+)\b/i,
  ];
  for (const re of patterns) {
    const m = re.exec(text);
    if (m && m[1]) {
      const candidate = m[1].trim();
      if (
        !/^(date|total|amount|due|unassigned|missing|none|null|tbd|n\/?a)$/i.test(
          candidate
        )
      ) {
        return candidate;
      }
    }
  }
  return null;
}

function extractPoNumber(text: string): string | null {
  const patterns = [
    /(?:purchase\s*order|p\.?o\.?)(?:\s*(?:no\.?|number|#))?\s*[:\-]\s*([A-Za-z0-9][A-Za-z0-9\-/]{2,24})/i,
    /\b(PO[-/]\d{4}[-/]\d{2,8})\b/i,
  ];
  for (const re of patterns) {
    const m = re.exec(text);
    if (m && m[1]) {
      const val = m[1].trim();
      if (!/^(none|n\/?a|missing|required|date|number|no|nil)$/i.test(val)) {
        return val;
      }
    }
  }
  return null;
}

function extractDatePair(
  text: string,
  locale: "DMY" | "MDY"
): {
  invoiceDate: string | null;
  rawInvoiceDate: string | null;
  dueDate: string | null;
  rawDueDate: string | null;
} {
  const dateToken =
    "(\\d{4}[/-]\\d{1,2}[/-]\\d{1,2}|\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}|\\d{1,2}\\s+[A-Za-z]{3,9},?\\s+\\d{4}|[A-Za-z]{3,9}\\s+\\d{1,2},?\\s+\\d{4})";

  const invRe = new RegExp(
    `(?:invoice\\s*date|inv\\s*date|date\\s*issued|date)\\s*[:\\-]?\\s*${dateToken}`,
    "i"
  );
  const dueRe = new RegExp(
    `(?:due\\s*date|payment\\s*due|pay\\s*by)\\s*[:\\-]?\\s*${dateToken}`,
    "i"
  );

  const invMatch = invRe.exec(text);
  const dueMatch = dueRe.exec(text);

  const rawInvoiceDate = invMatch?.[1]?.trim() ?? null;
  const rawDueDate = dueMatch?.[1]?.trim() ?? null;

  return {
    invoiceDate: normalizeDateString(rawInvoiceDate, locale),
    rawInvoiceDate,
    dueDate: normalizeDateString(rawDueDate, locale),
    rawDueDate,
  };
}

function extractLineItems(
  lines: string[],
  baseConfidence: ConfidenceLevel
): LineItem[] {
  const items: LineItem[] = [];
  // Matches: "<description>  <qty>  <unitPrice>  <lineTotal>"
  // or "<description>  <qty> x <unitPrice>  <lineTotal>"
  const rowRe =
    /^(.{3,65}?)\s{1,}(\d+(?:\.\d+)?)\s*(?:x|@|\s)\s*[£$€]?([\d,]+\.\d{2})\s+[£$€]?([\d,]+\.\d{2})\s*$/i;

  for (const line of lines) {
    if (
      /^(subtotal|sub-total|vat|tax|total|grand total|discount|balance due)/i.test(
        line.trim()
      )
    ) {
      continue;
    }
    const m = rowRe.exec(line.trim());
    if (m) {
      const qty = Number(m[2]);
      const unitPrice = parseMoney(m[3]);
      const lineTotal = parseMoney(m[4]);
      if (Number.isFinite(qty) && unitPrice !== null && lineTotal !== null) {
        items.push({
          id: `li-${items.length + 1}`,
          description: m[1].trim(),
          quantity: qty,
          unitPrice,
          lineTotal,
          confidence: baseConfidence,
        });
      }
    }
  }
  return items;
}

function extractAmountByLabel(text: string, labelPattern: string): number | null {
  const re = new RegExp(
    `(?:${labelPattern})\\s*(?:\\([^)]*\\))?\\s*[:\\-]?\\s*-?[£$€]?\\s*([\\d,]+\\.\\d{2})`,
    "i"
  );
  const m = re.exec(text);
  return parseMoney(m?.[1]);
}

export function parseInvoiceText(
  rawText: string,
  source: ExtractionSource,
  locale: "DMY" | "MDY" = "DMY"
): ExtractedInvoice {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const isOcr = source === "local-ocr";
  const baseConf: ConfidenceLevel = isOcr ? "medium" : "high";

  const vendorName = extractVendor(lines);
  const invoiceNumber = extractInvoiceNumber(rawText);
  const poNumber = extractPoNumber(rawText);
  const currency = detectCurrency(rawText);
  const dates = extractDatePair(rawText, locale);
  const lineItems = extractLineItems(lines, isOcr ? "low" : "medium");

  const subtotal = extractAmountByLabel(rawText, "sub-?total|net\\s*amount");
  const taxAmount = extractAmountByLabel(rawText, "vat(?:\\s*@?\\s*\\d+%)?|sales\\s*tax|tax");
  const discountAmount = extractAmountByLabel(rawText, "discount|less\\s*discount");

  // Match Grand Total / Balance Due / Amount Due / Total (prefer explicit Grand Total / Amount Due / Total on its own line)
  let total = extractAmountByLabel(
    rawText,
    "grand\\s*total|total\\s*due|balance\\s*due|amount\\s*due"
  );
  if (total === null) {
    // Search line-by-line from bottom up for "Total" so we don't match "Line Total" header
    for (let i = lines.length - 1; i >= 0; i--) {
      const m = /^(?:total|total\s+payable|invoice\s+total)\s*[:\-]?\s*[£$€]?\s*([\d,]+\.\d{2})/i.exec(
        lines[i]
      );
      if (m) {
        total = parseMoney(m[1]);
        break;
      }
    }
  }

  const notes: string[] = [];
  if (isOcr) {
    notes.push(
      "Extracted via local Tesseract OCR fallback; skewed or noisy scans may misread digits or drop table columns."
    );
  }
  if (rawText.trim().length < 25) {
    notes.push(
      "Very little text was found in this file. If this is a scanned PDF without an embedded text layer, use Claude Vision mode."
    );
  }

  return {
    vendorName,
    vendorAddress: null,
    vendorTaxId: null,
    invoiceNumber,
    invoiceDate: dates.invoiceDate,
    rawInvoiceDate: dates.rawInvoiceDate,
    dueDate: dates.dueDate,
    rawDueDate: dates.rawDueDate,
    poNumber,
    currency,
    subtotal,
    taxAmount,
    taxRatePercent: null,
    discountAmount,
    total,
    lineItems,
    fieldConfidence: {
      vendorName: vendorName ? baseConf : "low",
      invoiceNumber: invoiceNumber ? baseConf : "low",
      invoiceDate: dates.invoiceDate ? baseConf : "low",
      dueDate: dates.dueDate ? baseConf : "medium",
      poNumber: poNumber ? baseConf : "medium",
      currency: "high",
      subtotal: subtotal !== null ? baseConf : "medium",
      taxAmount: taxAmount !== null ? baseConf : "medium",
      total: total !== null ? baseConf : "low",
      lineItems: lineItems.length > 0 ? (isOcr ? "low" : "medium") : "low",
    },
    extractionSource: source,
    extractionNotes: notes,
    rawTextSnippet: rawText.slice(0, 1200),
  };
}
