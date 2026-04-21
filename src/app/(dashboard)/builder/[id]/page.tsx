// src/app/(dashboard)/builder/[id]/page.tsx
'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer,
} from 'recharts';
import {
  ArrowLeft, RefreshCw, Filter, BarChart2,
  TrendingUp, TrendingDown, Minus, Download
} from 'lucide-react';
import { cn, formatNumber, formatCurrency } from '@/lib/utils';
import { Spinner, ErrorBanner, Badge, Select } from '@/components/ui';

// ─── Types ────────────────────────────────────────────────────────────────────

interface DashboardDetail {
  id: string;
  name: string;
  description?: string;
  goal?: string;
  type: string;
  dataset?: { id: string; name: string; type: string; columns: Array<{ name: string; type: string }> };
  config: Record<string, unknown>;
  metrics?: {
    rowCount: number;
    aggregations: Record<string, { sum: number; avg: number; min: number; max: number }>;
    sample: Record<string, unknown>[];
  };
}

// Chart color palette
const COLORS = ['#3b82f6', '#22c55e', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#f97316'];

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [dashboard, setDashboard] = useState<DashboardDetail | null>(null);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartType, setChartType] = useState<'bar' | 'line' | 'area'>('bar');
  const [xCol, setXCol] = useState('');
  const [yCol, setYCol] = useState('');

  useEffect(() => {
    loadDashboard();
  }, [id]);

  const loadDashboard = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/dashboards/${id}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      const db: DashboardDetail = json.data;
      setDashboard(db);

      // Auto-select chart columns
      const cols = db.dataset?.columns ?? [];
      const strCol = cols.find((c) => c.type === 'string')?.name ?? cols[0]?.name ?? '';
      const numCol = cols.find((c) => c.type === 'number')?.name ?? cols[1]?.name ?? '';
      setXCol(strCol);
      setYCol(numCol);

      // Load dataset rows for charts
      if (db.dataset?.id) {
        const rowRes = await fetch(`/api/datasets/${db.dataset.id}?pageSize=200`);
        const rowJson = await rowRes.json();
        setRows(rowJson.data?.rows ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setIsLoading(false);
    }
  };

  // Derived: numeric columns for selectors
  const numericCols = useMemo(
    () => (dashboard?.dataset?.columns ?? []).filter((c) => c.type === 'number').map((c) => c.name),
    [dashboard]
  );
  const allCols = useMemo(
    () => (dashboard?.dataset?.columns ?? []).map((c) => c.name),
    [dashboard]
  );

  // Aggregate chart data — group by xCol, sum yCol
  const chartData = useMemo(() => {
    if (!rows.length || !xCol || !yCol) return [];
    const map = new Map<string, number>();
    for (const row of rows) {
      const key = String(row[xCol] ?? 'Unknown').slice(0, 20);
      const val = Number(row[yCol]) || 0;
      map.set(key, (map.get(key) ?? 0) + val);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 20);
  }, [rows, xCol, yCol]);

  // KPI cards from aggregations
  const kpiCards = useMemo(() => {
    if (!dashboard?.metrics?.aggregations) return [];
    return Object.entries(dashboard.metrics.aggregations)
      .slice(0, 4)
      .map(([col, agg]) => ({ label: col, value: agg.sum, avg: agg.avg, min: agg.min, max: agg.max }));
  }, [dashboard]);

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error || !dashboard) {
    return (
      <div className="p-6">
        <ErrorBanner message={error ?? 'Dashboard not found'} />
        <button onClick={() => router.push('/builder')} className="btn-secondary mt-4 gap-2">
          <ArrowLeft className="w-4 h-4" /> Back to dashboards
        </button>
      </div>
    );
  }

  return (
    <div className="p-6 overflow-y-auto h-full space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push('/builder')} className="btn-ghost p-1.5">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-lg font-semibold text-foreground">{dashboard.name}</h1>
            {dashboard.goal && (
              <p className="text-xs text-muted-foreground mt-0.5">Goal: {dashboard.goal}</p>
            )}
          </div>
          <Badge variant={dashboard.type === 'SALES' ? 'blue' : dashboard.type === 'INVENTORY' ? 'green' : 'default'}>
            {dashboard.type}
          </Badge>
        </div>
        <div className="flex gap-2">
          <button onClick={loadDashboard} className="btn-ghost gap-1.5 text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {/* Dataset info */}
      {dashboard.dataset && (
        <div className="alert-info text-xs">
          <BarChart2 className="w-3.5 h-3.5 text-blue-400 flex-shrink-0" />
          <span className="text-blue-300">
            Data source: <strong>{dashboard.dataset.name}</strong> · {dashboard.metrics?.rowCount?.toLocaleString()} rows analyzed
          </span>
        </div>
      )}

      {/* KPI Cards */}
      {kpiCards.length > 0 && (
        <div className="grid grid-cols-4 gap-3">
          {kpiCards.map((kpi) => (
            <KPICard key={kpi.label} {...kpi} />
          ))}
        </div>
      )}

      {/* Chart controls */}
      {rows.length > 0 && (
        <div className="card space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">Data Visualization</h2>
            <div className="flex gap-2">
              {/* Chart type toggle */}
              <div className="flex gap-1 p-1 bg-secondary rounded-lg">
                {(['bar', 'line', 'area'] as const).map((t) => (
                  <button key={t} onClick={() => setChartType(t)}
                    className={cn('px-3 py-1 rounded text-xs font-medium transition-all',
                      chartType === t ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Column selectors */}
          <div className="flex gap-3 items-center">
            <div className="flex items-center gap-2">
              <label className="text-xs text-muted-foreground whitespace-nowrap">X Axis:</label>
              <Select
                value={xCol}
                onChange={setXCol}
                options={allCols.map((c) => ({ value: c, label: c }))}
                className="text-xs h-7 w-40"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-muted-foreground whitespace-nowrap">Y Axis:</label>
              <Select
                value={yCol}
                onChange={setYCol}
                options={numericCols.map((c) => ({ value: c, label: c }))}
                className="text-xs h-7 w-40"
              />
            </div>
            <span className="text-xs text-muted-foreground ml-auto">
              Showing top {Math.min(chartData.length, 20)} values
            </span>
          </div>

          {/* Chart */}
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              {chartType === 'bar' ? (
                <BarChart data={chartData} margin={{ top: 5, right: 20, bottom: 60, left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }}
                    angle={-35} textAnchor="end" interval={0} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 11 }}
                    tickFormatter={(v) => formatNumber(v)} />
                  <Tooltip
                    contentStyle={{ background: '#111827', border: '1px solid #1e293b', borderRadius: 8 }}
                    labelStyle={{ color: '#e2e8f0', fontSize: 12 }}
                    itemStyle={{ color: '#94a3b8', fontSize: 12 }}
                    formatter={(v: number) => [formatNumber(v), yCol]}
                  />
                  <Bar dataKey="value" fill="#3b82f6" radius={[4, 4, 0, 0]}>
                    {chartData.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              ) : chartType === 'line' ? (
                <LineChart data={chartData} margin={{ top: 5, right: 20, bottom: 60, left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }}
                    angle={-35} textAnchor="end" interval={0} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 11 }}
                    tickFormatter={(v) => formatNumber(v)} />
                  <Tooltip
                    contentStyle={{ background: '#111827', border: '1px solid #1e293b', borderRadius: 8 }}
                    labelStyle={{ color: '#e2e8f0', fontSize: 12 }}
                    itemStyle={{ color: '#94a3b8', fontSize: 12 }}
                  />
                  <Line type="monotone" dataKey="value" stroke="#3b82f6" strokeWidth={2}
                    dot={{ r: 3, fill: '#3b82f6' }} />
                </LineChart>
              ) : (
                <AreaChart data={chartData} margin={{ top: 5, right: 20, bottom: 60, left: 10 }}>
                  <defs>
                    <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }}
                    angle={-35} textAnchor="end" interval={0} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 11 }}
                    tickFormatter={(v) => formatNumber(v)} />
                  <Tooltip
                    contentStyle={{ background: '#111827', border: '1px solid #1e293b', borderRadius: 8 }}
                    labelStyle={{ color: '#e2e8f0', fontSize: 12 }}
                    itemStyle={{ color: '#94a3b8', fontSize: 12 }}
                  />
                  <Area type="monotone" dataKey="value" stroke="#3b82f6" strokeWidth={2}
                    fill="url(#areaGrad)" />
                </AreaChart>
              )}
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-40 text-sm text-muted-foreground">
              Select columns to generate chart
            </div>
          )}
        </div>
      )}

      {/* Distribution pie chart */}
      {chartData.length > 0 && (
        <div className="grid grid-cols-2 gap-4">
          <div className="card">
            <h2 className="text-sm font-semibold text-foreground mb-4">Distribution</h2>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={chartData.slice(0, 6)} cx="50%" cy="50%" innerRadius={50} outerRadius={80}
                  dataKey="value" nameKey="name" paddingAngle={2}>
                  {chartData.slice(0, 6).map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ background: '#111827', border: '1px solid #1e293b', borderRadius: 8 }}
                  labelStyle={{ color: '#e2e8f0', fontSize: 12 }}
                  formatter={(v: number) => [formatNumber(v), yCol]}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap gap-2 mt-2">
              {chartData.slice(0, 6).map((d, i) => (
                <div key={d.name} className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-sm flex-shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
                  <span className="text-xs text-muted-foreground truncate max-w-[80px]">{d.name}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Summary stats */}
          <div className="card">
            <h2 className="text-sm font-semibold text-foreground mb-4">Summary Statistics</h2>
            {kpiCards.length > 0 ? (
              <div className="space-y-3">
                {kpiCards.map((k) => (
                  <div key={k.label} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                    <span className="text-xs text-muted-foreground capitalize">{k.label.replace(/_/g, ' ')}</span>
                    <div className="text-right">
                      <span className="text-sm font-mono font-semibold text-foreground">{formatNumber(k.value)}</span>
                      <span className="text-xs text-muted-foreground ml-2">avg: {formatNumber(k.avg, 1)}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No numeric aggregations available</p>
            )}
          </div>
        </div>
      )}

      {/* Raw data table preview */}
      {rows.length > 0 && (
        <div className="card p-0 overflow-hidden">
          <div className="px-5 py-3 border-b border-border flex items-center justify-between">
            <h2 className="text-sm font-semibold">Raw Data Preview</h2>
            <span className="text-xs text-muted-foreground">{rows.length} rows loaded</span>
          </div>
          <div className="overflow-x-auto max-h-64">
            <table className="data-table">
              <thead>
                <tr>
                  {(dashboard.dataset?.columns ?? []).slice(0, 8).map((c) => (
                    <th key={c.name}>{c.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 10).map((row, i) => (
                  <tr key={i}>
                    {(dashboard.dataset?.columns ?? []).slice(0, 8).map((c) => (
                      <td key={c.name} className="font-mono text-xs">
                        {String(row[c.name] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* No dataset attached */}
      {!dashboard.dataset && (
        <div className="card text-center py-12">
          <BarChart2 className="w-10 h-10 text-muted-foreground mx-auto mb-3 opacity-30" />
          <p className="text-sm text-foreground font-medium mb-1">No dataset linked</p>
          <p className="text-xs text-muted-foreground mb-4">
            Upload data first, then link it to this dashboard
          </p>
          <a href="/upload" className="btn-primary gap-2 inline-flex">
            Upload Data →
          </a>
        </div>
      )}
    </div>
  );
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────

function KPICard({ label, value, avg, min, max }: {
  label: string; value: number; avg: number; min: number; max: number;
}) {
  const pctAboveAvg = avg > 0 ? ((value - avg) / avg) * 100 : 0;

  return (
    <div className="kpi-card animate-slide-up">
      <p className="text-xs text-muted-foreground capitalize mb-1 truncate">
        {label.replace(/_/g, ' ')}
      </p>
      <p className="text-2xl font-bold font-mono text-foreground">{formatNumber(value)}</p>
      <div className="flex items-center gap-1.5 mt-1.5">
        {pctAboveAvg > 0 ? (
          <TrendingUp className="w-3 h-3 text-green-400 flex-shrink-0" />
        ) : pctAboveAvg < 0 ? (
          <TrendingDown className="w-3 h-3 text-red-400 flex-shrink-0" />
        ) : (
          <Minus className="w-3 h-3 text-muted-foreground flex-shrink-0" />
        )}
        <span className={cn('text-xs font-medium',
          pctAboveAvg > 0 ? 'text-green-400' : pctAboveAvg < 0 ? 'text-red-400' : 'text-muted-foreground')}>
          avg {formatNumber(avg, 1)}
        </span>
      </div>
      <div className="flex justify-between mt-2 text-[10px] text-muted-foreground/60">
        <span>min: {formatNumber(min, 1)}</span>
        <span>max: {formatNumber(max, 1)}</span>
      </div>
    </div>
  );
}
