// src/app/(dashboard)/suggest/page.tsx
'use client';

import { useState, useEffect } from 'react';
import { Sparkles, ArrowRight, Check, BarChart2, Users, Package, TrendingUp, Settings2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Spinner, ErrorBanner, Badge } from '@/components/ui';
import { useRouter } from 'next/navigation';
import type { Dataset } from '@/types';

interface Suggestion {
  name: string;
  description: string;
  type: string;
  kpis: string[];
  decisions: string[];
}

const GOAL_OPTIONS = [
  'Prevent stockouts and optimize inventory',
  'Increase sales revenue and conversion',
  'Reduce customer churn and improve retention',
  'Maximize marketing ROI',
  'Improve operational efficiency',
  'Track team and business performance',
];

const TYPE_ICONS: Record<string, React.ReactNode> = {
  SALES: <TrendingUp className="w-5 h-5" />,
  INVENTORY: <Package className="w-5 h-5" />,
  CUSTOMERS: <Users className="w-5 h-5" />,
  MARKETING: <BarChart2 className="w-5 h-5" />,
  OPERATIONS: <Settings2 className="w-5 h-5" />,
  CUSTOM: <Sparkles className="w-5 h-5" />,
};

const TYPE_COLORS: Record<string, string> = {
  SALES: 'text-blue-400 bg-blue-600/10 border-blue-500/20',
  INVENTORY: 'text-green-400 bg-green-600/10 border-green-500/20',
  CUSTOMERS: 'text-purple-400 bg-purple-600/10 border-purple-500/20',
  MARKETING: 'text-amber-400 bg-amber-600/10 border-amber-500/20',
  OPERATIONS: 'text-cyan-400 bg-cyan-600/10 border-cyan-500/20',
  CUSTOM: 'text-muted-foreground bg-secondary border-border',
};

export default function SuggestPage() {
  const router = useRouter();
  const [step, setStep] = useState<'goal' | 'loading' | 'results'>('goal');
  const [goal, setGoal] = useState('');
  const [customGoal, setCustomGoal] = useState('');
  const [selectedDatasetId, setSelectedDatasetId] = useState('');
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [selected, setSelected] = useState<Suggestion | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/datasets').then((r) => r.json()).then((j) => {
      if (j.data) setDatasets(j.data);
    });
  }, []);

  const finalGoal = goal === '__custom__' ? customGoal : goal;

  const generate = async () => {
    if (!finalGoal.trim()) return;
    setStep('loading');
    setError(null);
    try {
      const res = await fetch('/api/dashboards/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: finalGoal,
          datasetId: selectedDatasetId || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Suggestion failed');
      setSuggestions(json.data ?? []);
      setStep('results');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate suggestions');
      setStep('goal');
    }
  };

  const buildDashboard = async () => {
    if (!selected) return;
    try {
      const res = await fetch('/api/dashboards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: selected.name,
          description: selected.description,
          goal: finalGoal,
          type: selected.type,
          datasetId: selectedDatasetId || undefined,
          config: { kpis: selected.kpis, decisions: selected.decisions },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      router.push(`/builder/${json.data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create dashboard');
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="section-header">
        <div>
          <h1 className="section-title">Suggest Dashboards</h1>
          <p className="section-sub">Tell us your goal — AI will recommend the perfect dashboards</p>
        </div>
        {step === 'results' && (
          <button onClick={() => { setStep('goal'); setSuggestions([]); setSelected(null); }}
            className="btn-secondary text-xs">
            ← Change Goal
          </button>
        )}
      </div>

      {error && <div className="mb-5"><ErrorBanner message={error} onDismiss={() => setError(null)} /></div>}

      {/* STEP 1: Goal selection */}
      {step === 'goal' && (
        <div className="animate-fade-in space-y-6">
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
              What are you trying to improve?
            </p>
            <div className="grid grid-cols-2 gap-2">
              {GOAL_OPTIONS.map((g) => (
                <button
                  key={g}
                  onClick={() => setGoal(g)}
                  className={cn(
                    'text-left p-3 rounded-lg border text-sm transition-all',
                    goal === g
                      ? 'border-blue-500 bg-[rgba(59,130,246,0.12)] text-blue-300'
                      : 'border-border bg-card hover:border-blue-500/50 text-muted-foreground hover:text-foreground'
                  )}
                >
                  {goal === g && <Check className="w-3.5 h-3.5 inline mr-2 text-blue-400" />}
                  {g}
                </button>
              ))}
              <button
                onClick={() => setGoal('__custom__')}
                className={cn(
                  'text-left p-3 rounded-lg border text-sm transition-all col-span-2',
                  goal === '__custom__'
                    ? 'border-blue-500 bg-[rgba(59,130,246,0.12)] text-blue-300'
                    : 'border-dashed border-border bg-card hover:border-blue-500/50 text-muted-foreground'
                )}
              >
                {goal === '__custom__' ? '✎ ' : '+ '}Custom goal…
              </button>
            </div>
            {goal === '__custom__' && (
              <textarea
                value={customGoal}
                onChange={(e) => setCustomGoal(e.target.value)}
                className="input mt-2 resize-none"
                rows={2}
                placeholder="Describe what you want to achieve…"
                autoFocus
              />
            )}
          </div>

          {/* Dataset selector */}
          {datasets.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                Use a specific dataset? (optional)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setSelectedDatasetId('')}
                  className={cn(
                    'p-3 rounded-lg border text-sm text-left transition-all',
                    !selectedDatasetId
                      ? 'border-blue-500 bg-[rgba(59,130,246,0.12)] text-blue-300'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground'
                  )}
                >
                  Auto-detect from all data
                </button>
                {datasets.slice(0, 5).map((ds) => (
                  <button
                    key={ds.id}
                    onClick={() => setSelectedDatasetId(ds.id)}
                    className={cn(
                      'p-3 rounded-lg border text-sm text-left transition-all',
                      selectedDatasetId === ds.id
                        ? 'border-blue-500 bg-[rgba(59,130,246,0.12)] text-blue-300'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <span className="font-medium text-foreground block truncate">{ds.name}</span>
                    <span className="text-xs opacity-70">{ds.type} · {ds.rowCount} rows</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            onClick={generate}
            disabled={!finalGoal.trim()}
            className="btn-primary w-full justify-center py-3 text-sm"
          >
            <Sparkles className="w-4 h-4" />
            Generate Dashboard Suggestions
          </button>
        </div>
      )}

      {/* STEP 2: Loading */}
      {step === 'loading' && (
        <div className="flex flex-col items-center justify-center py-20 gap-4 animate-fade-in">
          <Spinner size="lg" />
          <p className="text-sm text-muted-foreground">Analyzing your goal and data…</p>
          <p className="text-xs text-muted-foreground">AI is generating tailored dashboard recommendations</p>
        </div>
      )}

      {/* STEP 3: Results */}
      {step === 'results' && (
        <div className="animate-slide-up space-y-5">
          <div className="alert-info text-xs">
            <Sparkles className="w-4 h-4 text-blue-400 flex-shrink-0" />
            <span className="text-blue-300">
              Goal: <strong>"{finalGoal}"</strong> · {suggestions.length} dashboards recommended
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {suggestions.map((s, i) => {
              const colorClass = TYPE_COLORS[s.type] ?? TYPE_COLORS.CUSTOM;
              const icon = TYPE_ICONS[s.type] ?? TYPE_ICONS.CUSTOM;
              const isSelected = selected?.name === s.name;
              return (
                <div
                  key={i}
                  onClick={() => setSelected(isSelected ? null : s)}
                  className={cn(
                    'card cursor-pointer transition-all duration-200 hover:-translate-y-0.5 relative',
                    isSelected && 'border-blue-500 bg-[rgba(59,130,246,0.06)]'
                  )}
                >
                  {isSelected && (
                    <div className="absolute top-3 right-3 w-5 h-5 bg-blue-600 rounded-full flex items-center justify-center">
                      <Check className="w-3 h-3 text-white" />
                    </div>
                  )}
                  {/* Accent bar */}
                  <div className={cn('w-10 h-10 rounded-lg border flex items-center justify-center mb-3', colorClass)}>
                    {icon}
                  </div>
                  <h3 className="text-sm font-semibold text-foreground mb-1.5">{s.name}</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed mb-3">{s.description}</p>

                  {/* KPIs */}
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {s.kpis.map((kpi) => (
                      <span key={kpi} className="px-2 py-0.5 bg-secondary border border-border rounded text-xs text-muted-foreground">
                        {kpi}
                      </span>
                    ))}
                  </div>

                  {/* Decisions */}
                  <div className="border-t border-border pt-3">
                    <p className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-1.5">
                      Helps answer
                    </p>
                    <ul className="space-y-1">
                      {s.decisions.slice(0, 2).map((d) => (
                        <li key={d} className="text-xs text-muted-foreground flex items-start gap-1.5">
                          <span className="text-blue-500 flex-shrink-0 mt-0.5">›</span>
                          {d}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })}
          </div>

          {selected && (
            <div className="sticky bottom-4 flex justify-end">
              <button onClick={buildDashboard} className="btn-primary shadow-lg shadow-blue-900/30 py-3 px-6 text-sm gap-2">
                Build "{selected.name}"
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
