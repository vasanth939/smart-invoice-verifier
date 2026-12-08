import Anthropic from "@anthropic-ai/sdk";
import type {
  ContentBlockParam,
  Tool,
  ToolUseBlock,
} from "@anthropic-ai/sdk/resources/messages/messages";
import { ConfidenceLevel, ExtractedInvoice, LineItem } from "./types";

const EXTRACTION_TOOL: Tool = {
  name: "record_extracted_invoice",
  description:
    "Record all fields extracted from the supplier invoice document, including per-field confidence and honest notes about any smudges, ambiguity, or unreadable text.",
  input_schema: {
    type: "object",
    properties: {
      vendorName: { type: ["string", "null"] },
      vendorAddress: { type: ["string", "null"] },
      vendorTaxId: { type: ["string", "null"] },
      invoiceNumber: { type: ["string", "null"] },
      invoiceDate: {
        type: ["string", "null"],
        description: "Normalized YYYY-MM-DD date, or null if missing/unreadable.",
      },
      rawInvoiceDate: {
        type: ["string", "null"],
        description: "Exact invoice date string printed on the document (e.g. '04/05/2026').",
      },
      dueDate: {
        type: ["string", "null"],
        description: "Normalized YYYY-MM-DD due date, or null if missing/unreadable.",
      },
      rawDueDate: {
        type: ["string", "null"],
        description: "Exact due date string printed on the document.",
      },
      poNumber: { type: ["string", "null"] },
      currency: {
        type: "string",
        description: "3-letter ISO currency code such as GBP, USD, or EUR.",
      },
      subtotal: { type: ["number", "null"] },
      taxAmount: { type: ["number", "null"] },
      taxRatePercent: { type: ["number", "null"] },
      discountAmount: { type: ["number", "null"] },
      total: { type: ["number", "null"] },
      lineItems: {
        type: "array",
        items: {
          type: "object",
          properties: {
            description: { type: "string" },
            quantity: { type: ["number", "null"] },
            unitPrice: { type: ["number", "null"] },
            lineTotal: { type: ["number", "null"] },
            confidence: { type: "string", enum: ["high", "medium", "low"] },
          },
          required: ["description", "quantity", "unitPrice", "lineTotal", "confidence"],
        },
      },
      fieldConfidence: {
        type: "object",
        properties: {
          vendorName: { type: "string", enum: ["high", "medium", "low"] },
          invoiceNumber: { type: "string", enum: ["high", "medium", "low"] },
          invoiceDate: { type: "string", enum: ["high", "medium", "low"] },
          dueDate: { type: "string", enum: ["high", "medium", "low"] },
          poNumber: { type: "string", enum: ["high", "medium", "low"] },
          currency: { type: "string", enum: ["high", "medium", "low"] },
          subtotal: { type: "string", enum: ["high", "medium", "low"] },
          taxAmount: { type: "string", enum: ["high", "medium", "low"] },
          total: { type: "string", enum: ["high", "medium", "low"] },
          lineItems: { type: "string", enum: ["high", "medium", "low"] },
        },
        required: [
          "vendorName",
          "invoiceNumber",
          "invoiceDate",
          "dueDate",
          "poNumber",
          "currency",
          "subtotal",
          "taxAmount",
          "total",
          "lineItems",
        ],
      },
      extractionNotes: {
        type: "array",
        items: { type: "string" },
        description:
          "Short factual observations about scan quality, smudges, handwriting, ambiguous date formats, or missing fields.",
      },
    },
    required: [
      "vendorName",
      "invoiceNumber",
      "invoiceDate",
      "dueDate",
      "poNumber",
      "currency",
      "subtotal",
      "taxAmount",
      "total",
      "lineItems",
      "fieldConfidence",
      "extractionNotes",
    ],
  },
};

type SupportedImageMime =
  | "image/jpeg"
  | "image/png"
  | "image/gif"
  | "image/webp";

function normalizeConfidence(val: unknown): ConfidenceLevel {
  if (val === "high" || val === "medium" || val === "low") return val;
  return "medium";
}

export async function extractWithClaude(params: {
  buffer: Buffer;
  mimeType: string;
  apiKey: string;
  dateLocaleAssumption: "DMY" | "MDY";
}): Promise<ExtractedInvoice> {
  const client = new Anthropic({ apiKey: params.apiKey });
  const base64 = params.buffer.toString("base64");

  const contentBlocks: ContentBlockParam[] = [];
  if (params.mimeType === "application/pdf") {
    contentBlocks.push({
      type: "document",
      source: {
        type: "base64",
        media_type: "application/pdf",
        data: base64,
      },
    });
  } else {
    const mediaType = params.mimeType as SupportedImageMime;
    contentBlocks.push({
      type: "image",
      source: {
        type: "base64",
        media_type: mediaType,
        data: base64,
      },
    });
  }

  contentBlocks.push({
    type: "text",
    text: `You are assisting a city council Accounts Payable clerk. Extract all structured invoice fields from the attached document and call record_extracted_invoice.

CRITICAL RULES FOR TRUST & AUDITABILITY:
1. NEVER silently fix arithmetic errors! Extract the exact numbers printed on the invoice even if quantity * unitPrice != lineTotal or subtotal + tax != total. Our deterministic verifier will catch math errors.
2. NEVER guess unreadable, smudged, or missing fields. If a field is missing or illegible, return null and set its confidence to "low", explaining why in extractionNotes.
3. Preserve rawInvoiceDate and rawDueDate verbatim as printed (e.g., "04/05/2026"). For normalized invoiceDate / dueDate (YYYY-MM-DD), assume ${params.dateLocaleAssumption} when slash dates are ambiguous, and add an extractionNote if both day and month are <= 12.
4. Default currency to "GBP" only if clearly £/GBP, otherwise use the printed currency symbol/code.`,
  });

  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6";
  const response = await client.messages.create({
    model,
    max_tokens: 2048,
    tools: [EXTRACTION_TOOL],
    tool_choice: { type: "tool", name: "record_extracted_invoice" },
    messages: [{ role: "user", content: contentBlocks }],
  });

  const toolBlock = response.content.find(
    (b): b is ToolUseBlock => b.type === "tool_use" && b.name === "record_extracted_invoice"
  );

  if (!toolBlock || typeof toolBlock.input !== "object" || toolBlock.input === null) {
    throw new Error("Claude did not return structured invoice extraction output.");
  }

  const raw = toolBlock.input as Record<string, unknown>;
  const rawItems = Array.isArray(raw.lineItems) ? raw.lineItems : [];
  const lineItems: LineItem[] = rawItems.map((item, idx) => {
    const obj = (item ?? {}) as Record<string, unknown>;
    return {
      id: `li-${idx + 1}`,
      description: typeof obj.description === "string" ? obj.description : `Item ${idx + 1}`,
      quantity: typeof obj.quantity === "number" ? obj.quantity : null,
      unitPrice: typeof obj.unitPrice === "number" ? obj.unitPrice : null,
      lineTotal: typeof obj.lineTotal === "number" ? obj.lineTotal : null,
      confidence: normalizeConfidence(obj.confidence),
    };
  });

  const fc = (raw.fieldConfidence ?? {}) as Record<string, unknown>;

  return {
    vendorName: typeof raw.vendorName === "string" ? raw.vendorName : null,
    vendorAddress: typeof raw.vendorAddress === "string" ? raw.vendorAddress : null,
    vendorTaxId: typeof raw.vendorTaxId === "string" ? raw.vendorTaxId : null,
    invoiceNumber: typeof raw.invoiceNumber === "string" ? raw.invoiceNumber : null,
    invoiceDate: typeof raw.invoiceDate === "string" ? raw.invoiceDate : null,
    rawInvoiceDate: typeof raw.rawInvoiceDate === "string" ? raw.rawInvoiceDate : null,
    dueDate: typeof raw.dueDate === "string" ? raw.dueDate : null,
    rawDueDate: typeof raw.rawDueDate === "string" ? raw.rawDueDate : null,
    poNumber: typeof raw.poNumber === "string" ? raw.poNumber : null,
    currency: typeof raw.currency === "string" ? raw.currency : "GBP",
    subtotal: typeof raw.subtotal === "number" ? raw.subtotal : null,
    taxAmount: typeof raw.taxAmount === "number" ? raw.taxAmount : null,
    taxRatePercent: typeof raw.taxRatePercent === "number" ? raw.taxRatePercent : null,
    discountAmount: typeof raw.discountAmount === "number" ? raw.discountAmount : null,
    total: typeof raw.total === "number" ? raw.total : null,
    lineItems,
    fieldConfidence: {
      vendorName: normalizeConfidence(fc.vendorName),
      invoiceNumber: normalizeConfidence(fc.invoiceNumber),
      invoiceDate: normalizeConfidence(fc.invoiceDate),
      dueDate: normalizeConfidence(fc.dueDate),
      poNumber: normalizeConfidence(fc.poNumber),
      currency: normalizeConfidence(fc.currency),
      subtotal: normalizeConfidence(fc.subtotal),
      taxAmount: normalizeConfidence(fc.taxAmount),
      total: normalizeConfidence(fc.total),
      lineItems: normalizeConfidence(fc.lineItems),
    },
    extractionSource: "claude-vision",
    extractionNotes: Array.isArray(raw.extractionNotes)
      ? raw.extractionNotes.filter((n): n is string => typeof n === "string")
      : [],
  };
}
