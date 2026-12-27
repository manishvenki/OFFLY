import { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize,
  MessageSquarePlus,
  Merge,
  MoveHorizontal,
  Printer,
  RotateCw,
  Scissors,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { backend } from '@/lib/backend';
import {
  addTextAnnotationToPdf,
  extractPdfPages,
  mergePdfBytes,
  rotatePdfPage,
  splitPdfAtPage,
} from '@/lib/pdfCodec';
import { base64ToBytes, baseName, bytesToBase64, parentRelPath, triggerDownload } from '@/lib/utils';
import { useOffly } from '@/store/useOfflyStore';
import type { DocumentTab } from '@/types/offly';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfStudioProps {
  tab: DocumentTab;
  isActive: boolean;
}

export function PdfStudio({ tab, isActive }: PdfStudioProps) {
  const { explorerTree, refreshWorkspaceFiles, openFileInTab, updateTabState, showError, toast } =
    useOffly();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const rawBytesRef = useRef<Uint8Array | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.25);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<number[]>([]);
  const [pageText, setPageText] = useState('');

  // Dialogs
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeTargetPath, setMergeTargetPath] = useState('');
  const [annotateOpen, setAnnotateOpen] = useState(false);
  const [annotationText, setAnnotationText] = useState('');

  const loadBytesIntoViewer = useCallback(
    async (bytes: Uint8Array) => {
      rawBytesRef.current = bytes;
      const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
      const doc = await loadingTask.promise;
      pdfDocRef.current = doc;
      setNumPages(doc.numPages);
      setCurrentPage((p) => Math.min(Math.max(1, p), doc.numPages));
      setErrorMsg(null);
      updateTabState(tab.id, {
        saveStatus: 'saved',
        meta: { pageCount: doc.numPages, currentPage: 1 },
      });
    },
    [tab.id, updateTabState],
  );

  // Load PDF from workspace
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const file = await backend.readBinaryFile(tab.relativePath);
        const bytes = base64ToBytes(file.content);
        if (!cancelled) {
          await loadBytesIntoViewer(bytes);
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Unable to render this PDF.';
          setErrorMsg(
            msg.toLowerCase().includes('password')
              ? 'This PDF is encrypted/password-protected and cannot be opened without decryption.'
              : `Could not open PDF: ${msg}`,
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.relativePath]);

  // Render active page
  useEffect(() => {
    if (!pdfDocRef.current || !canvasRef.current || loading || errorMsg) return;
    let cancelled = false;
    (async () => {
      try {
        const page = await pdfDocRef.current!.getPage(currentPage);
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        await page.render({ canvasContext: ctx, viewport }).promise;

        const textContent = await page.getTextContent();
        const extracted = textContent.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ');
        if (!cancelled) {
          setPageText(extracted);
          updateTabState(tab.id, {
            meta: { pageCount: numPages, currentPage },
          });
        }
      } catch (err) {
        if (!cancelled) showError(err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentPage, errorMsg, loading, numPages, scale, showError, tab.id, updateTabState]);

  const handleSearch = async () => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !pdfDocRef.current) {
      setSearchHits([]);
      return;
    }
    const hits: number[] = [];
    for (let i = 1; i <= pdfDocRef.current.numPages; i++) {
      const page = await pdfDocRef.current.getPage(i);
      const tc = await page.getTextContent();
      const text = tc.items.map((it) => ('str' in it ? it.str : '')).join(' ').toLowerCase();
      if (text.includes(q)) hits.push(i);
    }
    setSearchHits(hits);
    if (hits.length > 0) {
      setCurrentPage(hits[0]!);
      toast('Matches found', `Found on page(s): ${hits.join(', ')}`, 'success');
    } else {
      toast('No matches', `"${searchQuery}" was not found.`, 'warning');
    }
  };

  const handleSaveCopy = async (bytes: Uint8Array, suffix: string) => {
    const dir = parentRelPath(tab.relativePath);
    const stem = baseName(tab.relativePath).replace(/\.pdf$/i, '');
    const outPath = `${dir ? `${dir}/` : ''}${stem} - ${suffix}.pdf`;
    await backend.writeBinaryFileAtomic(outPath, bytesToBase64(bytes), null);
    await refreshWorkspaceFiles();
    await openFileInTab(outPath);
    return outPath;
  };

  const handleRotate = async () => {
    if (!rawBytesRef.current) return;
    try {
      const updated = await rotatePdfPage(rawBytesRef.current, currentPage - 1, 90);
      await loadBytesIntoViewer(updated);
      toast('Page rotated', `Rotated page ${currentPage} by 90° (original preserved until saved as copy).`, 'success');
    } catch (err) {
      showError(err);
    }
  };

  const handleExtractPage = async () => {
    if (!rawBytesRef.current) return;
    try {
      const out = await extractPdfPages(rawBytesRef.current, [currentPage - 1]);
      const outPath = await handleSaveCopy(out, `Page ${currentPage}`);
      toast('Page extracted', baseName(outPath), 'success');
    } catch (err) {
      showError(err);
    }
  };

  const handleSplit = async () => {
    if (!rawBytesRef.current || numPages < 2) {
      toast('Cannot split', 'PDF must contain at least 2 pages to split.', 'warning');
      return;
    }
    try {
      const { first, second } = await splitPdfAtPage(
        rawBytesRef.current,
        Math.min(currentPage, numPages - 1),
      );
      await handleSaveCopy(first, 'Part 1');
      await handleSaveCopy(second, 'Part 2');
      toast('PDF split', 'Saved Part 1 and Part 2 without modifying the original.', 'success');
    } catch (err) {
      showError(err);
    }
  };

  const handleMerge = async () => {
    if (!rawBytesRef.current || !mergeTargetPath) return;
    try {
      const other = await backend.readBinaryFile(mergeTargetPath);
      const merged = await mergePdfBytes([rawBytesRef.current, base64ToBytes(other.content)]);
      const outPath = await handleSaveCopy(merged, 'Merged');
      setMergeOpen(false);
      toast('PDFs merged', baseName(outPath), 'success');
    } catch (err) {
      showError(err);
    }
  };

  const handleAnnotate = async () => {
    if (!rawBytesRef.current || !annotationText.trim()) return;
    try {
      const updated = await addTextAnnotationToPdf(
        rawBytesRef.current,
        currentPage - 1,
        annotationText.trim(),
      );
      const outPath = await handleSaveCopy(updated, 'Annotated');
      setAnnotateOpen(false);
      setAnnotationText('');
      toast('Annotation saved', baseName(outPath), 'success');
    } catch (err) {
      showError(err);
    }
  };

  const handleFitWidth = async () => {
    if (!pdfDocRef.current || !viewerRef.current) return;
    const page = await pdfDocRef.current.getPage(currentPage);
    const vp = page.getViewport({ scale: 1 });
    setScale(Math.max(0.5, (viewerRef.current.clientWidth - 64) / vp.width));
  };

  const handleFitPage = async () => {
    if (!pdfDocRef.current || !viewerRef.current) return;
    const page = await pdfDocRef.current.getPage(currentPage);
    const vp = page.getViewport({ scale: 1 });
    const sx = (viewerRef.current.clientWidth - 64) / vp.width;
    const sy = (viewerRef.current.clientHeight - 48) / vp.height;
    setScale(Math.max(0.4, Math.min(sx, sy)));
  };

  const otherPdfs = explorerTree.filter(
    (e) => !e.isDirectory && e.fileKind === 'pdf' && e.relativePath !== tab.relativePath,
  );

  return (
    <div className={`flex h-full flex-col bg-bg-primary ${isActive ? '' : 'hidden'}`}>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border bg-bg-secondary px-3 py-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="rounded p-1 text-text-secondary hover:bg-bg-elevated hover:text-text-primary disabled:opacity-30"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="font-mono text-[11px] text-text-primary">
            {currentPage} / {numPages || '–'}
          </span>
          <button
            type="button"
            disabled={currentPage >= numPages}
            onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
            className="rounded p-1 text-text-secondary hover:bg-bg-elevated hover:text-text-primary disabled:opacity-30"
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <span className="mx-1 h-4 w-px bg-border" />

        <button
          type="button"
          onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))))}
          className="rounded p-1 text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
          title="Zoom out"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <span className="font-mono text-[10px] text-text-muted">{Math.round(scale * 100)}%</span>
        <button
          type="button"
          onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))))}
          className="rounded p-1 text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
          title="Zoom in"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void handleFitWidth()}
          title="Fit to width"
          className="rounded p-1 text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
        >
          <MoveHorizontal className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void handleFitPage()}
          title="Fit to page"
          className="rounded p-1 text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
        >
          <Maximize className="h-3.5 w-3.5" />
        </button>

        <span className="mx-1 h-4 w-px bg-border" />

        <div className="flex items-center gap-1 rounded border border-border bg-bg-primary px-2 py-0.5">
          <Search className="h-3 w-3 text-text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handleSearch()}
            placeholder="Search PDF..."
            className="w-28 bg-transparent text-[11px] text-text-primary outline-none placeholder:text-text-muted"
          />
          {searchHits.length > 0 && (
            <span className="font-mono text-[10px] text-text-muted">{searchHits.length}p</span>
          )}
        </div>

        <div className="flex-1" />

        <button
          type="button"
          onClick={() => void handleRotate()}
          className="inline-flex h-7 items-center gap-1 rounded border border-border px-2 text-[11px] text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
        >
          <RotateCw className="h-3 w-3" />
          Rotate
        </button>
        <button
          type="button"
          onClick={() => void handleExtractPage()}
          className="inline-flex h-7 items-center gap-1 rounded border border-border px-2 text-[11px] text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
        >
          Extract Page
        </button>
        <button
          type="button"
          onClick={() => void handleSplit()}
          className="inline-flex h-7 items-center gap-1 rounded border border-border px-2 text-[11px] text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
        >
          <Scissors className="h-3 w-3" />
          Split
        </button>
        <button
          type="button"
          onClick={() => {
            setMergeTargetPath(otherPdfs[0]?.relativePath ?? '');
            setMergeOpen(true);
          }}
          className="inline-flex h-7 items-center gap-1 rounded border border-border px-2 text-[11px] text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
        >
          <Merge className="h-3 w-3" />
          Merge
        </button>
        <button
          type="button"
          onClick={() => setAnnotateOpen(true)}
          className="inline-flex h-7 items-center gap-1 rounded border border-border px-2 text-[11px] text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
        >
          <MessageSquarePlus className="h-3 w-3" />
          Annotate
        </button>
        <button
          type="button"
          onClick={() => {
            if (!rawBytesRef.current) return;
            triggerDownload(
              new Blob([rawBytesRef.current.slice()], { type: 'application/pdf' }),
              baseName(tab.relativePath),
            );
          }}
          className="inline-flex h-7 items-center gap-1 rounded border border-border px-2 text-[11px] text-text-primary hover:bg-bg-elevated"
        >
          <Download className="h-3 w-3" />
          Download
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded p-1 text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
          title="Print"
        >
          <Printer className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Viewer Canvas */}
      <div
        ref={viewerRef}
        className="flex flex-1 flex-col items-center overflow-auto bg-bg-primary p-6"
      >
        {loading ? (
          <div className="my-auto text-xs text-text-muted">Rendering PDF pages…</div>
        ) : errorMsg ? (
          <div className="my-auto max-w-md rounded-lg border border-border bg-bg-card p-6 text-center">
            <h3 className="text-sm font-semibold text-text-primary">Cannot Display PDF</h3>
            <p className="mt-2 text-xs text-text-secondary">{errorMsg}</p>
          </div>
        ) : (
          <div className="offly-print-area rounded border border-border bg-white shadow-xl">
            <canvas ref={canvasRef} />
          </div>
        )}
      </div>

      {/* Bottom copyable text strip */}
      {pageText && (
        <div className="flex h-7 shrink-0 items-center justify-between border-t border-border bg-bg-secondary px-4 text-[11px] text-text-muted">
          <span className="truncate pr-4">Text layer: {pageText.slice(0, 120)}</span>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(pageText);
              toast('Copied text', `Copied page ${currentPage} text layer.`, 'success');
            }}
            className="shrink-0 text-text-primary hover:underline"
          >
            Copy page text
          </button>
        </div>
      )}

      {/* Merge Modal */}
      <Modal
        open={mergeOpen}
        onClose={() => setMergeOpen(false)}
        title="Merge PDFs"
        description="Creates a new merged PDF without overwriting either source file."
        widthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setMergeOpen(false)}
              className="rounded border border-border px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-elevated"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!mergeTargetPath}
              onClick={() => void handleMerge()}
              className="rounded bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg disabled:opacity-40"
            >
              Merge into Copy
            </button>
          </>
        }
      >
        {otherPdfs.length === 0 ? (
          <p className="text-xs text-text-muted">
            No other PDF files exist in this workspace to merge with.
          </p>
        ) : (
          <select
            value={mergeTargetPath}
            onChange={(e) => setMergeTargetPath(e.target.value)}
            className="w-full rounded border border-border bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none"
          >
            {otherPdfs.map((pdf) => (
              <option key={pdf.relativePath} value={pdf.relativePath}>
                {pdf.relativePath}
              </option>
            ))}
          </select>
        )}
      </Modal>

      {/* Annotate Modal */}
      <Modal
        open={annotateOpen}
        onClose={() => setAnnotateOpen(false)}
        title={`Add Note to Page ${currentPage}`}
        description="Stamps a monochrome note onto a new annotated copy of this PDF."
        widthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setAnnotateOpen(false)}
              className="rounded border border-border px-3 py-1.5 text-xs text-text-secondary hover:bg-bg-elevated"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!annotationText.trim()}
              onClick={() => void handleAnnotate()}
              className="rounded bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg disabled:opacity-40"
            >
              Save Annotated Copy
            </button>
          </>
        }
      >
        <input
          type="text"
          autoFocus
          value={annotationText}
          onChange={(e) => setAnnotationText(e.target.value)}
          placeholder="e.g. Reviewed — Approved for Q4"
          className="w-full rounded border border-border bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-text-primary"
        />
      </Modal>
    </div>
  );
}
