// src/app/(dashboard)/assistant/page.tsx
'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Send, Plus, Sparkles, Bot, User, TrendingDown, LayoutDashboard } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Spinner, ErrorBanner } from '@/components/ui';
import { useRouter } from 'next/navigation';
import ReactMarkdown from 'react-markdown';

interface Message {
  id: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  metadata?: {
    suggestedDashboards?: string[];
    urgentAlerts?: number;
    actions?: Array<{ label: string; action: string }>;
  };
  createdAt: string;
}

const QUICK_PROMPTS = [
  'What dashboard should I build first?',
  'Which products are at risk of stockout?',
  'Help me understand my sales performance',
  'How do I set up demand planning?',
  'What KPIs should I track for inventory?',
  'Explain reorder point calculation',
];

const WELCOME_MESSAGE: Message = {
  id: 'welcome',
  role: 'ASSISTANT',
  content: `Welcome to **DashAI**! I'm your intelligent analytics assistant.\n\nI can help you:\n- 📊 Choose the right dashboards for your business goals\n- 📦 Prevent stockouts with demand planning\n- 📈 Understand your key metrics and KPIs\n- 🔍 Analyze your uploaded data\n\n**What business challenge would you like to solve today?**`,
  createdAt: new Date().toISOString(),
};

export default function AssistantPage() {
  const [messages, setMessages] = useState<Message[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<Array<{ id: string; title: string; updatedAt: string }>>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    loadSessions();
  }, []);

  const loadSessions = async () => {
    try {
      const res = await fetch('/api/chat');
      const json = await res.json();
      if (json.data) setSessions(json.data);
    } catch {}
  };

  const loadSession = async (id: string) => {
    try {
      const res = await fetch(`/api/chat?sessionId=${id}`);
      const json = await res.json();
      if (json.data?.messages) {
        setMessages([WELCOME_MESSAGE, ...json.data.messages]);
        setSessionId(id);
      }
    } catch {}
  };

  const sendMessage = useCallback(async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || isLoading) return;

    // Prevent double-send from quick chip clicks
    setInput('');
    setIsLoading(true);
    setError(null);

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'USER',
      content,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: content, sessionId, includeDataContext: true }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Chat failed');

      const { message: aiContent, sessionId: newSessionId } = json.data;

      // Guard against null/undefined AI response
      if (!aiContent || typeof aiContent !== 'string') {
        throw new Error('Received empty response from AI. Check your NVIDIA_API_KEY in .env.local');
      }

      if (newSessionId && !sessionId) {
        setSessionId(newSessionId);
        loadSessions();
      }

      const aiMsg: Message = {
        id: Date.now().toString() + '_ai',
        role: 'ASSISTANT',
        content: aiContent,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message');
    } finally {
      setIsLoading(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [input, isLoading, sessionId]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const newChat = () => {
    setMessages([WELCOME_MESSAGE]);
    setSessionId(null);
    setInput('');
  };

  return (
    <div className="flex h-full">
      {/* Session sidebar */}
      <div className="w-52 min-w-52 border-r border-border flex flex-col bg-[#080e1a]">
        <div className="p-3 border-b border-border">
          <button onClick={newChat} className="btn-secondary w-full justify-center text-xs gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            New Chat
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {sessions.length === 0 && (
            <p className="text-xs text-muted-foreground text-center mt-6 px-2">
              No past chats yet
            </p>
          )}
          {sessions.map((s) => (
            <button
              key={s.id}
              onClick={() => loadSession(s.id)}
              className={cn(
                'w-full text-left px-3 py-2 rounded-lg text-xs text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors truncate',
                sessionId === s.id && 'bg-secondary text-foreground'
              )}
            >
              {s.title || 'Chat'}
            </button>
          ))}
        </div>
      </div>

      {/* Main chat area */}
      <div className="flex-1 flex flex-col h-full min-w-0">
        {/* Header */}
        <div className="flex items-center gap-3 px-6 py-4 border-b border-border bg-card/50">
          <div className="w-8 h-8 bg-blue-600/20 border border-blue-500/30 rounded-full flex items-center justify-center">
            <Bot className="w-4 h-4 text-blue-400" />
          </div>
          <div>
            <h1 className="text-sm font-semibold">DashAI Assistant</h1>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
              <span className="text-xs text-muted-foreground">
                {process.env.NEXT_PUBLIC_AI_PROVIDER ?? 'NVIDIA NIM'} · Ready
              </span>
            </div>
          </div>
          <div className="ml-auto flex gap-2">
            <button onClick={() => router.push('/demand')} className="btn-ghost text-xs gap-1.5">
              <TrendingDown className="w-3.5 h-3.5" />
              Demand Planning
            </button>
            <button onClick={() => router.push('/suggest')} className="btn-ghost text-xs gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Suggest Dashboards
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {messages.map((msg) => (
            <ChatMessage key={msg.id} message={msg} />
          ))}

          {/* Typing indicator */}
          {isLoading && (
            <div className="flex gap-3 items-start animate-fade-in">
              <div className="w-7 h-7 rounded-full bg-blue-600/20 border border-blue-500/30 flex items-center justify-center flex-shrink-0">
                <Bot className="w-3.5 h-3.5 text-blue-400" />
              </div>
              <div className="chat-bubble-ai flex items-center gap-2">
                <Spinner size="sm" />
                <span className="text-xs text-muted-foreground">Thinking…</span>
              </div>
            </div>
          )}

          {error && (
            <ErrorBanner message={error} onDismiss={() => setError(null)} />
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Quick prompts */}
        {messages.length === 1 && (
          <div className="px-6 pb-3">
            <p className="text-xs text-muted-foreground mb-2">Quick start:</p>
            <div className="flex flex-wrap gap-2">
              {QUICK_PROMPTS.map((p) => (
                <button
                  key={p}
                  onClick={() => sendMessage(p)}
                  className="px-3 py-1.5 text-xs rounded-full border border-border bg-secondary hover:border-blue-500 hover:text-blue-400 text-muted-foreground transition-colors"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Input */}
        <div className="px-6 py-4 border-t border-border bg-card/50">
          <div className="flex gap-3 items-end">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about your data, dashboards, or inventory…"
              rows={1}
              className="input flex-1 resize-none min-h-[40px] max-h-32 overflow-y-auto py-2.5"
              style={{ lineHeight: '1.5' }}
            />
            <button
              onClick={() => sendMessage()}
              disabled={!input.trim() || isLoading}
              className="btn-primary px-3 py-2.5 flex-shrink-0"
            >
              {isLoading ? <Spinner size="sm" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-[10px] text-muted-foreground mt-2">
            Press Enter to send · Shift+Enter for new line · Data context is included automatically
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── Chat Message Component ───────────────────────────────────────────────────

function ChatMessage({ message }: { message: Message }) {
  const isUser = message.role === 'USER';
  return (
    <div className={cn('flex gap-3 items-start animate-fade-in', isUser && 'flex-row-reverse')}>
      {/* Avatar */}
      <div className={cn(
        'w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5',
        isUser
          ? 'bg-purple-600/20 border border-purple-500/30'
          : 'bg-blue-600/20 border border-blue-500/30'
      )}>
        {isUser
          ? <User className="w-3.5 h-3.5 text-purple-400" />
          : <Bot className="w-3.5 h-3.5 text-blue-400" />}
      </div>

      {/* Bubble */}
      <div className={cn('max-w-[75%]', isUser ? 'chat-bubble-user' : 'chat-bubble-ai')}>
        <div className="prose prose-invert prose-sm max-w-none text-foreground">
          <ReactMarkdown
            components={{
              p: ({ children }) => <p className="mb-2 last:mb-0 text-sm leading-relaxed">{children}</p>,
              ul: ({ children }) => <ul className="mb-2 pl-4 space-y-1">{children}</ul>,
              li: ({ children }) => <li className="text-sm text-muted-foreground">{children}</li>,
              strong: ({ children }) => <strong className="text-foreground font-semibold">{children}</strong>,
              code: ({ children }) => (
                <code className="px-1.5 py-0.5 bg-secondary rounded text-xs font-mono text-blue-400">{children}</code>
              ),
            }}
          >
            {message.content}
          </ReactMarkdown>
        </div>
      </div>
    </div>
  );
}