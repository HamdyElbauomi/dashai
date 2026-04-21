// src/components/layout/Sidebar.tsx
'use client';

import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  MessageSquare, LayoutDashboard, Upload, Sparkles,
  TrendingDown, Settings, LogOut, Bell, ChevronRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useEffect, useState } from 'react';

const NAV_ITEMS = [
  { href: '/assistant',  label: 'AI Assistant',      icon: MessageSquare },
  { href: '/upload',     label: 'Data Upload',        icon: Upload        },
  { href: '/suggest',    label: 'Suggest Dashboards', icon: Sparkles      },
  { href: '/builder',    label: 'Dashboard Builder',  icon: LayoutDashboard },
  { href: '/demand',     label: 'Demand Planning',    icon: TrendingDown  },
  { href: '/settings',   label: 'Settings',           icon: Settings      },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const [alertCount, setAlertCount] = useState(0);

  useEffect(() => {
    fetch('/api/alerts?unread=true')
      .then((r) => r.json())
      .then((j) => setAlertCount(j.data?.unreadCount ?? 0))
      .catch(() => {});
  }, []);

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  return (
    <aside className="sidebar">
      {/* Logo */}
      <div className="px-4 py-5 border-b border-border">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 bg-blue-600 rounded-lg flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <span className="text-sm font-bold text-foreground tracking-tight">DashAI</span>
        </div>
        <p className="text-[10px] text-muted-foreground mt-1 pl-9">Analytics Platform</p>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-0.5">
        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest px-2 mb-3">
          Navigation
        </p>
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const isActive = pathname === href || pathname.startsWith(href + '/');
          const isDemand = href === '/demand';
          return (
            <Link key={href} href={href}>
              <div className={cn('sidebar-item', isActive && 'active')}>
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="flex-1 text-xs font-medium">{label}</span>
                {isDemand && alertCount > 0 && (
                  <span className="flex-shrink-0 px-1.5 py-0.5 bg-red-500 text-white text-[10px] font-bold rounded-full">
                    {alertCount}
                  </span>
                )}
              </div>
            </Link>
          );
        })}
      </nav>

      {/* User section */}
      <div className="px-3 py-4 border-t border-border">
        {/* Alerts */}
        <Link href="/demand">
          <div className="flex items-center gap-2 px-3 py-2 mb-2 rounded-lg bg-[rgba(239,68,68,0.08)] border border-[rgba(239,68,68,0.2)] cursor-pointer hover:bg-[rgba(239,68,68,0.12)] transition-colors">
            <Bell className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
            <span className="text-[11px] text-red-400 font-medium flex-1">
              {alertCount > 0 ? `${alertCount} alerts` : 'No alerts'}
            </span>
            <ChevronRight className="w-3 h-3 text-red-400" />
          </div>
        </Link>

        {/* User info */}
        <div className="flex items-center gap-2.5 px-2 py-2">
          <div className="w-7 h-7 rounded-full bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-[11px] font-bold text-blue-400 flex-shrink-0">
            {user?.name?.[0]?.toUpperCase() ?? user?.email?.[0]?.toUpperCase() ?? 'U'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-foreground truncate">{user?.name ?? 'User'}</p>
            <p className="text-[10px] text-muted-foreground truncate">{user?.email}</p>
          </div>
          <button onClick={handleLogout} className="btn-ghost p-1" title="Log out">
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
