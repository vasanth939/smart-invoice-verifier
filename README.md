# The Invoice That Almost Got Paid: <Your Name>

> **CivicPay Invoice Verifier** — An AI-assisted invoice extraction and deterministic verification workbench for city council accounts payable clerks.

---

## The problem, in my words

A city council accounts team processes hundreds of supplier invoices every week across clean PDFs and messy paper scans. Manual retyping into the payment system is slow and error-prone — typos in invoice numbers or totals slip through, and last month the council accidentally paid the same invoice twice.

Simply dumping raw AI/OCR text onto a screen doesn't solve trust: AI can misread a smudged digit, silently "fix" a supplier's arithmetic mistake, or miss that an invoice was already paid under a slightly different vendor name (`Ltd` vs `Limited`). Clerks need a side-by-side tool that extracts structured fields **and** runs transparent, deterministic checks so they know immediately whether an invoice is **Safe to Approve**, **Needs Human Review**, or must be placed on **Hold — Do Not Pay**.

---

## Questions I asked (and the answers), and questions I'd still ask

No council stakeholder answers were supplied with the brief, so I documented the full set of discovery questions and assumptions in [docs/QUESTIONS_AND_ASSUMPTIONS.md](docs/QUESTIONS_AND_ASSUMPTIONS.md). Key questions I'd still ask before a production rollout:

1. **Duplicate root cause & ERP source of truth:** Did last month's double payment happen because the exact same PDF was emailed twice, or because an invoice number was formatted differently across two departments? Which payment system (Unit4/Agresso, Civica, SAP) holds the authoritative paid ledger, and how should we integrate with it?
2. **Data residency & PII constraints:** Supplier and sole-trader invoices can include home addresses and bank details. Does the council allow processing via a Zero-Data-Retention cloud API (Anthropic Claude), or must inference stay inside UK/on-premise infrastructure?
3. **PO & approval policy thresholds:** What exact monetary thresholds require a Purchase Order (PO) or supervisor co-approval, and which categories (e.g., utilities, emergency repairs) are exempt?
4. **Multi-invoice PDF bundles & credit notes:** Do suppliers bundle multiple invoices into a single scanned PDF, and how should negative credit notes be routed?

---

## Assumptions I made

- **Locale & Currency:** UK council defaults (`GBP £`, `DMY` `DD/MM/YYYY` date ordering, configurable to `MDY` in Settings). Ambiguous slash dates where both numbers are `≤ 12` (e.g., `04/05/2026`) are flagged for human confirmation.
- **Policy Thresholds:** Purchase Order required for invoices `≥ £500`; supervisor co-approval warning for invoices `≥ £5,000`; stale-invoice warning after `90 days`; arithmetic rounding tolerance of `£0.02`. All thresholds are editable in the UI Settings modal.
- **Ledger Persistence (Free Hosting Trade-off):** To deploy cleanly on free serverless hosting without provisioning an external database, the payment ledger is pre-seeded with 5 realistic historical council records (`lib/ledger.ts`, including paid invoice `INV-2026-0891`) and persists new clerk decisions in browser `localStorage`.
- **Dual Extraction Mode:** Uses **Anthropic Claude Vision** (`claude-sonnet-4-6` with structured tool output) when `ANTHROPIC_API_KEY` is configured on the server or entered in Settings (session-only). When no API key is present, it falls back cleanly to **Local PDF Layout Text Extraction** (`unpdf`) + **Browser OCR** (`tesseract.js`) and clearly labels the extraction source so nothing is faked.

---

## What I built and how to run it

### Architecture & Design Choices

1. **AI for Reading, Deterministic Code for Trust:**
   - Claude (`lib/claude-extractor.ts`) is explicitly instructed **never to silently fix supplier math** and to return `null` + `low` confidence if text is illegible.
   - `lib/verifier.ts` runs deterministic TypeScript checks on every invoice (and re-runs **live on every clerk edit**):
     - **Duplicate & Near-Duplicate Detection:** Normalizes vendor names (stripping `Ltd`, `Limited`, `Co`, punctuation) and invoice numbers (`INV-2026-0891` vs `Invoice # INV 2026/0891`) to block exact duplicates, and flags same-vendor + identical-amount invoices within 14 days.
     - **Arithmetic Verification:** Checks `qty × unitPrice ≈ lineTotal` per row, `sum(lineItems) ≈ subtotal`, and `subtotal + tax - discount ≈ total`.
     - **Date & Policy Checks:** Blocks missing required fields and `dueDate < invoiceDate`; warns on ambiguous dates, stale invoices, missing POs, and high-value totals.
2. **Side-by-Side Clerk Workbench:**
   - Left pane: Drag-and-drop upload (PDF, PNG, JPG, WEBP), 1-click loader for all **6 built-in test invoices**, and an interactive previewer (with zoom & 90° rotate for crooked scans).
   - Right pane: Traffic-light Trust Verdict banner, Council Ledger duplicate alert, audit breakdown, editable fields with per-field confidence badges, line-item math table, supervisor override guard for `HOLD` invoices, and JSON export.

### Local Setup

```bash
# 1. Install dependencies
npm install

# 2. Optional: configure Anthropic API key for Claude Vision extraction
cp .env.example .env.local
# Edit .env.local and add ANTHROPIC_API_KEY=sk-ant-...

# 3. Run the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You can test immediately with or without an API key (click **Settings** in the header to inspect mode, enter a session-only API key, or adjust council policy thresholds).

### Deploy on Vercel (Free Hosting)

1. Push this repository to GitHub.
2. Import the repo in [Vercel](https://vercel.com) (Next.js auto-detected).
3. Optionally add `ANTHROPIC_API_KEY` under Project → Settings → Environment Variables (or leave unset to run Local Fallback + browser BYOK mode).
4. Deploy.

---

## How I checked it works

Full details and exact observed outputs across all **6 test invoices** (`public/samples/`) are in [docs/VERIFICATION_LOG.md](docs/VERIFICATION_LOG.md):

- **Automated tests (`npm test`):** 15/15 Vitest unit and integration tests passing (`tests/verifier.test.ts` and `tests/samples.integration.test.ts`).
- **Real messy-scan verification:** Ran `tesseract.js` against our generated skewed/blurred PNG scans (`04-messy-scan-landscaping.png` and `05-messy-emergency-plumbing.png`). On the blurry plumbing scan, Tesseract misread `Subtotal: £5375.00` as `£6375.00` — and the deterministic math verifier caught the £1,000 discrepancy immediately and blocked approval.
- **Typecheck, Lint, Build & Live HTTP Smoke Test:**
  - `npx tsc --noEmit` → 0 errors
  - `npm run lint` → 0 errors
  - `npm run build` → production build succeeded cleanly
  - Probed live `next start` `/api/health` and `POST /api/extract` with `01-clean-office-supplies.pdf`.

### Known Limits

- **Image-only scanned PDFs in Local Fallback mode:** Without `ANTHROPIC_API_KEY`, `unpdf` cannot extract text from PDFs that contain no embedded text layer (it warns the clerk to switch to Claude Vision).
- **Multi-line table descriptions in Local Fallback mode:** Regex line parsing expects single-line items; complex wrapped tables require Claude Vision mode.
- **Demo Ledger Storage:** Uses `localStorage` instead of a multi-user database so the prototype runs with zero external infrastructure.

---

## How I used AI tools

- **Coding agent (Antigravity / Gemini):** Used to scaffold the Next.js 16 TypeScript app, design the verification rules, write the test invoice generator (`pdf-lib` + `sharp`), and draft documentation.
- **How I verified AI-generated code:**
  - Reviewed every file and caught/fixed real issues revealed by tests and builds:
    1. `unpdf@3.0.0` crashed on Node 20 (`Iterator is not defined`) and flattened PDF text onto a single line — downgraded to `unpdf@0.12.1` and wrote `extractPdfTextWithLayout()` using Y-coordinate bucketing.
    2. Regex `extractPoNumber` initially matched `"Number"` on `"PO Number: N/A"` — fixed and locked with a unit test.
    3. `next/font/google` failed offline builds — replaced with system font stacks.
    4. React 19 ESLint flagged synchronous `setState` inside `useEffect` — refactored to async microtask initialization.
- **Runtime AI (Anthropic Claude Vision):** Used strictly for structured document extraction (`record_extracted_invoice` tool call), while all payment safety decisions remain deterministic in TypeScript.

---

## What I'd do next with more time

1. **Real ERP / Postgres Ledger Backend:** Replace `localStorage` with PostgreSQL + audit-log table (`invoices`, `ledger_records`, `clerk_actions`) and CSV/API sync with the council's finance system.
2. **Multi-Page & Multi-Invoice PDF Splitting:** Render PDF pages to images or detect invoice-number boundaries so bundled supplier PDFs split automatically.
3. **PDF Region Highlighting:** Show bounding-box highlights on the left-pane document when the clerk hovers over an extracted field on the right.
4. **Role-Based Dual Approval & Auth:** Separate AP Clerk and AP Supervisor roles so invoices `≥ £5,000` or blocked overrides require a second authenticated sign-off.
5. **Live Claude Evaluation Harness:** Run the 6+ test invoices + real anonymized council invoices through `claude-sonnet-4-6` and track field-level F1 accuracy over time.

---

## Demo: <Add your 3–5 minute video link here>
