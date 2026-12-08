import fs from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import sharp from "sharp";

const OUT_DIR = path.join(process.cwd(), "public", "samples");

async function buildPdfInvoice({
  fileName,
  vendor,
  vendorAddress,
  vatReg,
  invoiceNumber,
  invoiceDate,
  dueDate,
  poNumber,
  items,
  subtotal,
  discount,
  vatLabel,
  vatAmount,
  total,
  footerNote,
}) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]); // A4
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const dark = rgb(0.08, 0.12, 0.18);
  const muted = rgb(0.38, 0.44, 0.52);
  const lineGray = rgb(0.84, 0.87, 0.9);

  let y = 790;
  page.drawText(vendor, { x: 48, y, size: 17, font: bold, color: dark });
  page.drawText("INVOICE", { x: 455, y, size: 20, font: bold, color: dark });

  y -= 18;
  page.drawText(vendorAddress, { x: 48, y, size: 9.5, font, color: muted });
  y -= 14;
  page.drawText(`VAT Reg: ${vatReg}`, { x: 48, y, size: 9.5, font, color: muted });

  y -= 28;
  page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 1, color: lineGray });

  y -= 24;
  page.drawText("Bill To: Oakridge City Council — Accounts Payable", {
    x: 48,
    y,
    size: 10,
    font: bold,
    color: dark,
  });
  page.drawText(`Invoice No: ${invoiceNumber}`, {
    x: 350,
    y,
    size: 10,
    font: bold,
    color: dark,
  });

  y -= 16;
  page.drawText("Civic Centre, Guildhall Square, OR1 4AA", {
    x: 48,
    y,
    size: 9.5,
    font,
    color: muted,
  });
  page.drawText(`Invoice Date: ${invoiceDate}`, {
    x: 350,
    y,
    size: 9.5,
    font,
    color: dark,
  });

  y -= 15;
  page.drawText(`PO Number: ${poNumber || "None"}`, {
    x: 48,
    y,
    size: 9.5,
    font,
    color: dark,
  });
  page.drawText(`Due Date: ${dueDate}`, {
    x: 350,
    y,
    size: 9.5,
    font,
    color: dark,
  });

  // Table header
  y -= 34;
  page.drawRectangle({
    x: 48,
    y: y - 6,
    width: 499,
    height: 22,
    color: rgb(0.95, 0.96, 0.98),
  });
  page.drawText("Description", { x: 56, y, size: 9.5, font: bold, color: dark });
  page.drawText("Qty", { x: 335, y, size: 9.5, font: bold, color: dark });
  page.drawText("Unit Price", { x: 390, y, size: 9.5, font: bold, color: dark });
  page.drawText("Line Total", { x: 475, y, size: 9.5, font: bold, color: dark });

  y -= 24;
  for (const item of items) {
    // Draw each row cleanly on the same baseline y so text extraction preserves row order
    const rowText = `${item.description}`;
    page.drawText(rowText, { x: 56, y, size: 9.5, font, color: dark });
    page.drawText(`${item.qty}`, { x: 335, y, size: 9.5, font, color: dark });
    page.drawText(`£${item.unitPrice.toFixed(2)}`, {
      x: 390,
      y,
      size: 9.5,
      font,
      color: dark,
    });
    page.drawText(`£${item.lineTotal.toFixed(2)}`, {
      x: 475,
      y,
      size: 9.5,
      font,
      color: dark,
    });
    y -= 20;
    page.drawLine({ start: { x: 48, y: y + 8 }, end: { x: 547, y: y + 8 }, thickness: 0.5, color: lineGray });
  }

  y -= 18;
  page.drawText(`Subtotal: £${subtotal.toFixed(2)}`, {
    x: 390,
    y,
    size: 10,
    font,
    color: dark,
  });

  if (discount && discount > 0) {
    y -= 17;
    page.drawText(`Discount: -£${discount.toFixed(2)}`, {
      x: 390,
      y,
      size: 10,
      font,
      color: dark,
    });
  }

  y -= 17;
  page.drawText(`${vatLabel}: £${vatAmount.toFixed(2)}`, {
    x: 390,
    y,
    size: 10,
    font,
    color: dark,
  });

  y -= 22;
  page.drawLine({ start: { x: 380, y: y + 12 }, end: { x: 547, y: y + 12 }, thickness: 1, color: dark });
  page.drawText(`Total Due: £${total.toFixed(2)}`, {
    x: 390,
    y,
    size: 12,
    font: bold,
    color: dark,
  });

  if (footerNote) {
    page.drawText(footerNote, { x: 48, y: 90, size: 8.5, font, color: muted });
  }

  const bytes = await doc.save();
  await fs.writeFile(path.join(OUT_DIR, fileName), bytes);
}

async function buildMessyScanPng({
  fileName,
  svgContent,
  rotateDeg,
  blurSigma,
  addSmudge,
}) {
  const base = sharp(Buffer.from(svgContent))
    .png()
    .rotate(rotateDeg, { background: { r: 236, g: 233, b: 224, alpha: 1 } });

  let pipeline = base;
  if (blurSigma > 0) {
    pipeline = pipeline.blur(blurSigma);
  }

  // Slight contrast reduction & warm paper tint for realistic scanner look
  pipeline = pipeline.modulate({ brightness: 0.97, saturation: 0.75 });

  if (addSmudge) {
    const smudgeSvg = `<svg width="1100" height="1450" xmlns="http://www.w3.org/2000/svg">
      <circle cx="880" cy="1120" r="95" fill="none" stroke="rgba(130,90,45,0.22)" stroke-width="14"/>
      <circle cx="885" cy="1125" r="88" fill="rgba(150,110,60,0.06)"/>
      <rect x="65" y="180" width="950" height="12" fill="rgba(0,0,0,0.04)"/>
    </svg>`;
    const rendered = await pipeline.toBuffer();
    const meta = await sharp(rendered).metadata();
    const overlay = await sharp(Buffer.from(smudgeSvg))
      .resize(meta.width, meta.height)
      .png()
      .toBuffer();
    await sharp(rendered)
      .composite([{ input: overlay, blend: "multiply" }])
      .png()
      .toFile(path.join(OUT_DIR, fileName));
    return;
  }

  await pipeline.toFile(path.join(OUT_DIR, fileName));
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  // 01: Clean Digital PDF
  await buildPdfInvoice({
    fileName: "01-clean-office-supplies.pdf",
    vendor: "Apex Office Supplies Ltd",
    vendorAddress: "Unit 14, Trade Park East, Oxford OX4 2TT",
    vatReg: "GB 412 8890 11",
    invoiceNumber: "AOS-10482",
    invoiceDate: "2026-12-03",
    dueDate: "2027-01-02",
    poNumber: "PO-2026-4550",
    items: [
      { description: "Recycled A4 Paper (Box of 5)", qty: 10, unitPrice: 24.5, lineTotal: 245.0 },
      { description: "Black Laser Toner Cartridge", qty: 4, unitPrice: 68.0, lineTotal: 272.0 },
      { description: "Archival Lever Arch Files", qty: 5, unitPrice: 18.6, lineTotal: 93.0 },
    ],
    subtotal: 610.0,
    discount: 0,
    vatLabel: "VAT (20%)",
    vatAmount: 122.0,
    total: 732.0,
    footerNote: "Payment terms: 30 days net. BACS Sort Code 20-00-00 Account 44192011.",
  });

  // 02: Duplicate of Paid Invoice (LED-2026-101)
  await buildPdfInvoice({
    fileName: "02-duplicate-roadworks.pdf",
    vendor: "Thames Valley Roadworks Ltd",
    vendorAddress: "88 Industrial Way, Reading RG2 0LP",
    vatReg: "GB 775 2104 99",
    invoiceNumber: "INV-2026-0891",
    invoiceDate: "2026-11-12",
    dueDate: "2026-12-12",
    poNumber: "PO-2026-4412",
    items: [
      { description: "Hot-Mix Asphalt Repair Zone B", qty: 16, unitPrice: 180.0, lineTotal: 2880.0 },
      { description: "Traffic Management Crew", qty: 1, unitPrice: 686.67, lineTotal: 686.67 },
    ],
    subtotal: 3566.67,
    discount: 0,
    vatLabel: "VAT (20%)",
    vatAmount: 713.33,
    total: 4280.0,
    footerNote: "RE-SENT COPY — Please remit within 30 days.",
  });

  // 03: Math Overcharge (+£300.00)
  await buildPdfInvoice({
    fileName: "03-math-error-it-services.pdf",
    vendor: "Northbridge IT Managed Services",
    vendorAddress: "Floor 3, Station House, Bristol BS1 6QP",
    vatReg: "GB 901 3342 18",
    invoiceNumber: "NB-2026-419",
    invoiceDate: "2026-12-02",
    dueDate: "2027-01-01",
    poNumber: "PO-2026-4590",
    items: [
      { description: "Firewall & Endpoint Monitoring", qty: 1, unitPrice: 1450.0, lineTotal: 1450.0 },
      { description: "On-site Network Audit Hours", qty: 7, unitPrice: 100.0, lineTotal: 700.0 },
    ],
    subtotal: 2150.0,
    discount: 0,
    vatLabel: "VAT (20%)",
    vatAmount: 430.0,
    total: 2880.0, // Deliberate £300 overcharge (2150 + 430 = 2580)
    footerNote: "Thank you for your business.",
  });

  // 04: Messy Skewed Scan PNG (Ambiguous Date + Missing PO + Smudge)
  const scan04Svg = `<svg width="1050" height="1400" xmlns="http://www.w3.org/2000/svg">
    <rect width="1050" height="1400" fill="#f7f4eb"/>
    <g font-family="Courier New, monospace" fill="#22252a">
      <text x="80" y="120" font-size="34" font-weight="bold">GreenScape Parks &amp; Grounds</text>
      <text x="80" y="160" font-size="20" fill="#4b5563">Meadow Yard, Swindon SN1 3KL</text>
      <text x="740" y="120" font-size="36" font-weight="bold">INVOICE</text>
      <line x1="80" y1="200" x2="960" y2="200" stroke="#374151" stroke-width="2"/>

      <text x="80" y="255" font-size="22">Bill To: Oakridge City Council</text>
      <text x="580" y="255" font-size="22">Invoice No: GS-4189</text>
      <text x="580" y="295" font-size="22">Invoice Date: 04/05/2026</text>
      <text x="580" y="335" font-size="22">Due Date: 03/06/2026</text>
      <text x="80" y="295" font-size="22">PO Number: N/A</text>

      <rect x="80" y="400" width="880" height="44" fill="#e5e7eb"/>
      <text x="95" y="430" font-size="20" font-weight="bold">Description</text>
      <text x="560" y="430" font-size="20" font-weight="bold">Qty</text>
      <text x="660" y="430" font-size="20" font-weight="bold">Unit</text>
      <text x="815" y="430" font-size="20" font-weight="bold">Total</text>

      <text x="95" y="495" font-size="20">Memorial Park Hedge Trimming</text>
      <text x="560" y="495" font-size="20">12</text>
      <text x="660" y="495" font-size="20">£45.00</text>
      <text x="815" y="495" font-size="20">£540.00</text>

      <text x="95" y="545" font-size="20">Green Waste Disposal Skip</text>
      <text x="560" y="545" font-size="20">2</text>
      <text x="660" y="545" font-size="20">£85.00</text>
      <text x="815" y="545" font-size="20">£170.00</text>

      <line x1="80" y1="600" x2="960" y2="600" stroke="#9ca3af" stroke-width="1.5"/>

      <text x="620" y="665" font-size="22">Subtotal: £710.00</text>
      <text x="620" y="705" font-size="22">VAT (20%): £142.00</text>
      <text x="620" y="760" font-size="28" font-weight="bold">Total Due: £852.00</text>

      <text x="80" y="920" font-size="18" fill="#6b7280">Scanned copy — please verify PO with Parks Dept.</text>
    </g>
  </svg>`;

  await buildMessyScanPng({
    fileName: "04-messy-scan-landscaping.png",
    svgContent: scan04Svg,
    rotateDeg: 2.6,
    blurSigma: 0.7,
    addSmudge: true,
  });

  // 05: Blurry Fax/Scan PNG (Missing Invoice #, >£5k, Due Date Before Invoice Date)
  const scan05Svg = `<svg width="1050" height="1400" xmlns="http://www.w3.org/2000/svg">
    <rect width="1050" height="1400" fill="#eef0f2"/>
    <g font-family="Arial, sans-serif" fill="#2b3036">
      <text x="80" y="130" font-size="34" font-weight="bold">RapidResponse Plumbing &amp; Heating</text>
      <text x="80" y="170" font-size="20" fill="#4b5563">24hr Emergency Civic Contractors</text>
      <text x="720" y="130" font-size="32" font-weight="bold">STATEMENT</text>
      <line x1="80" y1="210" x2="960" y2="210" stroke="#4b5563" stroke-width="2"/>

      <text x="80" y="265" font-size="22">To: Oakridge City Council</text>
      <text x="560" y="265" font-size="22">Invoice No: [UNASSIGNED]</text>
      <text x="560" y="305" font-size="22">Invoice Date: 2026-12-04</text>
      <text x="560" y="345" font-size="22">Due Date: 2026-11-28</text>

      <rect x="80" y="410" width="880" height="44" fill="#d1d5db"/>
      <text x="95" y="440" font-size="20" font-weight="bold">Work Carried Out</text>
      <text x="560" y="440" font-size="20" font-weight="bold">Qty</text>
      <text x="660" y="440" font-size="20" font-weight="bold">Rate</text>
      <text x="815" y="440" font-size="20" font-weight="bold">Amount</text>

      <text x="95" y="505" font-size="20">Town Hall Boiler Valve Replacement</text>
      <text x="560" y="505" font-size="20">1</text>
      <text x="660" y="505" font-size="20">£4875.00</text>
      <text x="815" y="505" font-size="20">£4875.00</text>

      <text x="95" y="555" font-size="20">Emergency Night Callout</text>
      <text x="560" y="555" font-size="20">1</text>
      <text x="660" y="555" font-size="20">£500.00</text>
      <text x="815" y="555" font-size="20">£500.00</text>

      <text x="610" y="675" font-size="22">Subtotal: £5375.00</text>
      <text x="610" y="715" font-size="22">VAT (20%): £1075.00</text>
      <text x="610" y="770" font-size="28" font-weight="bold">Total Due: £6450.00</text>
    </g>
  </svg>`;

  await buildMessyScanPng({
    fileName: "05-messy-emergency-plumbing.png",
    svgContent: scan05Svg,
    rotateDeg: -3.2,
    blurSigma: 1.4,
    addSmudge: false,
  });

  // 06: Discounted Invoice + Near-Duplicate of LED-2026-102 (£1,140.00 within same week)
  await buildPdfInvoice({
    fileName: "06-catering-discount-near-dup.pdf",
    vendor: "Civic Catering & Events Co.",
    vendorAddress: "12 Market Lane, Oakridge OR2 1AB",
    vatReg: "GB 338 9120 44",
    invoiceNumber: "CC-7745",
    invoiceDate: "2026-12-04",
    dueDate: "2026-12-18",
    poNumber: "PO-2026-4518",
    items: [
      { description: "Buffet Catering (60 delegates)", qty: 60, unitPrice: 16.0, lineTotal: 960.0 },
      { description: "Tea Coffee & Pastries Service", qty: 2, unitPrice: 45.0, lineTotal: 90.0 },
    ],
    subtotal: 1050.0,
    discount: 100.0,
    vatLabel: "VAT (20% on net)",
    vatAmount: 190.0,
    total: 1140.0,
    footerNote: "Includes £100.00 council framework discount.",
  });

  console.log("Generated 6 test invoices in public/samples/");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
