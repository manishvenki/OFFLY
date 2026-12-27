import { backend } from './backend';
import { createPdfFromText } from './pdfCodec';
import { bytesToBase64 } from './utils';
import type { OfflyWorkbookData } from './xlsxCodec';

/**
 * Seeds clean, real starter documents into a newly created workspace
 * so every studio (Word, Sheets, PDF) opens with genuine editable local files.
 */
export async function seedStarterTemplates(): Promise<void> {
  const existing = await backend.getWorkspaceTree();
  const hasDocs = existing.some((e) => !e.isDirectory);
  if (hasDocs) return;

  const welcomeDocHtml = `<h1>Welcome to OFFLY</h1>
<p><strong>Less noise. More work.</strong> This document lives directly inside your local workspace folder as a standard file — no cloud, no account, and no internet required.</p>
<h2>Workspace Overview</h2>
<table>
  <thead>
    <tr><th>Studio</th><th>Format Support</th><th>Storage</th></tr>
  </thead>
  <tbody>
    <tr><td>Word Studio</td><td>HTML, TXT, MD, DOCX import/export, PDF export</td><td>Local file + atomic write</td></tr>
    <tr><td>Sheets Studio</td><td>Univer formulas, XLSX &amp; CSV import/export</td><td>Local JSON + XLSX export</td></tr>
    <tr><td>PDF Studio</td><td>View, search, rotate, merge, split, extract, annotate</td><td>Local PDF (non-destructive)</td></tr>
  </tbody>
</table>
<h2>Quick Shortcuts</h2>
<ul>
  <li>Press <strong>Ctrl+S</strong> to save immediately (autosave is also enabled).</li>
  <li>Press <strong>Ctrl+F</strong> inside Word or PDF Studio to search.</li>
  <li>Press <strong>Ctrl+,</strong> to open minimal Settings and backup controls.</li>
</ul>
<blockquote>Everything you create remains 100% under your control on this machine.</blockquote>`;

  const reportTemplateHtml = `<h1>Quarterly Project Report</h1>
<p><em>Date:</em> ${new Date().toLocaleDateString()} &nbsp;|&nbsp; <em>Status:</em> Draft</p>
<h2>1. Executive Summary</h2>
<p>Summarize the key milestones, deliverables, and outcomes achieved this quarter.</p>
<h2>2. Key Metrics</h2>
<table>
  <thead>
    <tr><th>Metric</th><th>Target</th><th>Actual</th><th>Status</th></tr>
  </thead>
  <tbody>
    <tr><td>Milestones Delivered</td><td>12</td><td>12</td><td>On Track</td></tr>
    <tr><td>Customer Issues</td><td>&lt; 5</td><td>2</td><td>Exceeded</td></tr>
  </tbody>
</table>
<h2>3. Next Steps</h2>
<ol>
  <li>Review draft with team leads.</li>
  <li>Export final report to DOCX or PDF for distribution.</li>
  <li>Create a local workspace backup archive.</li>
</ol>`;

  const invoiceTemplateHtml = `<h1>INVOICE #2026-001</h1>
<p><strong>From:</strong> Your Company Name<br/><strong>To:</strong> Client Organization</p>
<table>
  <thead>
    <tr><th>Description</th><th>Qty</th><th>Rate</th><th>Total</th></tr>
  </thead>
  <tbody>
    <tr><td>Product Design &amp; Architecture</td><td>1</td><td>$2,400.00</td><td>$2,400.00</td></tr>
    <tr><td>Desktop Application Engineering</td><td>1</td><td>$3,600.00</td><td>$3,600.00</td></tr>
    <tr><td><strong>Total Due</strong></td><td></td><td></td><td><strong>$6,000.00</strong></td></tr>
  </tbody>
</table>
<p>Payment terms: Net 30 days. Thank you for your business.</p>`;

  await backend.createFile('Documents/Word/Getting Started.html', welcomeDocHtml);
  await backend.createFile('Templates/Reports/Quarterly Report.html', reportTemplateHtml);
  await backend.createFile('Templates/Invoices/Invoice Template.html', invoiceTemplateHtml);
  await backend.createFile(
    'Templates/Letters/Formal Letter.html',
    `<h1>Formal Letter</h1><p>${new Date().toLocaleDateString()}</p><p>Dear Recipient,</p><p>Write your message clearly and concisely here.</p><p>Sincerely,<br/>Your Name</p>`,
  );

  const budgetWorkbook: OfflyWorkbookData = {
    id: 'wb-budget-2026',
    name: 'Quarterly Budget',
    sheets: [
      {
        name: 'Budget',
        rows: {
          0: {
            0: { v: 'Category' },
            1: { v: 'Planned' },
            2: { v: 'Actual' },
            3: { v: 'Variance' },
            4: { v: 'Status' },
          },
          1: {
            0: { v: 'Infrastructure' },
            1: { v: 1200 },
            2: { v: 1140 },
            3: { v: 60, f: '=B2-C2' },
            4: { v: 'Under Budget', f: '=IF(C2<=B2,"Under Budget","Over Budget")' },
          },
          2: {
            0: { v: 'Software Licenses' },
            1: { v: 450 },
            2: { v: 420 },
            3: { v: 30, f: '=B3-C3' },
            4: { v: 'Under Budget', f: '=IF(C3<=B3,"Under Budget","Over Budget")' },
          },
          3: {
            0: { v: 'Equipment' },
            1: { v: 1800 },
            2: { v: 1920 },
            3: { v: -120, f: '=B4-C4' },
            4: { v: 'Over Budget', f: '=IF(C4<=B4,"Under Budget","Over Budget")' },
          },
          4: {
            0: { v: 'Research & QA' },
            1: { v: 650 },
            2: { v: 580 },
            3: { v: 70, f: '=B5-C5' },
            4: { v: 'Under Budget', f: '=IF(C5<=B5,"Under Budget","Over Budget")' },
          },
          6: {
            0: { v: 'Total' },
            1: { v: 4100, f: '=SUM(B2:B5)' },
            2: { v: 4060, f: '=SUM(C2:C5)' },
            3: { v: 40, f: '=SUM(D2:D5)' },
            4: { v: 'OK', f: '=IF(C7<=B7,"OK","REVIEW")' },
          },
          7: {
            0: { v: 'Average' },
            1: { v: 1025, f: '=AVERAGE(B2:B5)' },
            2: { v: 1015, f: '=AVERAGE(C2:C5)' },
            3: { v: 10, f: '=AVERAGE(D2:D5)' },
          },
          8: {
            0: { v: 'Maximum' },
            1: { v: 1800, f: '=MAX(B2:B5)' },
            2: { v: 1920, f: '=MAX(C2:C5)' },
          },
          9: {
            0: { v: 'Minimum' },
            1: { v: 450, f: '=MIN(B2:B5)' },
            2: { v: 420, f: '=MIN(C2:C5)' },
          },
        },
      },
      {
        name: 'Summary',
        rows: {
          0: { 0: { v: 'Workspace Metric' }, 1: { v: 'Value' } },
          1: { 0: { v: 'Tracked Categories' }, 1: { v: 4 } },
          2: { 0: { v: 'Currency' }, 1: { v: 'USD' } },
          3: { 0: { v: 'Formula Engine' }, 1: { v: 'Univer (Apache-2.0)' } },
        },
      },
    ],
  };

  await backend.createFile(
    'Documents/Sheets/Quarterly Budget.offlysheet',
    JSON.stringify(budgetWorkbook, null, 2),
  );

  const samplePdfBytes = await createPdfFromText('OFFLY Product Brief', [
    'Less noise. More work.',
    'OFFLY is a minimal, privacy-first, offline-first desktop productivity suite built with Tauri 2, React, TypeScript, Rust, and SQLite.',
    'Core capabilities include folder-based workspaces, Word Studio (Tiptap + DOCX import/export), Sheets Studio (Univer + XLSX/CSV), and PDF Studio (PDF.js + pdf-lib).',
    'All documents remain directly on your local disk as standard files. Use the toolbar above to zoom, search, rotate, extract, split, merge, annotate, or print this PDF without modifying the original silently.',
  ]);
  const page2Bytes = await createPdfFromText('OFFLY Security & Storage Model', [
    '1. Local Ownership: Documents are stored in your chosen workspace directory as ordinary files.',
    '2. Metadata Index: SQLite (.workspace/workspace.db) stores indexing, recent files, preferences, recovery checkpoints, and backup records.',
    '3. Atomic Writes: Files are written to a temporary file, flushed, and swapped atomically to prevent partial writes during power loss.',
    '4. Path Isolation: Every filesystem operation is validated against the canonical workspace root to prevent directory traversal.',
    '5. Zero Mandatory Telemetry: OFFLY never uploads workspace documents to external servers.',
  ]);
  const { mergePdfBytes } = await import('./pdfCodec');
  const combinedPdf = await mergePdfBytes([samplePdfBytes, page2Bytes]);
  await backend.writeBinaryFileAtomic(
    'Documents/PDF/OFFLY Product Brief.pdf',
    bytesToBase64(combinedPdf),
    null,
  );
}
