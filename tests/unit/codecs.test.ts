import { describe, expect, it } from 'vitest';
import {
  exportWorkbookToCsv,
  exportWorkbookToXlsxBytes,
  importXlsxOrCsvBytes,
  type OfflyWorkbookData,
} from '@/lib/xlsxCodec';
import {
  addTextAnnotationToPdf,
  createPdfFromText,
  extractPdfPages,
  mergePdfBytes,
  rotatePdfPage,
  splitPdfAtPage,
} from '@/lib/pdfCodec';
import { compareVersions } from '@/lib/platform';
import { classifyFileKind, countWords, formatBytes, joinRelPath } from '@/lib/utils';
import { PDFDocument } from 'pdf-lib';

describe('OFFLY Codecs & Utilities', () => {
  it('exports and re-imports XLSX preserving sheet names, values, and formulas', () => {
    const wb: OfflyWorkbookData = {
      id: 'test-wb',
      name: 'Budget',
      sheets: [
        {
          name: 'Q1',
          rows: {
            0: { 0: { v: 'Item' }, 1: { v: 'Amount' } },
            1: { 0: { v: 'Hosting' }, 1: { v: 100 } },
            2: { 0: { v: 'Domain' }, 1: { v: 25 } },
            3: { 0: { v: 'Total' }, 1: { v: 125, f: '=SUM(B2:B3)' } },
          },
        },
      ],
    };
    const bytes = exportWorkbookToXlsxBytes(wb);
    expect(bytes.byteLength).toBeGreaterThan(100);

    const parsed = importXlsxOrCsvBytes(bytes, 'Budget');
    expect(parsed.sheets[0]?.name).toBe('Q1');
    expect(parsed.sheets[0]?.rows[1]?.[1]?.v).toBe(100);
    expect(parsed.sheets[0]?.rows[3]?.[1]?.f).toBe('=SUM(B2:B3)');
  });

  it('exports CSV with proper quoting', () => {
    const wb: OfflyWorkbookData = {
      id: 'csv-wb',
      name: 'CSV',
      sheets: [
        {
          name: 'Sheet1',
          rows: {
            0: { 0: { v: 'Name' }, 1: { v: 'Note' } },
            1: { 0: { v: 'OFFLY' }, 1: { v: 'Local, private, fast' } },
          },
        },
      ],
    };
    const csv = exportWorkbookToCsv(wb);
    expect(csv).toContain('"Local, private, fast"');
  });

  it('creates, merges, splits, extracts, rotates, and annotates PDFs', async () => {
    const p1 = await createPdfFromText('Page One', ['Hello from OFFLY PDF Studio.']);
    const p2 = await createPdfFromText('Page Two', ['Second page content.']);
    const merged = await mergePdfBytes([p1, p2]);
    expect((await PDFDocument.load(merged)).getPageCount()).toBe(2);

    const { first, second } = await splitPdfAtPage(merged, 1);
    expect((await PDFDocument.load(first)).getPageCount()).toBe(1);
    expect((await PDFDocument.load(second)).getPageCount()).toBe(1);

    const extracted = await extractPdfPages(merged, [1]);
    expect((await PDFDocument.load(extracted)).getPageCount()).toBe(1);

    const rotated = await rotatePdfPage(merged, 0, 90);
    expect((await PDFDocument.load(rotated)).getPage(0).getRotation().angle).toBe(90);

    const annotated = await addTextAnnotationToPdf(merged, 0, 'Approved');
    expect(annotated.byteLength).toBeGreaterThan(merged.byteLength);
  });

  it('compares semantic versions accurately', () => {
    expect(compareVersions('1.1.0', '1.0.0')).toBeGreaterThan(0);
    expect(compareVersions('v1.0.0', '1.0.0')).toBe(0);
    expect(compareVersions('0.9.5', '1.0.0')).toBeLessThan(0);
  });

  it('classifies file kinds, counts words, formats bytes, and joins paths', () => {
    expect(classifyFileKind('report.docx')).toBe('word');
    expect(classifyFileKind('budget.xlsx')).toBe('sheet');
    expect(classifyFileKind('brief.pdf')).toBe('pdf');
    expect(countWords('<h1>Hello</h1><p>Less noise. More work.</p>')).toBe(5);
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(joinRelPath('Documents/Word', 'note.html')).toBe('Documents/Word/note.html');
  });
});
