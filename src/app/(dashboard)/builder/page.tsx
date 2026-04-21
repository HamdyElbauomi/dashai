// src/app/(dashboard)/builder/page.tsx
'use client';

import { useState, useEffect } from 'react';
import { Plus, LayoutDashboard, Trash2, ExternalLink, BarChart2, TrendingUp, Users, Package } from 'lucide-react';
import { cn } from '@/lib/utils';
import { EmptyState, Badge, Spinner } from '@/components/ui';
import { useRouter } from 'next/navigation';
import type { Dashboard } from '@/types';

const TYPE_ICONS: Record<string, React.ReactNode> = {
  SALES:    <TrendingUp className="w-4 h-4" />,
  INVENTORY:<Package className="w-4 h-4" />,
  CUSTOMERS:<Users className="w-4 h-4" />,
  MARKETING:<BarChart2 className="w-4 h-4" />,
};
const TYPE_BADGE: Record<string, 'blue' | 'green' | 'purple' | 'amber'> = {
  SALES: 'blue', INVENTORY: 'green', CUSTOMERS: 'purple', MARKETING: 'amber',
};

export default function BuilderListPage() {
  const router = useRouter();
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/dashboards')
      .then((r) => r.json())
      .then((j) => { setDashboards(j.data ?? []); setLoading(false); });
  }, []);

  const deleteDashboard = async (id: string) => {
    if (!confirm('Delete this dashboard?')) return;
    await fetch(`/api/dashboards/${id}`, { method: 'DELETE' });
    setDashboards((prev) => prev.filter((d) => d.id !== id));
  };

  return (
    <div className="p-6">
      <div className="section-header">
        <div>
          <h1 className="section-title">Dashboard Builder</h1>
          <p className="section-sub">Build data dashboards from your uploaded datasets</p>
        </div>
        <button onClick={() => router.push('/suggest')} className="btn-primary gap-2 text-sm">
          <Plus className="w-4 h-4" /> New Dashboard
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><Spinner /></div>
      ) : dashboards.length === 0 ? (
        <EmptyState
          icon={<LayoutDashboard className="w-12 h-12" />}
          title="No dashboards yet"
          description='Use "Suggest Dashboards" to create your first AI-powered dashboard.'
          action={
            <button onClick={() => router.push('/suggest')} className="btn-primary gap-2">
              <Plus className="w-4 h-4" /> Create First Dashboard
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-3 gap-4">
          {dashboards.map((d) => (
            <div key={d.id} className="card hover:border-blue-500/50 transition-all group cursor-pointer"
              onClick={() => router.push(`/builder/${d.id}`)}>
              <div className="flex items-start justify-between mb-3">
                <div className={cn(
                  'w-9 h-9 rounded-lg border flex items-center justify-center',
                  d.type === 'SALES' ? 'bg-blue-600/10 border-blue-500/20 text-blue-400'
                    : d.type === 'INVENTORY' ? 'bg-green-600/10 border-green-500/20 text-green-400'
                    : d.type === 'CUSTOMERS' ? 'bg-purple-600/10 border-purple-500/20 text-purple-400'
                    : 'bg-amber-600/10 border-amber-500/20 text-amber-400'
                )}>
                  {TYPE_ICONS[d.type] ?? <BarChart2 className="w-4 h-4" />}
                </div>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={(e) => { e.stopPropagation(); router.push(`/builder/${d.id}`); }}
                    className="btn-ghost p-1.5" title="Open">
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); deleteDashboard(d.id); }}
                    className="btn-ghost p-1.5 hover:text-red-400" title="Delete">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <h3 className="text-sm font-semibold text-foreground mb-1">{d.name}</h3>
              {d.description && <p className="text-xs text-muted-foreground mb-3 line-clamp-2">{d.description}</p>}
              <div className="flex items-center justify-between mt-2">
                <Badge variant={TYPE_BADGE[d.type] ?? 'default'}>{d.type}</Badge>
                {d.dataset && (
                  <span className="text-xs text-muted-foreground truncate ml-2">{d.dataset.name}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
