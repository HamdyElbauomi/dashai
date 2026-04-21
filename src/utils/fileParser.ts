// src/utils/fileParser.ts
// CSV and Excel file parsing utilities (runs on the server)

import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { ParsedFile, ColumnDef } from '@/types';

// ─── CSV PARSER ───────────────────────────────────────────────────────────────

export function parseCSV(content: string): ParsedFile {
  const result = Papa.parse<Record<string, unknown>>(content, {
    header: true,
    skipEmptyLines: true,
    dynamicTyping: true, // Auto-convert numbers and booleans
    transformHeader: (h) => h.trim(),
  });

  if (result.errors.length > 0) {
    const fatal = result.errors.filter((e) => e.type === 'Delimiter' || e.type === 'FieldMismatch');
    if (fatal.length > 0) {
      throw new Error(`CSV parse error: ${fatal[0].message}`);
    }
  }

  const headers = result.meta.fields ?? [];
  const rows = result.data as Record<string, unknown>[];

  return {
    headers,
    rows,
    rowCount: rows.length,
    preview: rows.slice(0, 5),
  };
}

// ─── EXCEL PARSER ─────────────────────────────────────────────────────────────

export function parseExcel(buffer: Buffer): ParsedFile {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];

  // Convert sheet to array of objects
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: null,
    raw: false, // Use formatted strings for consistency
  });

  // XLSX returns typed numbers after parsing, so re-apply dynamic typing
  const typedRows = rows.map((row) => {
    const typed: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      const key = String(k).trim();
      typed[key] = tryConvert(v);
    }
    return typed;
  });

  const headers = typedRows.length > 0 ? Object.keys(typedRows[0]) : [];

  return {
    headers,
    rows: typedRows,
    rowCount: typedRows.length,
    preview: typedRows.slice(0, 5),
  };
}

// ─── COLUMN INFERENCE ─────────────────────────────────────────────────────────

/**
 * Infer column types and build ColumnDef[] from parsed rows.
 */
export function inferColumns(headers: string[], rows: Record<string, unknown>[]): ColumnDef[] {
  return headers.map((header) => {
    const samples = rows.slice(0, 20).map((r) => r[header]).filter((v) => v != null);
    const type = inferType(samples);
    const sample = samples[0] ?? null;

    return {
      name: header,
      originalName: header,
      type,
      sample: sample as string | number | boolean | null,
    };
  });
}

function inferType(samples: unknown[]): ColumnDef['type'] {
  if (samples.length === 0) return 'string';

  const numericCount = samples.filter((v) => typeof v === 'number' || !isNaN(Number(v))).length;
  if (numericCount / samples.length > 0.8) return 'number';

  const dateCount = samples.filter((v) => {
    if (typeof v !== 'string') return false;
    return !isNaN(Date.parse(v));
  }).length;
  if (dateCount / samples.length > 0.7) return 'date';

  const boolCount = samples.filter(
    (v) => v === true || v === false || v === 'true' || v === 'false'
  ).length;
  if (boolCount / samples.length > 0.8) return 'boolean';

  return 'string';
}

// ─── DATASET TYPE DETECTION ───────────────────────────────────────────────────

/**
 * Heuristically detect dataset type from column names.
 */
export function detectDatasetType(headers: string[]): string {
  const h = headers.map((h) => h.toLowerCase());

  const hasInventory = h.some((h) =>
    ['stock', 'inventory', 'quantity', 'current_stock', 'lead_time'].some((k) => h.includes(k))
  );
  if (hasInventory) return 'INVENTORY';

  const hasSales = h.some((h) =>
    ['revenue', 'sales', 'orders', 'deals', 'amount'].some((k) => h.includes(k))
  );
  if (hasSales) return 'SALES';

  const hasCustomers = h.some((h) =>
    ['customer', 'client', 'churn', 'ltv', 'nps', 'user_id'].some((k) => h.includes(k))
  );
  if (hasCustomers) return 'CUSTOMERS';

  const hasMarketing = h.some((h) =>
    ['campaign', 'impressions', 'clicks', 'cac', 'roas', 'channel'].some((k) => h.includes(k))
  );
  if (hasMarketing) return 'MARKETING';

  return 'CUSTOM';
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function tryConvert(v: unknown): unknown {
  if (v === null || v === undefined || v === '') return v;
  if (typeof v === 'number') return v;

  const str = String(v).trim();
  const num = Number(str.replace(/,/g, ''));
  if (!isNaN(num) && str !== '') return num;

  return str;
}
