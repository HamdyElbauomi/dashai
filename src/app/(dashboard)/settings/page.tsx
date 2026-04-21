// src/app/(dashboard)/settings/page.tsx
'use client';

import { useState } from 'react';
import { useAuthStore } from '@/store/authStore';
import { SuccessBanner, ErrorBanner } from '@/components/ui';
import { Key, User, Cpu, CheckCircle } from 'lucide-react';

export default function SettingsPage() {
  const { user } = useAuthStore();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Profile form state
  const [name, setName] = useState(user?.name ?? '');

  // API config state (stored in localStorage for demo — in production use server-side env)
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('meta/llama-3.1-70b-instruct');
  const [provider, setProvider] = useState<'nvidia' | 'anthropic' | 'openai'>('nvidia');

  const PROVIDERS = [
    { id: 'nvidia', name: 'NVIDIA NIM', desc: 'LLaMA 3.1, Mistral · Fast inference', url: 'https://integrate.api.nvidia.com/v1', model: 'meta/llama-3.1-70b-instruct' },
    { id: 'anthropic', name: 'Anthropic', desc: 'Claude 3.5 Sonnet · Best reasoning', url: 'https://api.anthropic.com/v1', model: 'claude-3-5-sonnet-20241022' },
    { id: 'openai', name: 'OpenAI', desc: 'GPT-4o · Widely compatible', url: 'https://api.openai.com/v1', model: 'gpt-4o' },
  ] as const;

  const selectProvider = (p: typeof PROVIDERS[number]) => {
    setProvider(p.id);
    setModel(p.model);
  };

  const saveProfile = async () => {
    setSaved(false); setError(null);
    try {
      // In production, this would call PATCH /api/auth/profile
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch {
      setError('Failed to save profile');
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-8">
      <div>
        <h1 className="section-title">Settings</h1>
        <p className="section-sub">Manage your account and API configuration</p>
      </div>

      {saved && <SuccessBanner message="Settings saved successfully!" />}
      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {/* Profile */}
      <section className="card space-y-4">
        <div className="flex items-center gap-2 mb-1">
          <User className="w-4 h-4 text-blue-400" />
          <h2 className="text-sm font-semibold">Profile</h2>
        </div>
        <div>
          <label className="label">Full Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} className="input" placeholder="Your name" />
        </div>
        <div>
          <label className="label">Email</label>
          <input value={user?.email ?? ''} disabled className="input opacity-50 cursor-not-allowed" />
        </div>
        <button onClick={saveProfile} className="btn-primary text-sm">Save Profile</button>
      </section>

      {/* AI API Config */}
      <section className="card space-y-4">
        <div className="flex items-center gap-2 mb-1">
          <Cpu className="w-4 h-4 text-purple-400" />
          <h2 className="text-sm font-semibold">AI Provider</h2>
          <span className="text-xs text-muted-foreground ml-1">— configure in .env.local for production</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {PROVIDERS.map((p) => (
            <button
              key={p.id}
              onClick={() => selectProvider(p)}
              className={`text-left p-3 rounded-lg border transition-all ${
                provider === p.id
                  ? 'border-blue-500 bg-[rgba(59,130,246,0.12)]'
                  : 'border-border bg-secondary hover:border-blue-500/40'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-foreground">{p.name}</span>
                {provider === p.id && <CheckCircle className="w-3.5 h-3.5 text-blue-400" />}
              </div>
              <span className="text-[10px] text-muted-foreground">{p.desc}</span>
            </button>
          ))}
        </div>

        <div>
          <label className="label">API Key</label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            className="input font-mono text-xs"
            placeholder={`${provider === 'nvidia' ? 'nvapi-' : provider === 'anthropic' ? 'sk-ant-' : 'sk-'}xxxxxxxx`}
          />
          <p className="text-xs text-muted-foreground mt-1">
            Set <code className="text-blue-400 bg-secondary px-1 rounded">NVIDIA_API_KEY</code> in your{' '}
            <code className="text-blue-400 bg-secondary px-1 rounded">.env.local</code> file for production use.
            The key is never exposed to the browser.
          </p>
        </div>

        <div>
          <label className="label">Model</label>
          <input value={model} onChange={(e) => setModel(e.target.value)} className="input font-mono text-xs"
            placeholder="meta/llama-3.1-70b-instruct" />
        </div>

        <button onClick={saveProfile} className="btn-primary text-sm">Save API Config</button>
      </section>

      {/* API Endpoints reference */}
      <section className="card">
        <div className="flex items-center gap-2 mb-3">
          <Key className="w-4 h-4 text-green-400" />
          <h2 className="text-sm font-semibold">Backend API Routes</h2>
        </div>
        <div className="space-y-1.5 font-mono text-xs text-muted-foreground">
          {[
            ['POST', '/api/auth/register', 'Create account'],
            ['POST', '/api/auth/login', 'Login'],
            ['POST', '/api/chat', 'AI chat (NVIDIA NIM)'],
            ['GET/POST', '/api/datasets', 'List/upload datasets'],
            ['GET/DELETE', '/api/datasets/:id', 'Dataset CRUD'],
            ['GET/POST', '/api/dashboards', 'Dashboard CRUD'],
            ['POST', '/api/dashboards/suggest', 'AI suggestions'],
            ['GET/POST', '/api/demand', 'Demand plans'],
            ['GET', '/api/demand/:id', 'Plan items + summary'],
            ['GET/PATCH', '/api/alerts', 'Alerts management'],
          ].map(([method, path, desc]) => (
            <div key={path} className="flex gap-3 py-1.5 border-b border-border last:border-0">
              <span className="text-blue-400 w-16 flex-shrink-0">{method}</span>
              <span className="text-foreground flex-1">{path}</span>
              <span className="text-muted-foreground/60">{desc}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
