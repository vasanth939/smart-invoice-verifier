export type ConfidenceLevel = "high" | "medium" | "low";

export type ExtractionSource =
  | "claude-vision"
  | "local-pdf-text"
  | "local-ocr";

export interface LineItem {
  id: string;
  description: string;
  quantity: number | null;
  unitPrice: number | null;
  lineTotal: number | null;
  confidence: ConfidenceLevel;
}

export interface FieldConfidence {
  vendorName: ConfidenceLevel;
  invoiceNumber: ConfidenceLevel;
  invoiceDate: ConfidenceLevel;
  dueDate: ConfidenceLevel;
  poNumber: ConfidenceLevel;
  currency: ConfidenceLevel;
  subtotal: ConfidenceLevel;
  taxAmount: ConfidenceLevel;
  total: ConfidenceLevel;
  lineItems: ConfidenceLevel;
}

export interface ExtractedInvoice {
  vendorName: string | null;
  vendorAddress?: string | null;
  vendorTaxId?: string | null;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  rawInvoiceDate?: string | null;
  dueDate: string | null;
  rawDueDate?: string | null;
  poNumber: string | null;
  currency: string;
  subtotal: number | null;
  taxAmount: number | null;
  taxRatePercent?: number | null;
  discountAmount?: number | null;
  total: number | null;
  lineItems: LineItem[];
  fieldConfidence: FieldConfidence;
  extractionSource: ExtractionSource;
  extractionNotes: string[];
  rawTextSnippet?: string;
}

export type LedgerStatus = "PAID" | "APPROVED" | "HELD" | "PENDING_REVIEW";

export interface LedgerRecord {
  id: string;
  vendorName: string;
  invoiceNumber: string;
  invoiceDate: string;
  poNumber: string | null;
  currency: string;
  total: number;
  status: LedgerStatus;
  recordedAt: string;
  recordedBy: string;
  notes?: string;
}

export interface CouncilPolicy {
  poRequiredThreshold: number;
  supervisorApprovalThreshold: number;
  staleInvoiceDays: number;
  mathTolerance: number;
  dateLocaleAssumption: "DMY" | "MDY";
}

export type IssueSeverity = "blocker" | "warning" | "info";

export type IssueCategory =
  | "duplicate"
  | "math"
  | "missing_field"
  | "date"
  | "confidence"
  | "policy";

export interface VerificationIssue {
  id: string;
  severity: IssueSeverity;
  category: IssueCategory;
  field?: string;
  title: string;
  detail: string;
}

export type TrustVerdict =
  | "SAFE_TO_APPROVE"
  | "NEEDS_HUMAN_REVIEW"
  | "HOLD_DO_NOT_PAY";

export interface LineItemDiscrepancy {
  index: number;
  description: string;
  expected: number;
  actual: number;
  diff: number;
}

export interface MathCheckSummary {
  lineItemDiscrepancies: LineItemDiscrepancy[];
  computedLineSum: number | null;
  subtotalDiff: number | null;
  expectedGrandTotal: number | null;
  grandTotalDiff: number | null;
}

export interface DuplicateMatch {
  ledgerRecord: LedgerRecord;
  matchType: "exact" | "near_duplicate";
  reason: string;
}

export interface VerificationResult {
  verdict: TrustVerdict;
  summary: string;
  issues: VerificationIssue[];
  mathChecks: MathCheckSummary;
  duplicateMatches: DuplicateMatch[];
}
