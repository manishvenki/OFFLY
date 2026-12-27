import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

/**
 * Converts HTML from the Tiptap editor into a genuine OOXML .docx binary.
 */
export async function exportHtmlToDocxBytes(html: string, title = 'Document'): Promise<Uint8Array> {
  const parser = new DOMParser();
  const docDom = parser.parseFromString(`<div>${html}</div>`, 'text/html');
  const root = docDom.body.firstElementChild;
  const children: Array<Paragraph | Table> = [];

  if (root) {
    for (const node of Array.from(root.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent?.trim();
        if (text) children.push(new Paragraph({ children: [new TextRun(text)] }));
        continue;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();

      if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
        const heading =
          tag === 'h1'
            ? HeadingLevel.HEADING_1
            : tag === 'h2'
              ? HeadingLevel.HEADING_2
              : HeadingLevel.HEADING_3;
        children.push(
          new Paragraph({
            heading,
            alignment: mapAlignment(el.style.textAlign),
            children: extractRuns(el),
          }),
        );
      } else if (tag === 'ul' || tag === 'ol') {
        const items = Array.from(el.querySelectorAll(':scope > li'));
        items.forEach((li, idx) => {
          children.push(
            new Paragraph({
              bullet: tag === 'ul' ? { level: 0 } : undefined,
              children: [
                ...(tag === 'ol' ? [new TextRun(`${idx + 1}. `)] : []),
                ...extractRuns(li),
              ],
            }),
          );
        });
      } else if (tag === 'table') {
        const rows = Array.from(el.querySelectorAll('tr')).map((tr) => {
          const cells = Array.from(tr.querySelectorAll('th, td')).map(
            (cell) =>
              new TableCell({
                children: [new Paragraph({ children: extractRuns(cell) })],
              }),
          );
          return new TableRow({ children: cells });
        });
        if (rows.length > 0) {
          children.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows,
            }),
          );
        }
      } else if (tag === 'hr') {
        children.push(new Paragraph({ pageBreakBefore: true, children: [] }));
      } else if (tag === 'blockquote') {
        children.push(
          new Paragraph({
            indent: { left: 480 },
            children: extractRuns(el, { italics: true, color: '525252' }),
          }),
        );
      } else {
        children.push(
          new Paragraph({
            alignment: mapAlignment(el.style.textAlign),
            children: extractRuns(el),
          }),
        );
      }
    }
  }

  if (children.length === 0) {
    children.push(new Paragraph({ children: [new TextRun('')] }));
  }

  const wordDoc = new Document({
    title,
    creator: 'OFFLY',
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, // A4 in twips
            margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  return new Uint8Array(await blob.arrayBuffer());
}

function mapAlignment(align: string) {
  switch (align) {
    case 'center':
      return AlignmentType.CENTER;
    case 'right':
      return AlignmentType.RIGHT;
    case 'justify':
      return AlignmentType.JUSTIFIED;
    default:
      return AlignmentType.LEFT;
  }
}

interface RunStyle {
  bold?: boolean;
  italics?: boolean;
  underline?: Record<string, never>;
  strike?: boolean;
  color?: string;
}

function extractRuns(el: Element, inherited: RunStyle = {}): TextRun[] {
  const runs: TextRun[] = [];
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const txt = child.textContent ?? '';
      if (txt) {
        runs.push(
          new TextRun({
            text: txt,
            bold: inherited.bold,
            italics: inherited.italics,
            underline: inherited.underline,
            strike: inherited.strike,
            color: inherited.color,
          }),
        );
      }
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const ce = child as HTMLElement;
      const t = ce.tagName.toLowerCase();
      if (t === 'br') {
        runs.push(new TextRun({ break: 1 }));
        continue;
      }
      const next: RunStyle = { ...inherited };
      if (t === 'strong' || t === 'b') next.bold = true;
      if (t === 'em' || t === 'i') next.italics = true;
      if (t === 'u') next.underline = {};
      if (t === 's' || t === 'del' || t === 'strike') next.strike = true;
      const color = ce.style.color;
      if (color && color.startsWith('#')) next.color = color.slice(1);
      runs.push(...extractRuns(ce, next));
    }
  }
  return runs;
}

/**
 * Imports a .docx binary ArrayBuffer into clean HTML using mammoth.
 */
export async function importDocxBytesToHtml(bytes: Uint8Array): Promise<{
  html: string;
  warnings: string[];
}> {
  const mammoth = await import('mammoth');
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
  return {
    html: result.value || '<p></p>',
    warnings: result.messages.map((m) => m.message),
  };
}
