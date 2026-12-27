import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FileUp, Plus, Save, Trash2 } from 'lucide-react';
import { UniverSheetsCorePreset } from '@univerjs/preset-sheets-core';
import UniverPresetSheetsCoreEnUS from '@univerjs/preset-sheets-core/locales/en-US';
import { createUniver, LocaleType, mergeLocales } from '@univerjs/presets';
import '@univerjs/preset-sheets-core/lib/index.css';
import { backend } from '@/lib/backend';
import { base64ToBytes, baseName, triggerDownload } from '@/lib/utils';
import {
  createBlankWorkbook,
  exportWorkbookToCsv,
  exportWorkbookToXlsxBytes,
  importXlsxOrCsvBytes,
  offlyToUniverSnapshot,
  univerSnapshotToOffly,
  type OfflyWorkbookData,
} from '@/lib/xlsxCodec';
import { useOffly } from '@/store/useOfflyStore';
import type { DocumentTab } from '@/types/offly';

interface SheetsStudioProps {
  tab: DocumentTab;
  isActive: boolean;
}

export function SheetsStudio({ tab, isActive }: SheetsStudioProps) {
  const { updateTabState, showError, toast, saveTriggerCounter } = useOffly();

  const hostRef = useRef<HTMLDivElement>(null);
  const univerRef = useRef<{ dispose: () => void } | null>(null);
  const workbookApiRef = useRef<unknown>(null);
  const hashRef = useRef<string | null>(null);
  const lastSavedTrigger = useRef(saveTriggerCounter);
  const importInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [fallbackMode, setFallbackMode] = useState(false);
  const [workbookData, setWorkbookData] = useState<OfflyWorkbookData>(() =>
    createBlankWorkbook(baseName(tab.relativePath)),
  );
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const [formulaBar, setFormulaBar] = useState('');

  // Load file from workspace
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const lower = tab.relativePath.toLowerCase();
        let wb: OfflyWorkbookData;
        if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
          const file = await backend.readBinaryFile(tab.relativePath);
          hashRef.current = file.contentHash;
          wb = importXlsxOrCsvBytes(
            base64ToBytes(file.content),
            baseName(tab.relativePath).replace(/\.[^.]+$/, ''),
          );
        } else if (lower.endsWith('.csv')) {
          const file = await backend.readTextFile(tab.relativePath);
          hashRef.current = file.contentHash;
          wb = importXlsxOrCsvBytes(
            new TextEncoder().encode(file.content),
            baseName(tab.relativePath).replace(/\.csv$/i, ''),
          );
        } else {
          const file = await backend.readTextFile(tab.relativePath);
          hashRef.current = file.contentHash;
          wb = JSON.parse(file.content) as OfflyWorkbookData;
        }
        if (!cancelled) {
          setWorkbookData(wb);
          updateTabState(tab.id, {
            dirty: false,
            saveStatus: 'saved',
            contentHash: hashRef.current,
            meta: { sheetCount: wb.sheets.length },
          });
        }
      } catch (err) {
        if (!cancelled) {
          showError(err);
          setWorkbookData(createBlankWorkbook(baseName(tab.relativePath)));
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

  // Mount Univer canvas engine safely (React 19 StrictMode pattern)
  useEffect(() => {
    if (loading || fallbackMode) return;
    const host = hostRef.current;
    if (!host) return;

    const container = document.createElement('div');
    container.style.height = '100%';
    container.style.width = '100%';
    host.append(container);

    let disposed = false;
    try {
      const { univer, univerAPI } = createUniver({
        locale: LocaleType.EN_US,
        locales: {
          [LocaleType.EN_US]: mergeLocales(UniverPresetSheetsCoreEnUS),
        },
        presets: [
          UniverSheetsCorePreset({
            container,
          }),
        ],
      });
      univerRef.current = univer;
      const snapshot = offlyToUniverSnapshot(workbookData);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const wbInstance = (univerAPI as any).createWorkbook(snapshot);
      workbookApiRef.current = wbInstance;
    } catch (err) {
      console.warn('Univer mount fallback:', err);
      if (!disposed) setFallbackMode(true);
    }

    return () => {
      disposed = true;
      queueMicrotask(() => {
        try {
          univerRef.current?.dispose();
        } catch {
          // ignore disposal edge cases
        }
        univerRef.current = null;
        workbookApiRef.current = null;
        container.remove();
      });
    };
    // Mount once after file load completes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, fallbackMode, tab.relativePath]);

  const getCurrentWorkbook = useCallback((): OfflyWorkbookData => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const wbApi = workbookApiRef.current as any;
      if (wbApi && typeof wbApi.save === 'function') {
        const snap = wbApi.save() as Record<string, unknown>;
        return univerSnapshotToOffly(snap, workbookData.name);
      }
    } catch {
      // fallback to local state
    }
    return workbookData;
  }, [workbookData]);

  const saveWorkbook = useCallback(async () => {
    updateTabState(tab.id, { saveStatus: 'saving' });
    try {
      const current = getCurrentWorkbook();
      const lower = tab.relativePath.toLowerCase();
      if (lower.endsWith('.csv')) {
        const csv = exportWorkbookToCsv(current);
        const res = await backend.writeTextFileAtomic(tab.relativePath, csv, hashRef.current);
        hashRef.current = res.contentHash;
      } else if (lower.endsWith('.xlsx')) {
        const bytes = exportWorkbookToXlsxBytes(current);
        const { bytesToBase64 } = await import('@/lib/utils');
        const res = await backend.writeBinaryFileAtomic(
          tab.relativePath,
          bytesToBase64(bytes),
          hashRef.current,
        );
        hashRef.current = res.contentHash;
      } else {
        const res = await backend.writeTextFileAtomic(
          tab.relativePath,
          JSON.stringify(current, null, 2),
          hashRef.current,
        );
        hashRef.current = res.contentHash;
      }
      setWorkbookData(current);
      updateTabState(tab.id, {
        dirty: false,
        saveStatus: 'saved',
        contentHash: hashRef.current,
        meta: { sheetCount: current.sheets.length },
      });
      toast('Workbook saved', baseName(tab.relativePath), 'success');
    } catch (err) {
      updateTabState(tab.id, { saveStatus: 'failed' });
      showError(err);
    }
  }, [getCurrentWorkbook, showError, tab.id, tab.relativePath, toast, updateTabState]);

  useEffect(() => {
    if (isActive && saveTriggerCounter !== lastSavedTrigger.current) {
      lastSavedTrigger.current = saveTriggerCounter;
      void saveWorkbook();
    }
  }, [isActive, saveTriggerCounter, saveWorkbook]);

  const handleExportXlsx = () => {
    try {
      const current = getCurrentWorkbook();
      const bytes = exportWorkbookToXlsxBytes(current);
      const name = baseName(tab.relativePath).replace(/\.[^.]+$/, '');
      triggerDownload(
        new Blob([bytes.slice()], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        `${name}.xlsx`,
      );
      toast('XLSX exported', `${name}.xlsx saved.`, 'success');
    } catch (err) {
      showError(err);
    }
  };

  const handleExportCsv = () => {
    try {
      const current = getCurrentWorkbook();
      const csv = exportWorkbookToCsv(current);
      const name = baseName(tab.relativePath).replace(/\.[^.]+$/, '');
      triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${name}.csv`);
      toast('CSV exported', `${name}.csv saved.`, 'success');
    } catch (err) {
      showError(err);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const imported = importXlsxOrCsvBytes(bytes, file.name.replace(/\.[^.]+$/, ''));
      setWorkbookData(imported);
      // Force Univer remount with imported data
      setFallbackMode(true);
      setTimeout(() => setFallbackMode(false), 50);
      updateTabState(tab.id, {
        dirty: true,
        saveStatus: 'editing',
        meta: { sheetCount: imported.sheets.length },
      });
      toast('Spreadsheet imported', `${file.name} (${imported.sheets.length} sheet(s))`, 'success');
    } catch (err) {
      showError(err);
    } finally {
      e.target.value = '';
    }
  };

  // Fallback grid helpers (used only if WebGL/Canvas Univer cannot initialize in constrained env)
  const activeSheet = workbookData.sheets[activeSheetIdx] ?? workbookData.sheets[0];
  const updateFallbackCell = (r: number, c: number, raw: string) => {
    setWorkbookData((prev) => {
      const next = structuredClone(prev);
      const sh = next.sheets[activeSheetIdx];
      if (!sh) return prev;
      sh.rows[r] ??= {};
      const num = Number(raw);
      sh.rows[r]![c] = raw.startsWith('=')
        ? { f: raw, v: raw }
        : { v: raw !== '' && !Number.isNaN(num) ? num : raw };
      return next;
    });
    updateTabState(tab.id, { dirty: true, saveStatus: 'editing' });
  };

  return (
    <div className={`flex h-full flex-col bg-bg-primary ${isActive ? '' : 'hidden'}`}>
      {/* Sheets Studio Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-bg-secondary px-3 py-1.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void saveWorkbook()}
            className="inline-flex h-7 items-center gap-1.5 rounded bg-accent px-2.5 text-[11px] font-medium text-accent-fg hover:opacity-90"
          >
            <Save className="h-3 w-3" />
            Save
          </button>
          <span className="font-mono text-[11px] text-text-muted">
            {baseName(tab.relativePath)}
          </span>
          <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
            Univer · Apache-2.0
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            ref={importInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => void handleImportFile(e)}
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex h-7 items-center gap-1 rounded border border-border px-2 text-[11px] text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
          >
            <FileUp className="h-3 w-3" />
            Import XLSX/CSV
          </button>
          <button
            type="button"
            onClick={handleExportXlsx}
            className="inline-flex h-7 items-center gap-1 rounded border border-border px-2 text-[11px] text-text-primary hover:bg-bg-elevated"
          >
            <Download className="h-3 w-3" />
            XLSX
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-7 items-center gap-1 rounded border border-border px-2 text-[11px] text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
          >
            CSV
          </button>
        </div>
      </div>

      {/* Editor Surface */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {loading ? (
          <div className="flex h-full items-center justify-center text-xs text-text-muted">
            Loading workbook…
          </div>
        ) : fallbackMode && activeSheet ? (
          <div className="flex h-full flex-col">
            <div className="flex items-center gap-2 border-b border-border bg-bg-card px-3 py-1.5 font-mono text-xs">
              <span className="text-text-muted">
                {String.fromCharCode(65 + selectedCell.c)}
                {selectedCell.r + 1}
              </span>
              <input
                type="text"
                value={formulaBar}
                onChange={(e) => {
                  setFormulaBar(e.target.value);
                  updateFallbackCell(selectedCell.r, selectedCell.c, e.target.value);
                }}
                placeholder="Enter value or formula (=SUM(B2:B5))"
                className="flex-1 rounded border border-border bg-bg-primary px-2 py-0.5 text-text-primary outline-none"
              />
            </div>
            <div className="flex-1 overflow-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr>
                    <th className="sticky top-0 left-0 z-10 w-10 border border-border bg-bg-secondary p-1 font-mono text-[10px] text-text-muted">
                      #
                    </th>
                    {Array.from({ length: 12 }, (_, c) => (
                      <th
                        key={c}
                        className="sticky top-0 border border-border bg-bg-secondary px-2 py-1 font-mono text-[10px] text-text-muted"
                      >
                        {String.fromCharCode(65 + c)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: 30 }, (_, r) => (
                    <tr key={r}>
                      <td className="border border-border bg-bg-secondary px-1 text-center font-mono text-[10px] text-text-muted">
                        {r + 1}
                      </td>
                      {Array.from({ length: 12 }, (_, c) => {
                        const cell = activeSheet.rows[r]?.[c];
                        const display = cell?.f ?? (cell?.v != null ? String(cell.v) : '');
                        return (
                          <td key={c} className="border border-border p-0">
                            <input
                              type="text"
                              value={display}
                              onFocus={() => {
                                setSelectedCell({ r, c });
                                setFormulaBar(display);
                              }}
                              onChange={(e) => {
                                setFormulaBar(e.target.value);
                                updateFallbackCell(r, c, e.target.value);
                              }}
                              className="w-full min-w-[92px] bg-bg-primary px-2 py-1 text-text-primary outline-none focus:bg-bg-elevated"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center gap-1 border-t border-border bg-bg-secondary px-2 py-1">
              {workbookData.sheets.map((sh, i) => (
                <button
                  key={sh.name + i}
                  type="button"
                  onClick={() => setActiveSheetIdx(i)}
                  className={`rounded px-2.5 py-0.5 text-[11px] ${
                    i === activeSheetIdx
                      ? 'bg-accent text-accent-fg'
                      : 'text-text-secondary hover:bg-bg-elevated'
                  }`}
                >
                  {sh.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  setWorkbookData((prev) => ({
                    ...prev,
                    sheets: [
                      ...prev.sheets,
                      { name: `Sheet${prev.sheets.length + 1}`, rows: {} },
                    ],
                  }))
                }
                className="rounded p-1 text-text-muted hover:text-text-primary"
                title="Add sheet"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              {workbookData.sheets.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setWorkbookData((prev) => ({
                      ...prev,
                      sheets: prev.sheets.filter((_, idx) => idx !== activeSheetIdx),
                    }));
                    setActiveSheetIdx(0);
                  }}
                  className="rounded p-1 text-text-muted hover:text-text-primary"
                  title="Remove active sheet"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div ref={hostRef} className="h-full w-full bg-white text-black" />
        )}
      </div>
    </div>
  );
}
