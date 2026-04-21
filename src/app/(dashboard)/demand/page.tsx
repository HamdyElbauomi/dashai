// src/app/(dashboard)/demand/page.tsx
'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Upload, TrendingDown, AlertTriangle, CheckCircle, Search,
  ArrowUpDown, RefreshCw, Download, ChevronDown, Filter, Sparkles
} from 'lucide-react';
import { cn, formatNumber } from '@/lib/utils';
import { Spinner, ErrorBanner, Badge, EmptyState, Tabs } from '@/components/ui';
import type { InventoryItem, StockStatus } from '@/types';

interface DemandPlan {
  id: string;
  name: string;
  createdAt: string;
  _count?: { items: number };
}

interface Summary {
  total: number;
  critical: number;
  warning: number;
  safe: number;
}

type SortField = 'productName' | 'currentStock' | 'monthlySales' | 'reorderPoint' | 'dailySales';

const STATUS_TABS = [
  { id: 'ALL',      label: 'All' },
  { id: 'CRITICAL', label: 'Critical' },
  { id: 'WARNING',  label: 'Warning' },
  { id: 'SAFE',     label: 'Safe' },
];

const AI_INSIGHTS = [
  (s: Summary) => s.critical > 0
    ? `⚠ ${s.critical} product${s.critical > 1 ? 's' : ''} at stockout risk — immediate reorder required.`
    : '✓ No critical stockout risks detected.',
  (s: Summary) => `📊 ${s.safe} of ${s.total} products are well-stocked. Focus reorder budget on critical items first.`,
  () => '💡 Tip: Set safety stock at 15-20% of demand during lead time to absorb demand spikes.',
];

export default function DemandPage() {
  const [plans, setPlans] = useState<DemandPlan[]>([]);
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [summary, setSummary] = useState<Summary>({ total: 0, critical: 0, warning: 0, safe: 0 });
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState<SortField>('reorderPoint');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { loadPlans(); }, []);

  useEffect(() => {
    if (activePlanId) loadItems();
  }, [activePlanId, statusFilter, sortField, sortDir]);

  const loadPlans = async () => {
    try {
      const res = await fetch('/api/demand');
      const json = await res.json();
      const p: DemandPlan[] = json.data ?? [];
      setPlans(p);
      if (p.length > 0 && !activePlanId) setActivePlanId(p[0].id);
    } catch {}
  };

  const loadItems = useCallback(async () => {
    if (!activePlanId) return;
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        status: statusFilter,
        sortBy: sortField,
        sortDir,
        search,
      });
      const res = await fetch(`/api/demand/${activePlanId}?${params}`);
      const json = await res.json();
      if (json.data) {
        setItems(json.data.items ?? []);
        setSummary(json.data.summary ?? { total: 0, critical: 0, warning: 0, safe: 0 });
      }
    } catch {
      setError('Failed to load inventory');
    } finally {
      setIsLoading(false);
    }
  }, [activePlanId, statusFilter, sortField, sortDir, search]);

  // Debounced search
  useEffect(() => {
    const t = setTimeout(() => { if (activePlanId) loadItems(); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const handleFileUpload = async (file: File) => {
    if (!file) return;
    setIsUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('name', file.name.replace(/\.[^.]+$/, ''));
      const res = await fetch('/api/demand', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Upload failed');
      setActivePlanId(json.data.planId);
      await loadPlans();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) setsSortDir((d) => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('desc'); }
  };

  const exportCSV = () => {
    if (!items.length) return;
    const headers = ['Product Name','Current Stock','Monthly Sales','Daily Sales','Lead Time','Demand','Safety Stock','Reorder Point','Status'];
    const rows = items.map((i) => [
      i.productName, i.currentStock, i.monthlySales,
      i.dailySales.toFixed(1), i.leadTimeDays,
      i.demandLeadTime.toFixed(1), i.safetyStock.toFixed(1),
      i.reorderPoint.toFixed(1), i.status
    ]);
    const csv = [headers, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'demand_plan.csv'; a.click();
  };

  const setsSortDir = (fn: (d: 'asc' | 'desc') => 'asc' | 'desc') => setSortDir(fn);

  const tabsWithCount = STATUS_TABS.map((t) => ({
    ...t,
    count: t.id === 'ALL' ? summary.total
      : t.id === 'CRITICAL' ? summary.critical
      : t.id === 'WARNING' ? summary.warning
      : summary.safe,
  }));

  return (
    <div className="p-6 flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="section-header flex-shrink-0">
        <div>
          <h1 className="section-title">Demand Planning</h1>
          <p className="section-sub">
            Auto-calculated reorder points for every product · Upload CSV to analyze
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={exportCSV} className="btn-secondary text-xs gap-1.5">
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button onClick={() => fileInputRef.current?.click()} disabled={isUploading}
            className="btn-primary text-xs gap-1.5">
            {isUploading ? <Spinner size="sm" /> : <Upload className="w-3.5 h-3.5" />}
            {isUploading ? 'Importing…' : 'Import Inventory'}
          </button>
          <input ref={fileInputRef} type="file" accept=".csv,.xlsx,.xls" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileUpload(f); }} />
        </div>
      </div>

      {error && <div className="mb-4 flex-shrink-0"><ErrorBanner message={error} onDismiss={() => setError(null)} /></div>}

      {/* Plan selector */}
      {plans.length > 1 && (
        <div className="flex gap-2 mb-4 flex-shrink-0 overflow-x-auto pb-1">
          {plans.map((p) => (
            <button key={p.id} onClick={() => setActivePlanId(p.id)}
              className={cn('px-3 py-1.5 rounded-lg text-xs border whitespace-nowrap transition-colors',
                activePlanId === p.id
                  ? 'border-blue-500 bg-[rgba(59,130,246,0.12)] text-blue-300'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground')}>
              {p.name}
            </button>
          ))}
        </div>
      )}

      {/* Empty state */}
      {plans.length === 0 && !isUploading && (
        <EmptyState
          icon={<TrendingDown className="w-12 h-12" />}
          title="No demand plans yet"
          description="Upload a CSV or Excel file with product inventory data to get started."
          action={
            <button onClick={() => fileInputRef.current?.click()} className="btn-primary gap-2">
              <Upload className="w-4 h-4" /> Upload Inventory File
            </button>
          }
        />
      )}

      {activePlanId && (
        <>
          {/* Summary metrics */}
          <div className="grid grid-cols-4 gap-3 mb-4 flex-shrink-0">
            <MetricCard label="Total Products" value={summary.total} color="default" />
            <MetricCard label="Critical" value={summary.critical} color="red"
              icon={<AlertTriangle className="w-4 h-4 text-red-400" />} />
            <MetricCard label="Warning" value={summary.warning} color="amber" />
            <MetricCard label="Safe" value={summary.safe} color="green"
              icon={<CheckCircle className="w-4 h-4 text-green-400" />} />
          </div>

          {/* Critical alert banner */}
          {summary.critical > 0 && (
            <div className="alert-critical mb-4 flex-shrink-0 animate-fade-in">
              <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <span className="text-red-400 font-semibold">
                  {summary.critical} product{summary.critical > 1 ? 's' : ''} need immediate reorder.
                </span>
                <span className="text-red-300/70 ml-2 text-xs">
                  These items are at or below their reorder point.
                </span>
              </div>
            </div>
          )}

          {/* AI insights */}
          <div className="mb-4 card-sm flex-shrink-0">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles className="w-3.5 h-3.5 text-blue-400" />
              <p className="text-xs font-semibold text-blue-400">AI Insights</p>
            </div>
            <div className="space-y-1">
              {AI_INSIGHTS.map((fn, i) => (
                <p key={i} className="text-xs text-muted-foreground">{fn(summary)}</p>
              ))}
            </div>
          </div>

          {/* Filters row */}
          <div className="flex items-center gap-3 mb-3 flex-shrink-0">
            <Tabs tabs={tabsWithCount} active={statusFilter} onChange={setStatusFilter} />
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input pl-8 text-xs h-8"
                placeholder="Search products…"
              />
            </div>
            <button onClick={loadItems} className="btn-ghost p-2" title="Refresh">
              <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
            </button>
          </div>

          {/* Table */}
          <div className="flex-1 overflow-auto card p-0 min-h-0">
            {isLoading ? (
              <div className="flex items-center justify-center py-16">
                <Spinner />
              </div>
            ) : items.length === 0 ? (
              <EmptyState title="No products match your filter" description="Try changing the status filter or search term." />
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <SortHeader label="Product Name" field="productName" current={sortField} dir={sortDir} onSort={toggleSort} />
                    <SortHeader label="Stock" field="currentStock" current={sortField} dir={sortDir} onSort={toggleSort} />
                    <SortHeader label="Monthly Sales" field="monthlySales" current={sortField} dir={sortDir} onSort={toggleSort} />
                    <SortHeader label="Daily Sales" field="dailySales" current={sortField} dir={sortDir} onSort={toggleSort} />
                    <th>Lead Time</th>
                    <th>Demand</th>
                    <th>Safety Stock</th>
                    <SortHeader label="Reorder Point" field="reorderPoint" current={sortField} dir={sortDir} onSort={toggleSort} />
                    <th>Status</th>
                    <th>Recommendation</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <InventoryRow key={item.id} item={item} />
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function MetricCard({ label, value, color, icon }: {
  label: string; value: number; color: 'default' | 'red' | 'amber' | 'green'; icon?: React.ReactNode;
}) {
  const valColors = { default: 'text-foreground', red: 'text-red-400', amber: 'text-amber-400', green: 'text-green-400' };
  return (
    <div className="kpi-card">
      <div className="flex items-center justify-between mb-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        {icon}
      </div>
      <p className={cn('text-2xl font-bold font-mono', valColors[color])}>{value}</p>
    </div>
  );
}

function SortHeader({ label, field, current, dir, onSort }: {
  label: string; field: SortField; current: SortField; dir: 'asc' | 'desc';
  onSort: (f: SortField) => void;
}) {
  const isActive = current === field;
  return (
    <th>
      <button onClick={() => onSort(field)}
        className={cn('flex items-center gap-1 hover:text-foreground transition-colors',
          isActive ? 'text-blue-400' : '')}>
        {label}
        <ArrowUpDown className={cn('w-3 h-3', isActive ? 'opacity-100' : 'opacity-40')} />
      </button>
    </th>
  );
}

function InventoryRow({ item }: { item: InventoryItem }) {
  const daysLeft = item.dailySales > 0 ? Math.ceil(item.currentStock / item.dailySales) : Infinity;
  const urgency = item.status === 'CRITICAL'
    ? `Order ${Math.ceil((item.reorderPoint * 2) - item.currentStock)} units now`
    : item.status === 'WARNING'
    ? `Monitor — ${daysLeft} days left`
    : `Healthy — ${daysLeft}+ days`;

  return (
    <tr>
      <td className="font-medium text-foreground">{item.productName}</td>
      <td className={cn('font-mono font-semibold',
        item.currentStock <= item.reorderPoint ? 'text-red-400' : 'text-foreground')}>
        {formatNumber(item.currentStock)}
      </td>
      <td className="font-mono">{formatNumber(item.monthlySales)}</td>
      <td className="font-mono text-muted-foreground">{item.dailySales.toFixed(1)}</td>
      <td className="text-muted-foreground">{item.leadTimeDays}d</td>
      <td className="font-mono text-muted-foreground">{item.demandLeadTime.toFixed(1)}</td>
      <td className="font-mono text-muted-foreground">{item.safetyStock.toFixed(1)}</td>
      <td className="font-mono font-semibold text-amber-400">{item.reorderPoint.toFixed(1)}</td>
      <td>
        <StatusPill status={item.status} />
      </td>
      <td className="text-xs text-muted-foreground max-w-xs">{urgency}</td>
    </tr>
  );
}

function StatusPill({ status }: { status: StockStatus }) {
  if (status === 'CRITICAL') return (
    <span className="pill-critical">
      <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
      Critical
    </span>
  );
  if (status === 'WARNING') return (
    <span className="pill-warning">
      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
      Warning
    </span>
  );
  return (
    <span className="pill-safe">
      <span className="w-1.5 h-1.5 rounded-full bg-green-400" />
      Safe
    </span>
  );
}
