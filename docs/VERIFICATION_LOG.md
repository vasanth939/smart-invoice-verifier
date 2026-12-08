# Verification Log — Test Invoices & Observed Behavior

This log records end-to-end testing of **CivicPay Invoice Verifier** across **6 synthetic council invoices** (4 PDFs + 2 degraded scanned PNGs), including real extraction errors observed during testing and how the deterministic verification layer caught them.

All tests below were run on **2026-12-08** against `INITIAL_LEDGER_RECORDS` (`lib/ledger.ts`) with `DEFAULT_POLICY` (`poRequiredThreshold: £500`, `supervisorApprovalThreshold: £5,000`, `dateLocaleAssumption: DMY`, `mathTolerance: £0.02`).

---

## Summary Table

| # | Test Invoice | Condition / Messiness | Expected Verdict | Observed Verdict | Extraction Errors / Quirks Found |
|---|---|---|---|---|---|
| 1 | `01-clean-office-supplies.pdf` | Clean digital PDF, valid PO, exact math | `SAFE_TO_APPROVE` | `SAFE_TO_APPROVE` | Initial `unpdf` `extractText()` collapsed lines into 1 string; fixed with layout-aware `extractPdfTextWithLayout()`. Also trimmed trailing `INVOICE` header from vendor line. |
| 2 | `02-duplicate-roadworks.pdf` | Exact duplicate of paid ledger record `LED-2026-101` (`INV-2026-0891`, £4,280.00) | `HOLD_DO_NOT_PAY` | `HOLD_DO_NOT_PAY` | Initially classified as `near_duplicate` when `vendorName` failed to parse due to single-line PDF extraction; after fixing `extractPdfTextWithLayout()`, caught as **exact duplicate**. |
| 3 | `03-math-error-it-services.pdf` | Line items + VAT = £2,580.00, printed total = £2,880.00 (+£300 overcharge) | `HOLD_DO_NOT_PAY` | `HOLD_DO_NOT_PAY` | Extracted exact printed numbers (`subtotal: 2150`, `tax: 430`, `total: 2880`); deterministic verifier flagged `grandTotalDiff: +300.00`. |
| 4 | `04-messy-scan-landscaping.png` | Tilted +2.6°, 0.7px blur, coffee-ring smudge, `PO: N/A`, ambiguous `04/05/2026` | `NEEDS_HUMAN_REVIEW` | `NEEDS_HUMAN_REVIEW` | Tesseract OCR misread `&` as `g` (`GreenScape Parks g Grounds`) and `3KL` as `3ki`. Local parser initially matched `"Number"` as PO on `PO Number: N/a`; fixed regex to require `:`/`-` and reject `N/A`. |
| 5 | `05-messy-emergency-plumbing.png` | Tilted -3.2°, 1.4px blur, missing invoice #, `dueDate` before `invoiceDate`, >£5,000 | `HOLD_DO_NOT_PAY` | `HOLD_DO_NOT_PAY` | **Real OCR digit error:** Tesseract misread blurry `Subtotal: £5375.00` as `£6375.00`. Deterministic math check caught the `£1,000` mismatch against the line items (`£4,875 + £500 = £5,375`), alongside missing invoice # and invalid due date. |
| 6 | `06-catering-discount-near-dup.pdf` | New invoice # (`CC-7745`), £100 discount applied, identical £1,140 total to paid `CC-7730` 3 days prior | `NEEDS_HUMAN_REVIEW` | `NEEDS_HUMAN_REVIEW` | Extracted `discountAmount: 100`, verified `1050 - 100 + 190 = 1140` cleanly, and flagged near-duplicate match against `LED-2026-102`. |

---

## Detailed Checks Run

### 1. Automated Unit & Integration Suite (`npm test`)
- Command: `npm test` (`vitest run`)
- Result: **2 test files, 15/15 tests passed**
  - `tests/verifier.test.ts` (9 tests): vendor & invoice-number normalization, ambiguous slash date detection, clean approval, exact duplicate hold, grand total mismatch block, near-duplicate warning, missing invoice # + backwards due date + >£5k policy warning, local text parser.
  - `tests/samples.integration.test.ts` (6 tests): end-to-end extraction + verification for all 4 PDFs (via `extractPdfTextWithLayout`) and the 2 real Tesseract OCR outputs from the messy PNG scans.

### 2. Real OCR Execution on Messy Scans (`tesseract.js`)
Executed `tesseract.js` (`eng`) directly against `public/samples/04-messy-scan-landscaping.png` and `public/samples/05-messy-emergency-plumbing.png`:
- **What the fallback OCR got wrong:**
  - `04-messy-scan-landscaping.png`: `&` read as `g`, `3KL` read as `3ki`, and two-column headers (`Bill To ...` and `Invoice No: GS-4189`) merged onto single lines.
  - `05-messy-emergency-plumbing.png`: `£5375.00` subtotal misread as `£6375.00` under 1.4px Gaussian blur.
- **How the system prevented a bad payment:**
  - Every field extracted via OCR displays confidence pills and editable inputs beside the zoomable/rotatable scan preview.
  - The deterministic verifier compared `sum(lineItems) = £5,375.00` against `subtotal = £6,375.00` and blocked approval (`HOLD — DO NOT PAY`), proving why AI/OCR output must always be cross-checked by deterministic accounting rules.

### 3. TypeScript, Lint, Production Build & Live HTTP Smoke Test
- `npx tsc --noEmit`: **0 errors**
- `npm run lint`: **0 errors**
- `npm run build` (`next build` on Next.js 16.5.1): **Compiled & built cleanly** (`/` static, `/api/extract` and `/api/health` dynamic)
- Live HTTP check against `next start -p 3105`:
  - `GET /api/health` returned `{"ok":true,"hasServerAnthropicKey":false,"model":"claude-sonnet-4-6"}`
  - `POST /api/extract` with `01-clean-office-supplies.pdf` returned structured JSON with `vendorName`, `invoiceNumber: "AOS-10482"`, `poNumber: "PO-2026-4550"`, all 3 line items, `subtotal: 610`, `taxAmount: 122`, `total: 732`.

### 4. Known Limits Observed During Verification
- **Claude Vision live API call:** Not executed in automated CI because no `ANTHROPIC_API_KEY` was provisioned in this environment; verified TypeScript compilation and tool-use schema structure against `@anthropic-ai/sdk` v1.18.0, and provided a BYOK key input in the Settings modal for live testing.
- **Scanned PDFs (image-only PDFs with no text layer):** In Local Fallback mode (no Claude key), `unpdf` returns empty text on image-only PDFs and surfaces an explicit warning telling the clerk to enable Claude Vision mode.
- **Table parsing in Local Fallback mode:** Regex line-item parsing assumes single-line table rows (`description qty unitPrice lineTotal`). Multi-line wrapped descriptions require Claude Vision mode or manual line-item entry.
