import { getDocumentProxy } from "unpdf";

interface PdfTextItem {
  str?: string;
  transform?: number[];
}

export async function extractPdfTextWithLayout(
  bytes: Uint8Array
): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  const pageTexts: string[] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const rows = new Map<number, Array<{ x: number; text: string }>>();

    for (const rawItem of content.items) {
      const item = rawItem as PdfTextItem;
      const str = (item.str || "").trim();
      if (!str) continue;
      const x = item.transform?.[4] ?? 0;
      const y = item.transform?.[5] ?? 0;
      // Bucket text items within 4pt vertically onto the same visual line
      const bucketY = Math.round(y / 4) * 4;
      const row = rows.get(bucketY) || [];
      row.push({ x, text: str });
      rows.set(bucketY, row);
    }

    const sortedYs = Array.from(rows.keys()).sort((a, b) => b - a);
    const lines = sortedYs.map((y) => {
      const cols = rows.get(y)!.sort((a, b) => a.x - b.x);
      return cols.map((c) => c.text).join("  ");
    });

    pageTexts.push(lines.join("\n"));
  }

  return pageTexts.join("\n");
}
