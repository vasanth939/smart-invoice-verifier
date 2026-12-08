"use client";

import React, { useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Download,
  Info,
  Plus,
  ShieldAlert,
  Trash2,
  UserCheck,
  XCircle,
} from "lucide-react";
import {
  ConfidenceLevel,
  ExtractedInvoice,
  LedgerStatus,
  LineItem,
  VerificationResult,
} from "@/lib/types";
import { roundMoney } from "@/lib/verifier";

interface VerificationPanelProps {
  invoice: ExtractedInvoice | null;
  verification: VerificationResult | null;
  error: string | null;
  onChangeInvoice: (updated: ExtractedInvoice) => void;
  onRecordDecision: (status: LedgerStatus, note: string) => void;
}

function ConfidenceBadge({ level }: { level: ConfidenceLevel }) {
  const styles =
    level === "high"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : level === "medium"
        ? "bg-amber-50 text-amber-700 border-amber-200"
        : "bg-rose-50 text-rose-700 border-rose-200";
  const label = level === "high" ? "High" : level === "medium" ? "Med" : "Low";
  return (
    <span
      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${styles}`}
    >
      {label}
    </span>
  );
}

function currencySymbol(currency: string): string {
  if (currency === "GBP") return "£";
  if (currency === "USD") return "$";
  if (currency === "EUR") return "€";
  return `${currency} `;
}

export function VerificationPanel({
  invoice,
  verification,
  error,
  onChangeInvoice,
  onRecordDecision,
}: VerificationPanelProps) {
  const [overrideChecked, setOverrideChecked] = useState(false);
  const [clerkNote, setClerkNote] = useState("");
  const [decisionBanner, setDecisionBanner] = useState<string | null>(null);

  if (error) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <AlertOctagon className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-rose-900">
              Extraction Error
            </h2>
            <p className="text-sm text-rose-700 mt-1">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  if (!invoice || !verification) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm h-full flex flex-col items-center justify-center text-center">
        <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-base font-semibold text-slate-900">
          Ready to Verify Supplier Invoices
        </h2>
        <p className="text-sm text-slate-500 max-w-md mt-1.5">
          Upload an invoice PDF or scan on the left (or click any of the 6 test invoices) to extract fields, check arithmetic, detect duplicates against the council ledger, and see a clear trust verdict.
        </p>
      </div>
    );
  }

  const updateField = <K extends keyof ExtractedInvoice>(
    key: K,
    value: ExtractedInvoice[K],
    confidenceKey?: keyof ExtractedInvoice["fieldConfidence"]
  ) => {
    setDecisionBanner(null);
    setOverrideChecked(false);
    const nextConfidence = { ...invoice.fieldConfidence };
    if (confidenceKey) {
      nextConfidence[confidenceKey] = "high";
    }
    onChangeInvoice({
      ...invoice,
      [key]: value,
      fieldConfidence: nextConfidence,
    });
  };

  const updateNumberField = (
    key: "subtotal" | "taxAmount" | "discountAmount" | "total",
    raw: string,
    confidenceKey?: keyof ExtractedInvoice["fieldConfidence"]
  ) => {
    const parsed = raw.trim() === "" ? null : Number(raw);
    if (raw.trim() !== "" && !Number.isFinite(parsed)) return;
    updateField(key, parsed, confidenceKey);
  };

  const updateLineItem = (index: number, patch: Partial<LineItem>) => {
    setDecisionBanner(null);
    const updated = invoice.lineItems.map((item, i) =>
      i === index ? { ...item, ...patch, confidence: "high" as const } : item
    );
    onChangeInvoice({
      ...invoice,
      lineItems: updated,
      fieldConfidence: { ...invoice.fieldConfidence, lineItems: "high" },
    });
  };

  const addLineItem = () => {
    const updated: LineItem[] = [
      ...invoice.lineItems,
      {
        id: `li-${Date.now()}`,
        description: "",
        quantity: 1,
        unitPrice: 0,
        lineTotal: 0,
        confidence: "high",
      },
    ];
    onChangeInvoice({ ...invoice, lineItems: updated });
  };

  const removeLineItem = (index: number) => {
    const updated = invoice.lineItems.filter((_, i) => i !== index);
    onChangeInvoice({ ...invoice, lineItems: updated });
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      verdict: verification.verdict,
      summary: verification.summary,
      invoice,
      verificationIssues: verification.issues,
      mathChecks: verification.mathChecks,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${invoice.invoiceNumber || "invoice"}-verified.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const verdictConfig =
    verification.verdict === "SAFE_TO_APPROVE"
      ? {
          bg: "bg-emerald-50 border-emerald-300",
          titleColor: "text-emerald-950",
          textColor: "text-emerald-800",
          badgeBg: "bg-emerald-600 text-white",
          label: "SAFE TO APPROVE",
          icon: <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />,
        }
      : verification.verdict === "NEEDS_HUMAN_REVIEW"
        ? {
            bg: "bg-amber-50 border-amber-300",
            titleColor: "text-amber-950",
            textColor: "text-amber-900",
            badgeBg: "bg-amber-500 text-white",
            label: "NEEDS HUMAN REVIEW",
            icon: <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0" />,
          }
        : {
            bg: "bg-rose-50 border-rose-300",
            titleColor: "text-rose-950",
            textColor: "text-rose-900",
            badgeBg: "bg-rose-600 text-white",
            label: "HOLD — DO NOT PAY",
            icon: <AlertOctagon className="w-6 h-6 text-rose-600 shrink-0" />,
          };

  const blockers = verification.issues.filter((i) => i.severity === "blocker");
  const warnings = verification.issues.filter((i) => i.severity === "warning");
  const infos = verification.issues.filter((i) => i.severity === "info");

  const sym = currencySymbol(invoice.currency);
  const approveBlocked =
    verification.verdict === "HOLD_DO_NOT_PAY" && !overrideChecked;

  const fieldHasIssue = (fieldName: string) =>
    verification.issues.find(
      (i) => i.field === fieldName && i.severity !== "info"
    );

  return (
    <div className="space-y-4">
      {/* 1. Trust Verdict Banner */}
      <div className={`rounded-xl border p-4 shadow-sm ${verdictConfig.bg}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {verdictConfig.icon}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`text-xs font-bold tracking-wide px-2.5 py-0.5 rounded-full ${verdictConfig.badgeBg}`}
                >
                  {verdictConfig.label}
                </span>
                <span className="text-xs font-medium px-2 py-0.5 rounded bg-white/80 text-slate-700 border border-slate-200">
                  {invoice.extractionSource === "claude-vision"
                    ? "AI: Claude Vision"
                    : invoice.extractionSource === "local-pdf-text"
                      ? "Fallback: Local PDF Parser"
                      : "Fallback: Local OCR"}
                </span>
              </div>
              <p className={`text-sm font-medium mt-1.5 ${verdictConfig.titleColor}`}>
                {verification.summary}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Duplicate Payment Alert */}
      {verification.duplicateMatches.length > 0 && (
        <div className="rounded-xl border border-rose-300 bg-rose-50/70 p-4 space-y-2">
          <div className="flex items-center gap-2 text-rose-900 font-semibold text-sm">
            <AlertOctagon className="w-4 h-4 text-rose-600" />
            <span>
              Council Payment Ledger Match (
              {verification.duplicateMatches[0].matchType === "exact"
                ? "Exact Duplicate"
                : "Near-Duplicate Warning"}
              )
            </span>
          </div>
          {verification.duplicateMatches.map((m) => (
            <div
              key={m.ledgerRecord.id}
              className="bg-white rounded-lg border border-rose-200 p-3 text-xs text-slate-700 space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">
                  {m.ledgerRecord.vendorName} — #{m.ledgerRecord.invoiceNumber}
                </span>
                <span className="font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-800">
                  {m.ledgerRecord.status}
                </span>
              </div>
              <p>
                Recorded Amount:{" "}
                <strong>
                  {currencySymbol(m.ledgerRecord.currency)}
                  {m.ledgerRecord.total.toFixed(2)}
                </strong>{" "}
                · Invoice Date: {m.ledgerRecord.invoiceDate} · Clerk:{" "}
                {m.ledgerRecord.recordedBy}
              </p>
              {m.ledgerRecord.notes && (
                <p className="text-slate-500">Note: {m.ledgerRecord.notes}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 3. Verification Checks Breakdown */}
      {(blockers.length > 0 || warnings.length > 0 || infos.length > 0 || invoice.extractionNotes.length > 0) && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Verification & Audit Checks ({blockers.length} blockers,{" "}
            {warnings.length} warnings)
          </h3>

          <div className="space-y-2">
            {blockers.map((issue) => (
              <div
                key={issue.id}
                className="flex items-start gap-2.5 rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-xs"
              >
                <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-rose-950">{issue.title}</p>
                  <p className="text-rose-800 mt-0.5">{issue.detail}</p>
                </div>
              </div>
            ))}

            {warnings.map((issue) => (
              <div
                key={issue.id}
                className="flex items-start gap-2.5 rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-xs"
              >
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-amber-950">{issue.title}</p>
                  <p className="text-amber-900 mt-0.5">{issue.detail}</p>
                </div>
              </div>
            ))}

            {infos.map((issue) => (
              <div
                key={issue.id}
                className="flex items-start gap-2.5 rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-xs"
              >
                <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-800">{issue.title}</p>
                  <p className="text-slate-600 mt-0.5">{issue.detail}</p>
                </div>
              </div>
            ))}

            {invoice.extractionNotes.map((note, idx) => (
              <div
                key={`note-${idx}`}
                className="flex items-start gap-2 rounded-lg bg-blue-50/70 border border-blue-200 p-2.5 text-xs text-blue-900"
              >
                <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Extractor note:</strong> {note}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Editable Structured Fields */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Extracted Invoice Fields (Editable — Live Re-Verified)
          </h3>
          <span className="text-[11px] text-slate-400">
            Editing a field updates checks immediately
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Vendor Name */}
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700">
                Vendor / Supplier Name
              </label>
              <ConfidenceBadge level={invoice.fieldConfidence.vendorName} />
            </div>
            <input
              type="text"
              value={invoice.vendorName ?? ""}
              placeholder="Missing supplier name"
              onChange={(e) =>
                updateField("vendorName", e.target.value || null, "vendorName")
              }
              className={`w-full rounded-lg border px-3 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 ${
                fieldHasIssue("vendorName")
                  ? "border-rose-400 bg-rose-50/40"
                  : "border-slate-300"
              }`}
            />
          </div>

          {/* Invoice Number */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700">
                Invoice Number
              </label>
              <ConfidenceBadge level={invoice.fieldConfidence.invoiceNumber} />
            </div>
            <input
              type="text"
              value={invoice.invoiceNumber ?? ""}
              placeholder="Missing invoice #"
              onChange={(e) =>
                updateField(
                  "invoiceNumber",
                  e.target.value || null,
                  "invoiceNumber"
                )
              }
              className={`w-full rounded-lg border px-3 py-1.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 ${
                fieldHasIssue("invoiceNumber")
                  ? "border-rose-400 bg-rose-50/40"
                  : "border-slate-300"
              }`}
            />
          </div>

          {/* PO Number */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700">
                Purchase Order (PO) #
              </label>
              <ConfidenceBadge level={invoice.fieldConfidence.poNumber} />
            </div>
            <input
              type="text"
              value={invoice.poNumber ?? ""}
              placeholder="None detected"
              onChange={(e) =>
                updateField("poNumber", e.target.value || null, "poNumber")
              }
              className={`w-full rounded-lg border px-3 py-1.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 ${
                fieldHasIssue("poNumber")
                  ? "border-amber-400 bg-amber-50/40"
                  : "border-slate-300"
              }`}
            />
          </div>

          {/* Invoice Date */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700">
                Invoice Date (YYYY-MM-DD)
                {invoice.rawInvoiceDate && (
                  <span className="ml-1 text-[11px] text-slate-400 font-normal">
                    raw: {invoice.rawInvoiceDate}
                  </span>
                )}
              </label>
              <ConfidenceBadge level={invoice.fieldConfidence.invoiceDate} />
            </div>
            <input
              type="text"
              value={invoice.invoiceDate ?? ""}
              placeholder="YYYY-MM-DD"
              onChange={(e) =>
                onChangeInvoice({
                  ...invoice,
                  invoiceDate: e.target.value || null,
                  rawInvoiceDate: null,
                  fieldConfidence: {
                    ...invoice.fieldConfidence,
                    invoiceDate: "high",
                  },
                })
              }
              className={`w-full rounded-lg border px-3 py-1.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 ${
                fieldHasIssue("invoiceDate")
                  ? "border-amber-400 bg-amber-50/40"
                  : "border-slate-300"
              }`}
            />
          </div>

          {/* Due Date */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700">
                Due Date (YYYY-MM-DD)
              </label>
              <ConfidenceBadge level={invoice.fieldConfidence.dueDate} />
            </div>
            <input
              type="text"
              value={invoice.dueDate ?? ""}
              placeholder="YYYY-MM-DD"
              onChange={(e) =>
                updateField("dueDate", e.target.value || null, "dueDate")
              }
              className={`w-full rounded-lg border px-3 py-1.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 ${
                fieldHasIssue("dueDate")
                  ? "border-rose-400 bg-rose-50/40"
                  : "border-slate-300"
              }`}
            />
          </div>
        </div>

        {/* Line Items Table */}
        <div className="pt-2">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Line Items ({invoice.lineItems.length})
              </span>
              <ConfidenceBadge level={invoice.fieldConfidence.lineItems} />
            </div>
            <button
              type="button"
              onClick={addLineItem}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-950 px-2 py-1 rounded border border-slate-200 hover:bg-slate-50"
            >
              <Plus className="w-3.5 h-3.5" /> Add Row
            </button>
          </div>

          {invoice.lineItems.length === 0 ? (
            <p className="text-xs text-slate-500 italic py-3 px-3 rounded-lg bg-slate-50 border border-slate-200">
              No structured line items extracted (common on noisy scans). Add rows manually if needed.
            </p>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left font-semibold px-2.5 py-2">
                      Description
                    </th>
                    <th className="text-right font-semibold px-2 py-2 w-16">
                      Qty
                    </th>
                    <th className="text-right font-semibold px-2 py-2 w-24">
                      Unit ({sym.trim()})
                    </th>
                    <th className="text-right font-semibold px-2 py-2 w-24">
                      Total ({sym.trim()})
                    </th>
                    <th className="text-center font-semibold px-2 py-2 w-14">
                      Math
                    </th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoice.lineItems.map((item, idx) => {
                    const hasRowNumbers =
                      item.quantity !== null &&
                      item.unitPrice !== null &&
                      item.lineTotal !== null;
                    const expected = hasRowNumbers
                      ? roundMoney(item.quantity! * item.unitPrice!)
                      : null;
                    const mathOk =
                      expected === null ||
                      Math.abs(item.lineTotal! - expected) <= 0.02;

                    return (
                      <tr key={item.id} className={!mathOk ? "bg-rose-50/50" : ""}>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) =>
                              updateLineItem(idx, { description: e.target.value })
                            }
                            className="w-full bg-transparent border border-transparent focus:border-slate-300 rounded px-1.5 py-0.5 text-slate-900 focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <input
                            type="number"
                            step="any"
                            value={item.quantity ?? ""}
                            onChange={(e) =>
                              updateLineItem(idx, {
                                quantity:
                                  e.target.value === ""
                                    ? null
                                    : Number(e.target.value),
                              })
                            }
                            className="w-full text-right font-mono bg-transparent border border-transparent focus:border-slate-300 rounded px-1 py-0.5 text-slate-900 focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <input
                            type="number"
                            step="0.01"
                            value={item.unitPrice ?? ""}
                            onChange={(e) =>
                              updateLineItem(idx, {
                                unitPrice:
                                  e.target.value === ""
                                    ? null
                                    : Number(e.target.value),
                              })
                            }
                            className="w-full text-right font-mono bg-transparent border border-transparent focus:border-slate-300 rounded px-1 py-0.5 text-slate-900 focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <input
                            type="number"
                            step="0.01"
                            value={item.lineTotal ?? ""}
                            onChange={(e) =>
                              updateLineItem(idx, {
                                lineTotal:
                                  e.target.value === ""
                                    ? null
                                    : Number(e.target.value),
                              })
                            }
                            className="w-full text-right font-mono bg-transparent border border-transparent focus:border-slate-300 rounded px-1 py-0.5 text-slate-900 focus:outline-none"
                          />
                        </td>
                        <td
                          className="px-2 py-1.5 text-center"
                          title={
                            mathOk
                              ? "Line math verified"
                              : `Expected ${sym}${expected?.toFixed(2)}`
                          }
                        >
                          {hasRowNumbers ? (
                            mathOk ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 inline" />
                            ) : (
                              <XCircle className="w-4 h-4 text-rose-600 inline" />
                            )
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="px-1 py-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => removeLineItem(idx)}
                            className="text-slate-400 hover:text-rose-600 p-0.5"
                            title="Remove row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Totals Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="text-[11px] font-medium text-slate-600 block mb-1">
              Currency
            </label>
            <select
              value={invoice.currency}
              onChange={(e) =>
                updateField("currency", e.target.value, "currency")
              }
              className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm font-mono text-slate-900 bg-white"
            >
              <option value="GBP">GBP (£)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-slate-600">
                Subtotal
              </label>
              <ConfidenceBadge level={invoice.fieldConfidence.subtotal} />
            </div>
            <input
              type="number"
              step="0.01"
              value={invoice.subtotal ?? ""}
              onChange={(e) =>
                updateNumberField("subtotal", e.target.value, "subtotal")
              }
              className={`w-full rounded-lg border px-2.5 py-1.5 text-sm font-mono text-slate-900 ${
                fieldHasIssue("subtotal")
                  ? "border-rose-400 bg-rose-50/40"
                  : "border-slate-300"
              }`}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-slate-600">
                Tax / VAT
              </label>
              <ConfidenceBadge level={invoice.fieldConfidence.taxAmount} />
            </div>
            <input
              type="number"
              step="0.01"
              value={invoice.taxAmount ?? ""}
              onChange={(e) =>
                updateNumberField("taxAmount", e.target.value, "taxAmount")
              }
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono text-slate-900"
            />
          </div>

          <div>
            <label className="text-[11px] font-medium text-slate-600 block mb-1">
              Discount
            </label>
            <input
              type="number"
              step="0.01"
              value={invoice.discountAmount ?? ""}
              placeholder="0.00"
              onChange={(e) =>
                updateNumberField("discountAmount", e.target.value)
              }
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono text-slate-900"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-semibold text-slate-900">
                Invoice Total
              </label>
              <ConfidenceBadge level={invoice.fieldConfidence.total} />
            </div>
            <input
              type="number"
              step="0.01"
              value={invoice.total ?? ""}
              onChange={(e) =>
                updateNumberField("total", e.target.value, "total")
              }
              className={`w-full rounded-lg border px-2.5 py-1.5 text-sm font-mono font-bold text-slate-900 ${
                fieldHasIssue("total")
                  ? "border-rose-400 bg-rose-50/40"
                  : "border-slate-300"
              }`}
            />
          </div>
        </div>
      </div>

      {/* 5. Clerk Decision & Payment Export Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Clerk Decision & Audit Action
          </h3>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-950 px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" /> Export Payment JSON
          </button>
        </div>

        <input
          type="text"
          value={clerkNote}
          onChange={(e) => setClerkNote(e.target.value)}
          placeholder="Optional clerk note for audit trail (e.g., 'Confirmed PO with Highways team')"
          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
        />

        {verification.verdict === "HOLD_DO_NOT_PAY" && (
          <label className="flex items-center gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={overrideChecked}
              onChange={(e) => setOverrideChecked(e.target.checked)}
              className="rounded border-rose-400"
            />
            <span>
              Supervisor override: I have manually verified all critical blockers above and accept responsibility to approve.
            </span>
          </label>
        )}

        {decisionBanner && (
          <div className="rounded-lg bg-slate-900 text-white text-xs px-3 py-2 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{decisionBanner}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={approveBlocked}
            onClick={() => {
              onRecordDecision("APPROVED", clerkNote);
              setDecisionBanner(
                `Recorded ${invoice.invoiceNumber || "invoice"} as APPROVED in the Council Payment Ledger.`
              );
              setClerkNote("");
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" /> Approve for Payment
          </button>

          <button
            type="button"
            onClick={() => {
              onRecordDecision("PENDING_REVIEW", clerkNote);
              setDecisionBanner(
                `Flagged ${invoice.invoiceNumber || "invoice"} as PENDING_REVIEW in the ledger.`
              );
              setClerkNote("");
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-white hover:bg-amber-600 transition-colors"
          >
            <AlertTriangle className="w-4 h-4" /> Escalate for Review
          </button>

          <button
            type="button"
            onClick={() => {
              onRecordDecision("HELD", clerkNote);
              setDecisionBanner(
                `Placed ${invoice.invoiceNumber || "invoice"} on HOLD in the ledger.`
              );
              setClerkNote("");
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 transition-colors"
          >
            <XCircle className="w-4 h-4" /> Hold / Reject Invoice
          </button>
        </div>
      </div>
    </div>
  );
}
