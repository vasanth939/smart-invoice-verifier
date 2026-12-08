"use client";

import React, { useState } from "react";
import { RotateCcw, Search, ShieldCheck } from "lucide-react";
import { LedgerRecord } from "@/lib/types";

interface LedgerViewProps {
  records: LedgerRecord[];
  onResetLedger: () => void;
}

export function LedgerView({ records, onResetLedger }: LedgerViewProps) {
  const [query, setQuery] = useState("");

  const filtered = records.filter((r) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      r.vendorName.toLowerCase().includes(q) ||
      r.invoiceNumber.toLowerCase().includes(q) ||
      (r.poNumber || "").toLowerCase().includes(q) ||
      r.status.toLowerCase().includes(q)
    );
  });

  const statusBadge = (status: LedgerRecord["status"]) => {
    switch (status) {
      case "PAID":
        return "bg-emerald-100 text-emerald-800";
      case "APPROVED":
        return "bg-blue-100 text-blue-800";
      case "PENDING_REVIEW":
        return "bg-amber-100 text-amber-800";
      case "HELD":
        return "bg-rose-100 text-rose-800";
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-slate-700" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Council Payment Ledger ({records.length} records)
            </h2>
            <p className="text-xs text-slate-500">
              Used for real-time duplicate & near-duplicate payment prevention
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search supplier, invoice #, PO..."
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 w-56"
            />
          </div>
          <button
            type="button"
            onClick={onResetLedger}
            className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Demo Data
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
            <tr>
              <th className="text-left font-semibold px-4 py-2.5">Ledger ID</th>
              <th className="text-left font-semibold px-4 py-2.5">Supplier</th>
              <th className="text-left font-semibold px-4 py-2.5">Invoice #</th>
              <th className="text-left font-semibold px-4 py-2.5">PO #</th>
              <th className="text-left font-semibold px-4 py-2.5">Inv Date</th>
              <th className="text-right font-semibold px-4 py-2.5">Total</th>
              <th className="text-left font-semibold px-4 py-2.5">Status</th>
              <th className="text-left font-semibold px-4 py-2.5">Clerk / Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((rec) => {
              const sym =
                rec.currency === "GBP"
                  ? "£"
                  : rec.currency === "USD"
                    ? "$"
                    : rec.currency === "EUR"
                      ? "€"
                      : `${rec.currency} `;
              return (
                <tr key={rec.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-mono text-slate-500">
                    {rec.id}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-slate-900">
                    {rec.vendorName}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-800">
                    {rec.invoiceNumber}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-500">
                    {rec.poNumber || "—"}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">
                    {rec.invoiceDate}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900">
                    {sym}
                    {rec.total.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`inline-block font-semibold px-2 py-0.5 rounded ${statusBadge(
                        rec.status
                      )}`}
                    >
                      {rec.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600 max-w-xs">
                    <div className="font-medium text-slate-700">
                      {rec.recordedBy}
                    </div>
                    {rec.notes && (
                      <div className="text-slate-500 truncate" title={rec.notes}>
                        {rec.notes}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
