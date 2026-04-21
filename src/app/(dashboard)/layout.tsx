// src/app/(dashboard)/layout.tsx
'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import Sidebar from '@/components/layout/Sidebar';
import { Spinner } from '@/components/ui';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, setUser, setLoading } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    // Verify session on mount
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((j) => {
        if (j.data?.user) {
          setUser(j.data.user);
        } else {
          setUser(null);
          router.push('/login');
        }
      })
      .catch(() => {
        setUser(null);
        router.push('/login');
      });
  }, []);

  if (isLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="flex-1 overflow-y-auto h-full">
        {children}
      </main>
    </div>
  );
}
