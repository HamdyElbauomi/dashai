// src/components/ui/index.tsx
// Reusable primitive UI components

'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Loader2, AlertCircle, CheckCircle, Info, X } from 'lucide-react';

// ─── SPINNER ──────────────────────────────────────────────────────────────────

export function Spinner({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const sz = { sm: 'w-3.5 h-3.5', md: 'w-5 h-5', lg: 'w-7 h-7' }[size];
  return <Loader2 className={cn('animate-spin text-muted-foreground', sz, className)} />;
}

// ─── EMPTY STATE ──────────────────────────────────────────────────────────────

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center animate-fade-in">
      {icon && <div className="mb-4 text-muted-foreground opacity-40">{icon}</div>}
      <h3 className="text-sm font-semibold text-foreground mb-1">{title}</h3>
      {description && <p className="text-xs text-muted-foreground mb-5 max-w-xs">{description}</p>}
      {action}
    </div>
  );
}

// ─── ERROR BANNER ─────────────────────────────────────────────────────────────

export function ErrorBanner({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  return (
    <div className="alert-critical animate-fade-in">
      <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
      <span className="text-red-300 flex-1">{message}</span>
      {onDismiss && (
        <button onClick={onDismiss} className="text-muted-foreground hover:text-foreground">
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

// ─── SUCCESS BANNER ───────────────────────────────────────────────────────────

export function SuccessBanner({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-3 p-4 rounded-lg bg-[rgba(34,197,94,0.08)] border border-[rgba(34,197,94,0.3)] text-sm animate-fade-in">
      <CheckCircle className="w-4 h-4 text-green-400 flex-shrink-0" />
      <span className="text-green-300">{message}</span>
    </div>
  );
}

// ─── BADGE ────────────────────────────────────────────────────────────────────

type BadgeVariant = 'default' | 'blue' | 'green' | 'amber' | 'red' | 'purple';

export function Badge({ children, variant = 'default' }: { children: React.ReactNode; variant?: BadgeVariant }) {
  const styles: Record<BadgeVariant, string> = {
    default: 'bg-secondary text-muted-foreground border-border',
    blue:    'bg-[rgba(59,130,246,0.12)] text-blue-400 border-[rgba(59,130,246,0.3)]',
    green:   'bg-[rgba(34,197,94,0.12)] text-green-400 border-[rgba(34,197,94,0.3)]',
    amber:   'bg-[rgba(245,158,11,0.12)] text-amber-400 border-[rgba(245,158,11,0.3)]',
    red:     'bg-[rgba(239,68,68,0.12)] text-red-400 border-[rgba(239,68,68,0.3)]',
    purple:  'bg-[rgba(139,92,246,0.12)] text-purple-400 border-[rgba(139,92,246,0.3)]',
  };
  return (
    <span className={cn('inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border', styles[variant])}>
      {children}
    </span>
  );
}

// ─── MODAL ────────────────────────────────────────────────────────────────────

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      {/* Panel */}
      <div className={cn('relative bg-card border border-border rounded-2xl shadow-2xl w-full mx-4 animate-slide-up', maxWidth)}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          <button onClick={onClose} className="btn-ghost p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

// ─── TOOLTIP ──────────────────────────────────────────────────────────────────

export function Tooltip({ children, text }: { children: React.ReactNode; text: string }) {
  return (
    <div className="relative group inline-flex">
      {children}
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 bg-secondary border border-border rounded text-xs text-foreground whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
        {text}
      </div>
    </div>
  );
}

// ─── STATUS DOT ───────────────────────────────────────────────────────────────

export function StatusDot({ status }: { status: 'CRITICAL' | 'WARNING' | 'SAFE' | 'online' | 'offline' }) {
  const colors = {
    CRITICAL: 'bg-red-500',
    WARNING: 'bg-amber-400',
    SAFE: 'bg-green-500',
    online: 'bg-green-500',
    offline: 'bg-muted-foreground',
  };
  return <span className={cn('w-2 h-2 rounded-full flex-shrink-0', colors[status])} />;
}

// ─── SELECT ───────────────────────────────────────────────────────────────────

export function Select({
  value,
  onChange,
  options,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Array<{ label: string; value: string }>;
  className?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn('input pr-8 cursor-pointer', className)}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value} className="bg-card">
          {o.label}
        </option>
      ))}
    </select>
  );
}

// ─── TABS ─────────────────────────────────────────────────────────────────────

export function Tabs({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ id: string; label: string; count?: number }>;
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="flex gap-1 p-1 bg-secondary rounded-lg">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onChange(tab.id)}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-all',
            active === tab.id
              ? 'bg-card text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {tab.label}
          {tab.count !== undefined && (
            <span className={cn('text-xs px-1.5 py-0.5 rounded-full',
              active === tab.id ? 'bg-secondary text-muted-foreground' : 'bg-card text-muted-foreground'
            )}>
              {tab.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
