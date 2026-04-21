// src/hooks/useApi.ts
// Lightweight API client with error handling and loading states

import { useState, useCallback } from 'react';

interface UseApiOptions {
  onSuccess?: (data: unknown) => void;
  onError?: (error: string) => void;
}

interface ApiState<T> {
  data: T | null;
  error: string | null;
  isLoading: boolean;
}

export function useApi<T = unknown>(options?: UseApiOptions) {
  const [state, setState] = useState<ApiState<T>>({
    data: null,
    error: null,
    isLoading: false,
  });

  const execute = useCallback(
    async (url: string, init?: RequestInit): Promise<T | null> => {
      setState((s) => ({ ...s, isLoading: true, error: null }));
      try {
        const res = await fetch(url, {
          headers: { 'Content-Type': 'application/json', ...init?.headers },
          ...init,
        });

        const json = await res.json();

        if (!res.ok) {
          const errorMsg = json.error ?? `HTTP ${res.status}`;
          setState({ data: null, error: errorMsg, isLoading: false });
          options?.onError?.(errorMsg);
          return null;
        }

        const data = (json.data ?? json) as T;
        setState({ data, error: null, isLoading: false });
        options?.onSuccess?.(data);
        return data;
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : 'Network error';
        setState({ data: null, error: errorMsg, isLoading: false });
        options?.onError?.(errorMsg);
        return null;
      }
    },
    [options]
  );

  return { ...state, execute };
}

// ── Typed fetch helpers ──────────────────────────────────────────────────────

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<{ data?: T; error?: string }> {
  try {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...init?.headers },
      ...init,
    });
    const json = await res.json();
    if (!res.ok) return { error: json.error ?? `HTTP ${res.status}` };
    return { data: (json.data ?? json) as T };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Network error' };
  }
}
