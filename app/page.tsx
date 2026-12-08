"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  FileCheck2,
  Landmark,
  Settings,
} from "lucide-react";
import { DocumentPreview } from "@/components/DocumentPreview";
import { VerificationPanel } from "@/components/VerificationPanel";
import { LedgerView } from "@/components/LedgerView";
import { ExtractorMode, SettingsModal } from "@/components/SettingsModal";
import { DEFAULT_POLICY, INITIAL_LEDGER_RECORDS } from "@/lib/ledger";
import { SampleInvoiceMeta } from "@/lib/samples";
import {
  CouncilPolicy,
  ExtractedInvoice,
  LedgerRecord,
  LedgerStatus,
} from "@/lib/types";
import { verifyInvoice } from "@/lib/verifier";

const LEDGER_STORAGE_KEY = "council_ap_ledger_v1";
const API_KEY_SESSION_KEY = "council_ap_anthropic_key";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<"verify" | "ledger">("verify");
  const [ledger, setLedger] = useState<LedgerRecord[]>(INITIAL_LEDGER_RECORDS);
  const [policy, setPolicy] = useState<CouncilPolicy>(DEFAULT_POLICY);

  const [mode, setMode] = useState<ExtractorMode>("auto");
  const [apiKey, setApiKey] = useState<string>("");
  const [hasServerKey, setHasServerKey] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  const [fileName, setFileName] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [ocrProgress, setOcrProgress] = useState<string | null>(null);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<ExtractedInvoice | null>(null);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const savedLedger = localStorage.getItem(LEDGER_STORAGE_KEY);
        if (savedLedger) {
          const parsed = JSON.parse(savedLedger);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setLedger(parsed);
          }
        }
        const savedKey = sessionStorage.getItem(API_KEY_SESSION_KEY);
        if (savedKey) setApiKey(savedKey);
      } catch {
        // Ignore storage restrictions
      }
    });

    fetch("/api/health")
      .then((res) => res.json())
      .then((data) => {
        if (active && typeof data.hasServerAnthropicKey === "boolean") {
          setHasServerKey(data.hasServerAnthropicKey);
        }
      })
      .catch(() => {
        // Ignore health check errors
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const updateLedger = (next: LedgerRecord[]) => {
    setLedger(next);
    try {
      localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const handleChangeApiKey = (val: string) => {
    setApiKey(val);
    try {
      if (val) sessionStorage.setItem(API_KEY_SESSION_KEY, val);
      else sessionStorage.removeItem(API_KEY_SESSION_KEY);
    } catch {
      // Ignore
    }
  };

  const verification = useMemo(() => {
    if (!extracted) return null;
    return verifyInvoice(extracted, ledger, policy);
  }, [extracted, ledger, policy]);

  const processFile = async (file: File, explicitPreviewUrl?: string) => {
    setExtractError(null);
    setExtracted(null);
    setIsExtracting(true);
    setOcrProgress(null);

    const nextUrl = explicitPreviewUrl || URL.createObjectURL(file);
    setPreviewUrl((prev) => {
      if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    setFileName(file.name);
    setMimeType(file.type || (file.name.endsWith(".pdf") ? "application/pdf" : "image/png"));

    try {
      const willUseLocalForImage =
        (file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(file.name)) &&
        (mode === "local" || (!hasServerKey && !apiKey.trim()));

      let ocrText = "";
      if (willUseLocalForImage) {
        setOcrProgress("Running local browser OCR (Tesseract.js)...");
        const { createWorker } = await import("tesseract.js");
        const worker = await createWorker("eng");
        try {
          const ret = await worker.recognize(file);
          ocrText = ret.data.text || "";
        } finally {
          await worker.terminate();
        }
      }

      setOcrProgress(
        mode === "local" || (!hasServerKey && !apiKey.trim())
          ? "Parsing invoice fields & checking ledger..."
          : "Extracting structured fields with Claude Vision..."
      );

      const formData = new FormData();
      formData.append("file", file);
      formData.append("mode", mode);
      formData.append("dateLocaleAssumption", policy.dateLocaleAssumption);
      if (ocrText) {
        formData.append("ocrText", ocrText);
      }

      const headers: Record<string, string> = {};
      if (apiKey.trim()) {
        headers["x-anthropic-key"] = apiKey.trim();
      }

      const res = await fetch("/api/extract", {
        method: "POST",
        headers,
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to extract invoice.");
      }
      setExtracted(data.extracted);
    } catch (err) {
      setExtractError(
        err instanceof Error ? err.message : "Failed to process invoice."
      );
    } finally {
      setIsExtracting(false);
      setOcrProgress(null);
    }
  };

  const handleSampleSelected = async (sample: SampleInvoiceMeta) => {
    try {
      setIsExtracting(true);
      setExtractError(null);
      const res = await fetch(sample.publicPath);
      if (!res.ok) {
        throw new Error(`Could not load sample file ${sample.fileName}`);
      }
      const blob = await res.blob();
      const file = new File([blob], sample.fileName, { type: sample.mimeType });
      await processFile(file, sample.publicPath);
    } catch (err) {
      setIsExtracting(false);
      setExtractError(
        err instanceof Error ? err.message : "Failed to load sample invoice."
      );
    }
  };

  const handleRecordDecision = (status: LedgerStatus, note: string) => {
    if (!extracted) return;
    const newRecord: LedgerRecord = {
      id: `LED-2026-${String(ledger.length + 101)}`,
      vendorName: extracted.vendorName || "Unknown Vendor",
      invoiceNumber: extracted.invoiceNumber || `UNNUMBERED-${Date.now()}`,
      invoiceDate:
        extracted.invoiceDate || new Date().toISOString().slice(0, 10),
      poNumber: extracted.poNumber || null,
      currency: extracted.currency || "GBP",
      total: extracted.total ?? 0,
      status,
      recordedAt: new Date().toISOString(),
      recordedBy: "AP Clerk (Web Tool)",
      notes: note.trim() || `Recorded from ${fileName || "uploaded invoice"}`,
    };
    updateLedger([newRecord, ...ledger]);
  };

  const aiReady = (hasServerKey || Boolean(apiKey.trim())) && mode !== "local";

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900">
      {/* Top Council Header */}
      <header className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-bold tracking-tight">
                CivicPay Invoice Verifier
              </h1>
              <p className="text-[11px] text-slate-300">
                City Council Accounts Payable · AI Extraction + Deterministic Trust Checks
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Tabs */}
            <nav className="flex bg-slate-800 p-0.5 rounded-lg border border-slate-700">
              <button
                type="button"
                onClick={() => setActiveTab("verify")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  activeTab === "verify"
                    ? "bg-white text-slate-900"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <FileCheck2 className="w-3.5 h-3.5" /> Verify Invoice
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("ledger")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  activeTab === "ledger"
                    ? "bg-white text-slate-900"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" /> Payment Ledger ({ledger.length})
              </button>
            </nav>

            {/* Engine status & Settings */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  aiReady ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {aiReady ? "Claude Vision" : "Local Fallback"}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5">
        {activeTab === "verify" ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 lg:sticky lg:top-5">
              <DocumentPreview
                fileName={fileName}
                mimeType={mimeType}
                previewUrl={previewUrl}
                isExtracting={isExtracting}
                ocrProgress={ocrProgress}
                onFileSelected={(f) => processFile(f)}
                onSampleSelected={handleSampleSelected}
              />
            </div>

            <div className="lg:col-span-7">
              <VerificationPanel
                invoice={extracted}
                verification={verification}
                error={extractError}
                onChangeInvoice={setExtracted}
                onRecordDecision={handleRecordDecision}
              />
            </div>
          </div>
        ) : (
          <LedgerView
            records={ledger}
            onResetLedger={() => updateLedger(INITIAL_LEDGER_RECORDS)}
          />
        )}
      </main>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        mode={mode}
        onChangeMode={setMode}
        apiKey={apiKey}
        onChangeApiKey={handleChangeApiKey}
        hasServerKey={hasServerKey}
        policy={policy}
        onChangePolicy={setPolicy}
      />
    </div>
  );
}
