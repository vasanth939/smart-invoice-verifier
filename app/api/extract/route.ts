import { NextRequest, NextResponse } from "next/server";
import { extractWithClaude } from "@/lib/claude-extractor";
import { parseInvoiceText } from "@/lib/local-parser";
import { extractPdfTextWithLayout } from "@/lib/pdf-text";

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const SUPPORTED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

function inferMimeType(file: File): string {
  if (file.type && SUPPORTED_MIME_TYPES.has(file.type)) {
    return file.type;
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  return file.type || "application/octet-stream";
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "No invoice file was uploaded." },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: "Uploaded file is empty." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "File exceeds 10 MB limit." },
        { status: 400 }
      );
    }

    const mimeType = inferMimeType(file);
    if (!SUPPORTED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        {
          error: `Unsupported file type (${mimeType}). Please upload a PDF, PNG, JPG, or WEBP invoice.`,
        },
        { status: 400 }
      );
    }

    const mode = (formData.get("mode")?.toString() || "auto") as
      | "auto"
      | "claude"
      | "local";
    const locale =
      formData.get("dateLocaleAssumption")?.toString() === "MDY"
        ? "MDY"
        : "DMY";
    const clientOcrText = formData.get("ocrText")?.toString() || "";

    const headerKey = request.headers.get("x-anthropic-key")?.trim() || "";
    const serverKey = process.env.ANTHROPIC_API_KEY?.trim() || "";
    const apiKey = headerKey || serverKey;

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (mode === "claude" && !apiKey) {
      return NextResponse.json(
        {
          error:
            "Claude mode selected, but no ANTHROPIC_API_KEY is configured on the server or provided in Settings.",
        },
        { status: 400 }
      );
    }

    if (apiKey && mode !== "local") {
      try {
        const extracted = await extractWithClaude({
          buffer,
          mimeType,
          apiKey,
          dateLocaleAssumption: locale,
        });
        return NextResponse.json({
          extracted,
          fileName: file.name,
          mimeType,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Claude extraction failed";
        if (mode === "claude") {
          return NextResponse.json(
            { error: `Claude extraction failed: ${message}` },
            { status: 502 }
          );
        }
        // In auto mode, fall back to local extraction and record why
        const fallback = await runLocalFallback({
          buffer,
          mimeType,
          clientOcrText,
          locale,
        });
        fallback.extractionNotes.unshift(
          `Claude API call failed (${message}); fell back to local extraction.`
        );
        return NextResponse.json({
          extracted: fallback,
          fileName: file.name,
          mimeType,
        });
      }
    }

    const extracted = await runLocalFallback({
      buffer,
      mimeType,
      clientOcrText,
      locale,
    });
    return NextResponse.json({
      extracted,
      fileName: file.name,
      mimeType,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unexpected server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function runLocalFallback(params: {
  buffer: Buffer;
  mimeType: string;
  clientOcrText: string;
  locale: "DMY" | "MDY";
}) {
  if (params.mimeType === "application/pdf") {
    const combinedText = await extractPdfTextWithLayout(
      new Uint8Array(params.buffer)
    );
    return parseInvoiceText(combinedText, "local-pdf-text", params.locale);
  }

  // For image scans without Claude key, use client-side Tesseract OCR text (sent from browser)
  return parseInvoiceText(params.clientOcrText, "local-ocr", params.locale);
}
