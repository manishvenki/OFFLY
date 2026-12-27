import * as XLSX from 'xlsx';

export interface SimpleCellData {
  v?: string | number | boolean | null;
  f?: string;
}

export interface SimpleSheetSnapshot {
  name: string;
  rows: Record<number, Record<number, SimpleCellData>>;
}

export interface OfflyWorkbookData {
  id: string;
  name: string;
  sheets: SimpleSheetSnapshot[];
}

export function createBlankWorkbook(name = 'Workbook'): OfflyWorkbookData {
  return {
    id: `wb-${Date.now()}`,
    name,
    sheets: [
      {
        name: 'Sheet1',
        rows: {},
      },
    ],
  };
}

export function exportWorkbookToXlsxBytes(wbData: OfflyWorkbookData): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const sheet of wbData.sheets) {
    const aoa: Array<Array<string | number | boolean | null>> = [];
    let maxRow = 0;
    let maxCol = 0;
    for (const rKey of Object.keys(sheet.rows)) {
      const r = Number(rKey);
      if (r > maxRow) maxRow = r;
      for (const cKey of Object.keys(sheet.rows[r] ?? {})) {
        const c = Number(cKey);
        if (c > maxCol) maxCol = c;
      }
    }
    for (let r = 0; r <= maxRow; r++) {
      const rowArr: Array<string | number | boolean | null> = [];
      for (let c = 0; c <= maxCol; c++) {
        rowArr.push(sheet.rows[r]?.[c]?.v ?? null);
      }
      aoa.push(rowArr);
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    // Preserve formulas where present
    for (const [rKey, cols] of Object.entries(sheet.rows)) {
      for (const [cKey, cell] of Object.entries(cols)) {
        if (cell.f) {
          const addr = XLSX.utils.encode_cell({ r: Number(rKey), c: Number(cKey) });
          ws[addr] = {
            ...(ws[addr] ?? { t: 'n' }),
            f: cell.f.replace(/^=/, ''),
          };
        }
      }
    }
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31) || 'Sheet1');
  }
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(out);
}

export function exportWorkbookToCsv(wbData: OfflyWorkbookData, sheetIndex = 0): string {
  const sheet = wbData.sheets[sheetIndex] ?? wbData.sheets[0];
  if (!sheet) return '';
  let maxRow = 0;
  let maxCol = 0;
  for (const rKey of Object.keys(sheet.rows)) {
    const r = Number(rKey);
    if (r > maxRow) maxRow = r;
    for (const cKey of Object.keys(sheet.rows[r] ?? {})) {
      const c = Number(cKey);
      if (c > maxCol) maxCol = c;
    }
  }
  const lines: string[] = [];
  for (let r = 0; r <= maxRow; r++) {
    const cells: string[] = [];
    for (let c = 0; c <= maxCol; c++) {
      const raw = sheet.rows[r]?.[c]?.v;
      const str = raw == null ? '' : String(raw);
      cells.push(/[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str);
    }
    lines.push(cells.join(','));
  }
  return lines.join('\r\n');
}

export function importXlsxOrCsvBytes(bytes: Uint8Array, name = 'Workbook'): OfflyWorkbookData {
  const wb = XLSX.read(bytes, { type: 'array', cellFormula: true });
  const sheets: SimpleSheetSnapshot[] = wb.SheetNames.map((sheetName) => {
    const ws = wb.Sheets[sheetName];
    const rows: Record<number, Record<number, SimpleCellData>> = {};
    if (ws && ws['!ref']) {
      const range = XLSX.utils.decode_range(ws['!ref']);
      for (let r = range.s.r; r <= Math.min(range.e.r, 500); r++) {
        for (let c = range.s.c; c <= Math.min(range.e.c, 60); c++) {
          const addr = XLSX.utils.encode_cell({ r, c });
          const cell = ws[addr] as XLSX.CellObject | undefined;
          if (!cell) continue;
          rows[r] ??= {};
          rows[r]![c] = {
            v: (cell.v as string | number | boolean) ?? null,
            f: cell.f ? `=${cell.f}` : undefined,
          };
        }
      }
    }
    return { name: sheetName, rows };
  });
  return {
    id: `wb-${Date.now()}`,
    name,
    sheets: sheets.length > 0 ? sheets : [{ name: 'Sheet1', rows: {} }],
  };
}

/** Converts Univer IWorkbookData snapshot safely to our portable OfflyWorkbookData. */
export function univerSnapshotToOffly(snapshot: Record<string, unknown>, fallbackName: string): OfflyWorkbookData {
  const sheetsObj = (snapshot.sheets ?? {}) as Record<string, Record<string, unknown>>;
  const sheetOrder = (snapshot.sheetOrder as string[] | undefined) ?? Object.keys(sheetsObj);
  const sheets: SimpleSheetSnapshot[] = [];

  for (const sid of sheetOrder) {
    const sh = sheetsObj[sid];
    if (!sh) continue;
    const cellData = (sh.cellData ?? {}) as Record<string, Record<string, Record<string, unknown>>>;
    const rows: Record<number, Record<number, SimpleCellData>> = {};
    for (const [rKey, cols] of Object.entries(cellData)) {
      const r = Number(rKey);
      for (const [cKey, cell] of Object.entries(cols)) {
        const c = Number(cKey);
        if (cell.v !== undefined || cell.f !== undefined) {
          rows[r] ??= {};
          rows[r]![c] = {
            v: (cell.v as string | number | boolean | null) ?? null,
            f: typeof cell.f === 'string' ? cell.f : undefined,
          };
        }
      }
    }
    sheets.push({ name: String(sh.name ?? sid), rows });
  }

  return {
    id: String(snapshot.id ?? `wb-${Date.now()}`),
    name: String(snapshot.name ?? fallbackName),
    sheets: sheets.length > 0 ? sheets : [{ name: 'Sheet1', rows: {} }],
  };
}

/** Converts our portable OfflyWorkbookData to Univer IWorkbookData format. */
export function offlyToUniverSnapshot(wb: OfflyWorkbookData): Record<string, unknown> {
  const sheetOrder: string[] = [];
  const sheets: Record<string, unknown> = {};

  wb.sheets.forEach((sh, idx) => {
    const sid = `sheet-${idx + 1}`;
    sheetOrder.push(sid);
    const cellData: Record<number, Record<number, Record<string, unknown>>> = {};
    for (const [rKey, cols] of Object.entries(sh.rows)) {
      const r = Number(rKey);
      cellData[r] = {};
      for (const [cKey, cell] of Object.entries(cols)) {
        const c = Number(cKey);
        cellData[r]![c] = {
          ...(cell.v !== undefined && cell.v !== null ? { v: cell.v } : {}),
          ...(cell.f ? { f: cell.f.startsWith('=') ? cell.f : `=${cell.f}` } : {}),
        };
      }
    }
    const columnData: Record<number, { w: number }> = {};
    for (const cols of Object.values(sh.rows)) {
      for (const [cKey, cell] of Object.entries(cols)) {
        const c = Number(cKey);
        const len = String(cell.v ?? '').length;
        const needed = Math.min(260, Math.max(92, len * 8 + 26));
        if (!columnData[c] || needed > columnData[c]!.w) {
          columnData[c] = { w: needed };
        }
      }
    }
    sheets[sid] = {
      id: sid,
      name: sh.name,
      rowCount: 100,
      columnCount: 26,
      columnData,
      cellData,
    };
  });

  return {
    id: wb.id,
    name: wb.name,
    appVersion: '1.0.0',
    locale: 'enUS',
    styles: {},
    sheetOrder,
    sheets,
  };
}
