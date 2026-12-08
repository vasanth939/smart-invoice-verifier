"use client";

import React from "react";
import { KeyRound, Sliders, X } from "lucide-react";
import { CouncilPolicy } from "@/lib/types";

export type ExtractorMode = "auto" | "claude" | "local";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  mode: ExtractorMode;
  onChangeMode: (m: ExtractorMode) => void;
  apiKey: string;
  onChangeApiKey: (k: string) => void;
  hasServerKey: boolean;
  policy: CouncilPolicy;
  onChangePolicy: (p: CouncilPolicy) => void;
}

export function SettingsModal({
  open,
  onClose,
  mode,
  onChangeMode,
  apiKey,
  onChangeApiKey,
  hasServerKey,
  policy,
  onChangePolicy,
}: SettingsModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-slate-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Extractor & Council Policy Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto text-xs">
          {/* AI Extraction Mode */}
          <div className="space-y-2">
            <label className="font-semibold text-slate-900 block">
              Extraction Engine
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "auto", label: "Auto (Recommended)" },
                  { id: "claude", label: "Claude Vision Only" },
                  { id: "local", label: "Local Fallback Only" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeMode(opt.id)}
                  className={`px-2.5 py-2 rounded-lg border font-medium text-center transition-colors ${
                    mode === opt.id
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-slate-500">
              Server environment key status:{" "}
              <strong className={hasServerKey ? "text-emerald-700" : "text-amber-700"}>
                {hasServerKey
                  ? "Configured (ANTHROPIC_API_KEY active)"
                  : "Not set on server (using Local Fallback unless you enter a key below)"}
              </strong>
            </p>
          </div>

          {/* BYOK Anthropic Key */}
          <div className="space-y-1.5">
            <label className="font-semibold text-slate-900 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-slate-600" />
              Optional Anthropic API Key (Session Only)
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => onChangeApiKey(e.target.value)}
              placeholder="sk-ant-... (optional if server env key is set)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
            <p className="text-[11px] text-slate-500">
              Stored only in your browser tab&apos;s sessionStorage and forwarded over HTTPS to `/api/extract` for Claude Vision extraction.
            </p>
          </div>

          {/* Council Policy Controls */}
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <h3 className="font-semibold text-slate-900">
              Council Accounts Payable Policy Rules
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-slate-700 font-medium block mb-1">
                  PO Required Threshold (£)
                </label>
                <input
                  type="number"
                  value={policy.poRequiredThreshold}
                  onChange={(e) =>
                    onChangePolicy({
                      ...policy,
                      poRequiredThreshold: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="text-slate-700 font-medium block mb-1">
                  Supervisor Sign-Off Threshold (£)
                </label>
                <input
                  type="number"
                  value={policy.supervisorApprovalThreshold}
                  onChange={(e) =>
                    onChangePolicy({
                      ...policy,
                      supervisorApprovalThreshold: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="text-slate-700 font-medium block mb-1">
                  Stale Invoice Warning (Days)
                </label>
                <input
                  type="number"
                  value={policy.staleInvoiceDays}
                  onChange={(e) =>
                    onChangePolicy({
                      ...policy,
                      staleInvoiceDays: Number(e.target.value) || 90,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="text-slate-700 font-medium block mb-1">
                  Slash Date Format Assumption
                </label>
                <select
                  value={policy.dateLocaleAssumption}
                  onChange={(e) =>
                    onChangePolicy({
                      ...policy,
                      dateLocaleAssumption:
                        e.target.value === "MDY" ? "MDY" : "DMY",
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white text-slate-900"
                >
                  <option value="DMY">DMY (UK / Council: DD/MM/YYYY)</option>
                  <option value="MDY">MDY (US: MM/DD/YYYY)</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
