import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

export async function createPdfFromText(title: string, lines: string[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595.28, 841.89]); // A4
  const { height, width } = page.getSize();

  page.drawRectangle({
    x: 48,
    y: height - 92,
    width: width - 96,
    height: 1,
    color: rgb(0.2, 0.2, 0.2),
  });

  page.drawText(title, {
    x: 48,
    y: height - 76,
    size: 20,
    font: bold,
    color: rgb(0.06, 0.06, 0.06),
  });

  let y = height - 122;
  let activePage = page;
  for (const rawLine of lines) {
    const wrapped = wrapText(rawLine, 84);
    for (const line of wrapped) {
      if (y < 60) {
        activePage = doc.addPage([595.28, 841.89]);
        y = height - 64;
      }
      activePage.drawText(line, {
        x: 48,
        y,
        size: 11,
        font,
        color: rgb(0.15, 0.15, 0.15),
      });
      y -= 17;
    }
    y -= 6;
  }

  return doc.save();
}

export async function rotatePdfPage(
  bytes: Uint8Array,
  pageIndex: number,
  angleDelta = 90,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const page = doc.getPage(pageIndex);
  const current = page.getRotation().angle;
  page.setRotation(degrees((current + angleDelta) % 360));
  return doc.save();
}

export async function mergePdfBytes(sources: Uint8Array[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const srcBytes of sources) {
    const srcDoc = await PDFDocument.load(srcBytes);
    const copied = await merged.copyPages(srcDoc, srcDoc.getPageIndices());
    copied.forEach((p) => merged.addPage(p));
  }
  return merged.save();
}

export async function extractPdfPages(
  bytes: Uint8Array,
  zeroBasedIndices: number[],
): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(bytes);
  const outDoc = await PDFDocument.create();
  const valid = zeroBasedIndices.filter((i) => i >= 0 && i < srcDoc.getPageCount());
  const copied = await outDoc.copyPages(srcDoc, valid);
  copied.forEach((p) => outDoc.addPage(p));
  return outDoc.save();
}

export async function splitPdfAtPage(
  bytes: Uint8Array,
  splitAfterOneBased: number,
): Promise<{ first: Uint8Array; second: Uint8Array }> {
  const srcDoc = await PDFDocument.load(bytes);
  const count = srcDoc.getPageCount();
  const cut = Math.max(1, Math.min(count - 1, splitAfterOneBased));
  const firstIdx = Array.from({ length: cut }, (_, i) => i);
  const secondIdx = Array.from({ length: count - cut }, (_, i) => i + cut);
  return {
    first: await extractPdfPages(bytes, firstIdx),
    second: await extractPdfPages(bytes, secondIdx),
  };
}

export async function addTextAnnotationToPdf(
  bytes: Uint8Array,
  pageIndex: number,
  text: string,
  x = 48,
  yFromBottom = 40,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.getPage(pageIndex);
  page.drawRectangle({
    x: x - 6,
    y: yFromBottom - 5,
    width: Math.min(page.getWidth() - x - 12, text.length * 6.2 + 18),
    height: 22,
    color: rgb(0.95, 0.95, 0.95),
    borderColor: rgb(0.2, 0.2, 0.2),
    borderWidth: 0.75,
  });
  page.drawText(text, {
    x,
    y: yFromBottom,
    size: 10,
    font,
    color: rgb(0.08, 0.08, 0.08),
  });
  return doc.save();
}

function wrapText(text: string, maxChars: number): string[] {
  if (!text) return [''];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}
