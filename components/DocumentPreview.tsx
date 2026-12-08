"use client";

import React, { useRef, useState } from "react";
import {
  FileText,
  Upload,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Sparkles,
  Image as ImageIcon,
} from "lucide-react";
import { SAMPLE_INVOICES, SampleInvoiceMeta } from "@/lib/samples";

interface DocumentPreviewProps {
  fileName: string | null;
  mimeType: string | null;
  previewUrl: string | null;
  isExtracting: boolean;
  ocrProgress: string | null;
  onFileSelected: (file: File) => void;
  onSampleSelected: (sample: SampleInvoiceMeta) => void;
}

export function DocumentPreview({
  fileName,
  mimeType,
  previewUrl,
  isExtracting,
  ocrProgress,
  onFileSelected,
  onSampleSelected,
}: DocumentPreviewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setZoom(1);
    setRotation(0);
    onFileSelected(files[0]);
  };

  const isPdf = mimeType === "application/pdf";

  return (
    <div className="flex flex-col h-full bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      {/* Top Upload & Sample Bar */}
      <div className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
          }}
          className={`cursor-pointer rounded-lg border-2 border-dashed px-4 py-3.5 transition-colors flex items-center justify-between gap-3 ${
            isDragging
              ? "border-blue-500 bg-blue-50"
              : "border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Upload className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 truncate">
                {fileName ? `Loaded: ${fileName}` : "Drop an invoice PDF or scan here, or click to browse"}
              </p>
              <p className="text-xs text-slate-500">
                Supports PDF, PNG, JPG, WEBP up to 10 MB
              </p>
            </div>
          </div>
          <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 shrink-0">
            Choose File
          </span>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </div>

        {/* Sample Test Invoices Strip */}
        <div>
          <div className="flex items-center gap-1.5 mb-1.5">
            <Sparkles className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Test Suite Invoices (1-Click Load)
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {SAMPLE_INVOICES.map((sample) => {
              const active = fileName === sample.fileName;
              const badgeColor =
                sample.expectedOutcome === "SAFE_TO_APPROVE"
                  ? "bg-emerald-100 text-emerald-800"
                  : sample.expectedOutcome === "HOLD_DO_NOT_PAY"
                    ? "bg-rose-100 text-rose-800"
                    : "bg-amber-100 text-amber-800";

              return (
                <button
                  key={sample.id}
                  type="button"
                  disabled={isExtracting}
                  onClick={() => {
                    setZoom(1);
                    setRotation(0);
                    onSampleSelected(sample);
                  }}
                  title={sample.description}
                  className={`text-left px-2.5 py-1.5 rounded-lg border text-xs transition-all disabled:opacity-50 ${
                    active
                      ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-medium truncate">{sample.title}</span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-1">
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.2 rounded ${
                        active ? "bg-white/20 text-white" : badgeColor
                      }`}
                    >
                      {sample.scenarioTag}
                    </span>
                    <span className={`text-[10px] ${active ? "text-slate-300" : "text-slate-400"}`}>
                      {sample.mimeType === "application/pdf" ? "PDF" : "PNG"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Viewer Controls */}
      <div className="px-4 py-2 border-b border-slate-200 bg-white flex items-center justify-between text-xs text-slate-600">
        <div className="flex items-center gap-1.5 font-medium">
          {isPdf ? (
            <FileText className="w-3.5 h-3.5 text-slate-500" />
          ) : (
            <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
          )}
          <span>Original Document Preview</span>
        </div>
        {previewUrl && !isPdf && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
              className="p-1 rounded hover:bg-slate-100"
              title="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="w-11 text-center font-mono">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
              className="p-1 rounded hover:bg-slate-100"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="p-1 rounded hover:bg-slate-100 ml-1"
              title="Rotate 90°"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Document Viewport */}
      <div className="flex-1 min-h-[420px] bg-slate-100 relative overflow-auto flex items-center justify-center p-3">
        {isExtracting && (
          <div className="absolute inset-0 z-10 bg-white/80 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 p-6 text-center">
            <div className="w-8 h-8 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm font-semibold text-slate-900">
              Reading & verifying invoice...
            </p>
            {ocrProgress && (
              <p className="text-xs text-slate-600">{ocrProgress}</p>
            )}
          </div>
        )}

        {!previewUrl ? (
          <div className="text-center max-w-xs space-y-2 py-12">
            <div className="w-12 h-12 rounded-full bg-slate-200/80 text-slate-500 flex items-center justify-center mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            <p className="text-sm font-medium text-slate-700">
              No invoice loaded yet
            </p>
            <p className="text-xs text-slate-500">
              Upload a supplier PDF or scan above, or pick one of the 6 test invoices to inspect how the verifier catches duplicates, math errors, and messy scans.
            </p>
          </div>
        ) : isPdf ? (
          <iframe
            src={previewUrl}
            title={fileName || "Invoice PDF preview"}
            className="w-full h-full min-h-[540px] rounded-lg border border-slate-200 bg-white"
          />
        ) : (
          <div className="overflow-auto w-full h-full flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={fileName || "Scanned invoice preview"}
              style={{
                transform: `scale(${zoom}) rotate(${rotation}deg)`,
                transformOrigin: "center center",
              }}
              className="max-w-full max-h-[620px] object-contain rounded shadow-sm border border-slate-300 bg-white transition-transform duration-150"
            />
          </div>
        )}
      </div>
    </div>
  );
}
