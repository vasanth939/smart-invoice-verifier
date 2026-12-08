# Questions & Assumptions — City Council Invoice Verifier

## 1. Questions I Would Ask the City Council Before Production Rollout

### A. Preventing Repeat Double Payments & ERP Integration
1. **How did last month's duplicate payment slip through?** Was the exact same PDF emailed twice (e.g., supplier reminder + original), did a supplier change the invoice number format (`INV-1042` vs `1042`), or was it entered into two different departmental cost centres?
2. **Where does the authoritative payment ledger live?** Which finance system (e.g., Unit4/Agresso, Civica Financials, SAP, Oracle) holds already-paid and in-flight invoices? Can we query it via read-only API / nightly CSV sync so duplicate checks reflect *all* historical payments, not just invoices uploaded to this tool?
3. **What export format does the payment team need?** Do clerks copy fields manually into the finance UI, upload a batch CSV, or need an API webhook?

### B. Council Financial Controls & Policy Rules
4. **What are your Purchase Order (PO) rules?** Above what monetary threshold is a PO mandatory? Are emergency callouts, utilities, or legal disbursements exempt from PO matching?
5. **What are your approval tiers?** Above what amount (e.g. £5,000 or £10,000) does an invoice require supervisor or Head of Service co-approval?
6. **How do you handle credit notes, partial deliveries, and VAT edge cases?** Should negative totals route to a separate credit-note queue? Do you receive Construction Industry Scheme (CIS) reverse-charge VAT invoices where VAT is £0 on the invoice?

### C. Security, Privacy & UK Public-Sector Compliance
7. **Are supplier invoices cleared for external LLM API processing?** Invoices from sole traders or small contractors often contain personal names, home addresses, and bank account details (Sort Code / Account Number). Does the council require a Zero-Data-Retention (ZDR) enterprise agreement, UK/EU data residency, or an on-premise/self-hosted model instead of a cloud API?
8. **What retention and audit trail rules apply?** How long must uploaded PDFs, extracted values, and clerk override decisions be retained for internal/external audit?

### D. Document Formats & Operational Workflow
9. **Do suppliers send multi-invoice PDF bundles?** E.g., one 12-page PDF containing 6 separate invoices scanned back-to-back, which would need page-splitting before verification.
10. **What proportion of invoices are international or handwritten?** E.g., US software vendors using `MM/DD/YYYY` dates alongside UK suppliers using `DD/MM/YYYY`.

---

## 2. Assumptions Made (Where Brief Details Were Missing)

Because this is a prototype built without live access to the council's ERP or staff, I made explicit, documented assumptions and surfaced configurable controls in the UI (`Settings & Policy`):

| Area | Assumption Made | How It Is Reflected in the Tool |
|---|---|---|
| **Currency & Date Locale** | Council operates primarily in **GBP (`£`)** and UK **DMY (`DD/MM/YYYY`)** date format, while receiving occasional USD/EUR invoices. | Defaults to `GBP` and `DMY` (configurable to `MDY`). Any numeric slash date where both numbers are `<= 12` (e.g. `04/05/2026`) triggers an **ambiguous date warning** for human review. |
| **PO & Approval Thresholds** | Invoices `>= £500` require a PO number; invoices `>= £5,000` require supervisor co-approval; invoices `> 90 days` old warrant a staleness check. | Implemented in `DEFAULT_POLICY` (`lib/ledger.ts`) and editable live in the Settings modal. |
| **Arithmetic Tolerance** | Penny-rounding differences up to **£0.02** are acceptable (e.g. `20%` VAT on `.67` amounts); anything larger is a blocker. | `mathTolerance: 0.02` in `lib/verifier.ts` checks every line item (`qty * unitPrice`), `sum(lineItems) == subtotal`, and `subtotal + tax - discount == total`. |
| **Duplicate Matching** | A duplicate can be **exact** (normalized vendor name + normalized invoice #) or a **near-duplicate** (same vendor + identical total within 14 days, or matching invoice # under a different vendor name). | `normalizeVendorName` strips legal suffixes (`Ltd`, `Limited`, `Co`, `Inc`) and punctuation; `normalizeInvoiceNumber` strips prefixes and separators. Exact duplicates trigger `HOLD — DO NOT PAY`; near-duplicates trigger `NEEDS HUMAN REVIEW`. |
| **Payment Ledger Persistence** | For zero-cost serverless hosting without provisioning an external database, the payment ledger is pre-seeded with 5 realistic historical council invoices and persists new clerk decisions in browser `localStorage`. | Pre-seeded in `lib/ledger.ts` and persisted in `localStorage` with a 1-click **Reset Demo Data** button. |
| **AI Availability & Privacy Fallback** | Reviewers or clerks testing without an `ANTHROPIC_API_KEY` still need to evaluate the full workflow. | Primary extractor uses Anthropic Claude Vision (`claude-sonnet-4-6`) with structured tool output; when no key is configured, the app automatically falls back to local PDF layout text extraction (`unpdf`) and client-side OCR (`tesseract.js`) and labels the extraction source transparently. |
