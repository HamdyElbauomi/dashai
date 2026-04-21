// src/app/(dashboard)/upload/page.tsx
'use client';

import { useState, useRef, useCallback } from 'react';
import {
  Upload, FileSpreadsheet, CheckCircle, AlertCircle, X,
  ArrowRight, Database, Trash2, Eye
} from 'lucide-react';
import { cn, formatFileSize } from '@/lib/utils';
import { Spinner, ErrorBanner, SuccessBanner, Badge, Modal } from '@/components/ui';
import { useEffect } from 'react';
import type { Dataset } from '@/types';

type UploadStep = 'upload' | 'preview' | 'done';

interface ParsedPreview {
  headers: string[];
  preview: Record<string, unknown>[];
  rowCount: number;
  detectedType: string;
}

const DATASET_TYPE_OPTIONS = [
  { value: 'INVENTORY', label: 'Inventory / Products' },
  { value: 'SALES',     label: 'Sales' },
  { value: 'CUSTOMERS', label: 'Customers' },
  { value: 'MARKETING', label: 'Marketing' },
  { value: 'CUSTOM',    label: 'Custom / Other' },
];

export default function UploadPage() {
  const [step, setStep] = useState<UploadStep>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ParsedPreview | null>(null);
  const [datasetName, setDatasetName] = useState('');
  const [datasetType, setDatasetType] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [viewDataset, setViewDataset] = useState<Dataset | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadDatasets();
  }, []);

  const loadDatasets = async () => {
    try {
      const res = await fetch('/api/datasets');
      const json = await res.json();
      if (json.data) setDatasets(json.data);
    } catch {}
  };

  // ── Client-side preview parse ──────────────────────────────────────────────

  const parseFileLocally = async (f: File): Promise<ParsedPreview | null> => {
    setIsParsing(true);
    try {
      const ext = f.name.split('.').pop()?.toLowerCase();
      let rows: Record<string, unknown>[] = [];

      if (ext === 'csv') {
        const text = await f.text();
        const { default: Papa } = await import('papaparse');
        const result = Papa.parse<Record<string, unknown>>(text, {
          header: true, skipEmptyLines: true, dynamicTyping: true,
          transformHeader: (h: string) => h.trim(),
        });
        rows = result.data;
      } else {
        // Excel — send to server for parsing preview
        const fd = new FormData();
        fd.append('file', f);
        const res = await fetch('/api/datasets/preview', { method: 'POST', body: fd });
        const json = await res.json();
        rows = json.data?.rows ?? [];
      }

      if (rows.length === 0) throw new Error('No data rows found in file');
      const headers = Object.keys(rows[0]);

      // Auto-detect type
      const h = headers.map((x) => x.toLowerCase());
      let detectedType = 'CUSTOM';
      if (h.some((x) => ['stock', 'inventory', 'current_stock', 'lead_time'].some((k) => x.includes(k)))) detectedType = 'INVENTORY';
      else if (h.some((x) => ['revenue', 'sales', 'orders'].some((k) => x.includes(k)))) detectedType = 'SALES';
      else if (h.some((x) => ['customer', 'churn', 'ltv'].some((k) => x.includes(k)))) detectedType = 'CUSTOMERS';
      else if (h.some((x) => ['campaign', 'impressions', 'clicks'].some((k) => x.includes(k)))) detectedType = 'MARKETING';

      return { headers, preview: rows.slice(0, 5), rowCount: rows.length, detectedType };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse file');
      return null;
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileSelect = async (f: File) => {
    const maxSize = 10 * 1024 * 1024;
    if (f.size > maxSize) { setError('File too large. Max 10MB.'); return; }
    const ext = f.name.split('.').pop()?.toLowerCase();
    if (!['csv', 'xlsx', 'xls'].includes(ext ?? '')) {
      setError('Unsupported file type. Use CSV or Excel (.xlsx/.xls).'); return;
    }
    setError(null);
    setFile(f);
    setDatasetName(f.name.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' '));
    const p = await parseFileLocally(f);
    if (p) {
      setPreview(p);
      setDatasetType(p.detectedType);
      setStep('preview');
    }
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFileSelect(f);
  }, []);

  const handleUpload = async () => {
    if (!file || !preview) return;
    setIsUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('name', datasetName);
      fd.append('type', datasetType);
      const res = await fetch('/api/datasets', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Upload failed');
      setSuccess(`Successfully imported ${preview.rowCount.toLocaleString()} rows!`);
      setStep('done');
      loadDatasets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  const reset = () => {
    setStep('upload'); setFile(null); setPreview(null);
    setDatasetName(''); setDatasetType(''); setError(null); setSuccess(null);
  };

  const deleteDataset = async (id: string) => {
    if (!confirm('Delete this dataset? This cannot be undone.')) return;
    await fetch(`/api/datasets/${id}`, { method: 'DELETE' });
    loadDatasets();
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="section-header">
        <div>
          <h1 className="section-title">Data Upload</h1>
          <p className="section-sub">Import CSV or Excel files to power your dashboards and demand planning</p>
        </div>
      </div>

      {/* Upload area */}
      {step === 'upload' && (
        <div className="animate-fade-in">
          <div
            className={cn('upload-zone', isDragging && 'drag-over')}
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            {isParsing ? (
              <div className="flex flex-col items-center gap-3">
                <Spinner size="lg" />
                <p className="text-sm text-muted-foreground">Parsing file…</p>
              </div>
            ) : (
              <>
                <Upload className="w-10 h-10 text-muted-foreground mx-auto mb-4 opacity-50" />
                <p className="text-sm font-semibold text-foreground mb-1">
                  Drop your file here, or click to browse
                </p>
                <p className="text-xs text-muted-foreground">CSV, Excel (.xlsx, .xls) · Max 10MB</p>
                <div className="flex gap-2 justify-center mt-4">
                  <Badge variant="blue">CSV</Badge>
                  <Badge variant="blue">XLSX</Badge>
                  <Badge variant="blue">XLS</Badge>
                </div>
              </>
            )}
          </div>
          <input ref={fileInputRef} type="file" accept=".csv,.xlsx,.xls" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileSelect(f); }} />

          {error && <div className="mt-4"><ErrorBanner message={error} onDismiss={() => setError(null)} /></div>}

          {/* Sample format hint */}
          <div className="mt-5 card-sm">
            <p className="text-xs font-semibold text-foreground mb-2">Expected column names for demand planning:</p>
            <div className="font-mono text-xs text-muted-foreground space-y-1">
              <p><span className="text-blue-400">product_name</span>, <span className="text-blue-400">current_stock</span>, <span className="text-blue-400">monthly_sales</span>, <span className="text-blue-400">lead_time_days</span></p>
              <p className="text-muted-foreground/60">Optional: safety_stock_pct</p>
            </div>
          </div>
        </div>
      )}

      {/* Preview step */}
      {step === 'preview' && preview && (
        <div className="animate-slide-up space-y-5">
          {/* File info */}
          <div className="card-sm flex items-center gap-4">
            <div className="w-10 h-10 bg-blue-600/20 border border-blue-500/30 rounded-lg flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5 text-blue-400" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">{file?.name}</p>
              <p className="text-xs text-muted-foreground">
                {preview.rowCount.toLocaleString()} rows · {preview.headers.length} columns · {formatFileSize(file?.size ?? 0)}
              </p>
            </div>
            <button onClick={reset} className="btn-ghost p-1"><X className="w-4 h-4" /></button>
          </div>

          {/* Config */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Dataset Name</label>
              <input value={datasetName} onChange={(e) => setDatasetName(e.target.value)}
                className="input" placeholder="My Dataset" />
            </div>
            <div>
              <label className="label">Dataset Type</label>
              <select value={datasetType} onChange={(e) => setDatasetType(e.target.value)} className="input">
                {DATASET_TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value} className="bg-card">{o.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Data preview table */}
          <div>
            <p className="text-xs font-semibold text-muted-foreground mb-2">
              Preview (first 5 rows)
            </p>
            <div className="card overflow-x-auto p-0">
              <table className="data-table">
                <thead>
                  <tr>{preview.headers.map((h) => <th key={h}>{h}</th>)}</tr>
                </thead>
                <tbody>
                  {preview.preview.map((row, i) => (
                    <tr key={i}>
                      {preview.headers.map((h) => (
                        <td key={h} className="font-mono text-xs">{String(row[h] ?? '—')}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

          {/* Actions */}
          <div className="flex gap-3">
            <button onClick={reset} className="btn-secondary">← Back</button>
            <button onClick={handleUpload} disabled={isUploading || !datasetName} className="btn-primary flex-1 justify-center">
              {isUploading ? <><Spinner size="sm" /> Importing…</> : <><ArrowRight className="w-4 h-4" /> Import {preview.rowCount.toLocaleString()} rows</>}
            </button>
          </div>
        </div>
      )}

      {/* Done */}
      {step === 'done' && success && (
        <div className="animate-slide-up space-y-4">
          <SuccessBanner message={success} />
          <div className="flex gap-3">
            <button onClick={reset} className="btn-secondary">Upload another file</button>
            <a href="/demand" className="btn-primary">Run Demand Planning →</a>
            <a href="/builder" className="btn-secondary">Build Dashboard →</a>
          </div>
        </div>
      )}

      {/* Existing datasets */}
      {datasets.length > 0 && (
        <div className="mt-10">
          <h2 className="text-sm font-semibold text-foreground mb-3">
            Imported Datasets ({datasets.length})
          </h2>
          <div className="space-y-2">
            {datasets.map((ds) => (
              <div key={ds.id} className="card-sm flex items-center gap-4">
                <Database className="w-4 h-4 text-blue-400 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{ds.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {ds.type} · {ds.rowCount.toLocaleString()} rows · {ds.fileName}
                  </p>
                </div>
                <Badge variant={ds.type === 'INVENTORY' ? 'green' : ds.type === 'SALES' ? 'blue' : 'default'}>
                  {ds.type}
                </Badge>
                <div className="flex gap-1">
                  <button onClick={() => setViewDataset(ds)} className="btn-ghost p-1" title="View">
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => deleteDataset(ds.id)} className="btn-ghost p-1 hover:text-red-400" title="Delete">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Dataset viewer modal */}
      {viewDataset && (
        <Modal open title={viewDataset.name} onClose={() => setViewDataset(null)} maxWidth="max-w-3xl">
          <DatasetViewer datasetId={viewDataset.id} columns={(viewDataset.columns as Array<{name:string}>).map(c=>c.name)} />
        </Modal>
      )}
    </div>
  );
}

// ─── Dataset Viewer ───────────────────────────────────────────────────────────

function DatasetViewer({ datasetId, columns }: { datasetId: string; columns: string[] }) {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/datasets/${datasetId}?pageSize=20`)
      .then((r) => r.json())
      .then((j) => { setRows(j.data?.rows ?? []); setLoading(false); });
  }, [datasetId]);

  if (loading) return <div className="flex justify-center py-8"><Spinner /></div>;

  return (
    <div className="overflow-x-auto max-h-80 overflow-y-auto">
      <table className="data-table">
        <thead>
          <tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {columns.map((c) => <td key={c} className="font-mono text-xs">{String(row[c] ?? '—')}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
