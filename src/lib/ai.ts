// src/lib/ai.ts
// NVIDIA NIM API client — server-side only, never expose to client

import OpenAI from 'openai';

// NVIDIA NIM is OpenAI-compatible, so we use the OpenAI SDK with a custom base URL
const nvidiaClient = new OpenAI({
  apiKey: process.env.NVIDIA_API_KEY ?? '',
  baseURL: process.env.NVIDIA_BASE_URL ?? 'https://integrate.api.nvidia.com/v1',
});

const MODEL = process.env.NVIDIA_MODEL ?? 'meta/llama-3.1-70b-instruct';

// ─── SYSTEM PROMPT ────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are DashAI, an expert AI assistant embedded in a SaaS analytics platform. 
You help business owners understand their data, build dashboards, and prevent inventory problems.

Your capabilities:
- Analyzing uploaded business data (sales, inventory, customers, marketing)
- Suggesting the right KPIs and dashboards for their goals
- Providing demand planning insights and stockout prevention advice
- Explaining metrics in plain business language

Response style:
- Be concise and actionable (2-4 sentences unless detailed analysis is needed)
- Ask one clarifying question at a time
- Use specific numbers when data context is available
- Format responses with markdown (bullet points, bold for important terms)
- When suggesting dashboards, structure them clearly

When you detect data context, proactively mention:
- Products at stockout risk
- KPIs relevant to their uploaded dataset
- Specific dashboard recommendations

Always end responses with a relevant follow-up question or clear next action.`;

// ─── CHAT COMPLETION ──────────────────────────────────────────────────────────

export interface ChatContext {
  datasetSummary?: string;
  demandAlerts?: string;
  userBusinessType?: string;
}

export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

/**
 * Send a chat message to NVIDIA NIM API with optional business context.
 * Returns the assistant's response as a string.
 */
export async function chatWithAI(
  messages: Message[],
  context?: ChatContext
): Promise<string> {
  // Guard: no API key configured — return helpful fallback
  if (!process.env.NVIDIA_API_KEY) {
    return buildFallbackResponse(messages, context);
  }

  // Build context injection if available
  let contextBlock = '';
  if (context) {
    const parts: string[] = [];
    if (context.datasetSummary) {
      parts.push(`Current user data: ${context.datasetSummary}`);
    }
    if (context.demandAlerts) {
      parts.push(`Inventory alerts: ${context.demandAlerts}`);
    }
    if (context.userBusinessType) {
      parts.push(`Business type: ${context.userBusinessType}`);
    }
    if (parts.length > 0) {
      contextBlock = `\n\n[DATA CONTEXT]\n${parts.join('\n')}`;
    }
  }

  const systemMessage: Message = {
    role: 'system',
    content: SYSTEM_PROMPT + contextBlock,
  };

  try {
    const response = await nvidiaClient.chat.completions.create({
      model: MODEL,
      messages: [systemMessage, ...messages],
      temperature: 0.7,
      max_tokens: 1024,
      stream: false,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      return 'I received an empty response. Please try again.';
    }
    return content;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    // Surface a clear message instead of crashing
    if (message.includes('401') || message.includes('Unauthorized')) {
      return '⚠️ **Invalid API key.** Please check your `NVIDIA_API_KEY` in `.env.local` and restart the server.';
    }
    if (message.includes('429')) {
      return '⚠️ **Rate limit reached.** Please wait a moment and try again.';
    }
    throw err; // Re-throw unexpected errors
  }
}

// ─── DASHBOARD SUGGESTIONS ────────────────────────────────────────────────────

export interface DashboardSuggestionAI {
  name: string;
  description: string;
  kpis: string[];
  decisions: string[];
  type: string;
}

/**
 * Generate structured dashboard suggestions based on business goal and data.
 * Returns JSON-parsed array of suggestions.
 */
export async function generateDashboardSuggestions(
  goal: string,
  dataDescription: string,
  availableColumns?: string[]
): Promise<DashboardSuggestionAI[]> {
  const columnInfo = availableColumns?.length
    ? `Available columns in their data: ${availableColumns.join(', ')}`
    : '';

  const prompt = `The user wants to: "${goal}"
Their data: ${dataDescription}
${columnInfo}

Generate exactly 4 dashboard suggestions tailored to their goal and data.
Respond ONLY with a valid JSON array. No markdown, no explanation. Format:
[
  {
    "name": "Dashboard Name",
    "description": "2-sentence description of what this dashboard shows",
    "type": "SALES|MARKETING|CUSTOMERS|INVENTORY|OPERATIONS|CUSTOM",
    "kpis": ["KPI 1", "KPI 2", "KPI 3"],
    "decisions": ["Business question 1", "Business question 2"]
  }
]`;

  const response = await nvidiaClient.chat.completions.create({
    model: MODEL,
    messages: [
      { role: 'system', content: 'You are a data analytics expert. Respond only with valid JSON.' },
      { role: 'user', content: prompt },
    ],
    temperature: 0.5,
    max_tokens: 1500,
  });

  const raw = response.choices[0]?.message?.content ?? '[]';

  // Strip markdown code fences if present
  const cleaned = raw.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();

  try {
    return JSON.parse(cleaned) as DashboardSuggestionAI[];
  } catch {
    // Fallback to static suggestions if AI parse fails
    return getStaticSuggestions(goal);
  }
}

// ─── FALLBACK RESPONSE (no API key) ──────────────────────────────────────────

function buildFallbackResponse(messages: Message[], context?: ChatContext): string {
  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.content?.toLowerCase() ?? '';

  // Inject real context into fallback responses
  const alertLine = context?.demandAlerts
    ? `\n\n📦 **Your inventory status:** ${context.demandAlerts}`
    : '';
  const dataLine = context?.datasetSummary
    ? `\n\n📊 **Your datasets:** ${context.datasetSummary}`
    : '';

  // Keyword-based intelligent fallbacks
  if (lastUserMsg.includes('stock') || lastUserMsg.includes('inventory') || lastUserMsg.includes('reorder')) {
    return `To prevent stockouts, focus on products where **current stock ≤ reorder point**.\n\nReorder point = (Monthly Sales ÷ 30) × Lead Time Days × 1.15 (safety buffer).${alertLine}\n\nGo to **Demand Planning** to see your full reorder analysis.\n\n> 💡 Add your \`NVIDIA_API_KEY\` to \`.env.local\` for live AI responses.`;
  }

  if (lastUserMsg.includes('dashboard') || lastUserMsg.includes('kpi') || lastUserMsg.includes('metric')) {
    return `Great question! The right dashboard depends on your primary goal:\n\n- **Sales Dashboard** → Revenue, Win Rate, Pipeline\n- **Inventory Dashboard** → Stock levels, Reorder alerts, Turnover\n- **Customer Dashboard** → Churn rate, LTV, NPS${dataLine}\n\nTry **Suggest Dashboards** for AI-tailored recommendations.\n\n> 💡 Add your \`NVIDIA_API_KEY\` to \`.env.local\` for live AI responses.`;
  }

  if (lastUserMsg.includes('demand') || lastUserMsg.includes('planning') || lastUserMsg.includes('forecast')) {
    return `Demand planning helps you order the right quantity at the right time.\n\n**Key formula:**\n\`\`\`\nDaily Sales     = Monthly Sales ÷ 30\nDemand          = Daily Sales × Lead Time\nSafety Stock    = Demand × 15%\nReorder Point   = Demand + Safety Stock\n\`\`\`\n${alertLine}\n\nUpload your inventory CSV in **Demand Planning** to run this automatically across all products.\n\n> 💡 Add your \`NVIDIA_API_KEY\` to \`.env.local\` for live AI responses.`;
  }

  if (lastUserMsg.includes('sales') || lastUserMsg.includes('revenue')) {
    return `For sales performance, the most impactful KPIs to track are:\n\n- **Monthly Recurring Revenue (MRR)** — growth trend\n- **Win Rate** — % of deals closed\n- **Average Deal Size** — revenue per customer\n- **Sales Cycle Length** — days from lead to close${dataLine}\n\nUpload your sales CSV and use **Dashboard Builder** to visualize these automatically.\n\n> 💡 Add your \`NVIDIA_API_KEY\` to \`.env.local\` for live AI responses.`;
  }

  // Default
  return `Hello! I'm DashAI, your analytics assistant. I can help you:\n\n- 📊 **Build dashboards** tailored to your business goals\n- 📦 **Prevent stockouts** with demand planning\n- 📈 **Understand your KPIs** and what drives them\n- 🔍 **Analyze uploaded data** from CSV or Excel files${alertLine}${dataLine}\n\nWhat would you like to work on today?\n\n> 💡 **To enable live AI:** Add \`NVIDIA_API_KEY=nvapi-...\` to your \`.env.local\` file and restart the server. Get a free key at [integrate.api.nvidia.com](https://integrate.api.nvidia.com).`;
}

// ─── STATIC FALLBACK ──────────────────────────────────────────────────────────

function getStaticSuggestions(goal: string): DashboardSuggestionAI[] {
  const goalLower = goal.toLowerCase();

  const all: DashboardSuggestionAI[] = [
    {
      name: 'Sales Performance Dashboard',
      type: 'SALES',
      description: 'Track revenue, conversion rates, and pipeline health in real-time. Understand where deals are won and lost.',
      kpis: ['Monthly Revenue', 'Win Rate', 'Avg Deal Size', 'Pipeline Value'],
      decisions: ['Where are we losing deals?', 'Which products drive revenue?', 'Are we hitting targets?'],
    },
    {
      name: 'Inventory & Demand Planning',
      type: 'INVENTORY',
      description: 'Prevent stockouts and optimize reorder timing across all SKUs. Stay ahead of demand spikes.',
      kpis: ['Reorder Alerts', 'Days of Stock', 'Turnover Rate', 'Stockout Risk'],
      decisions: ['What needs reordering now?', 'Which SKUs are overstocked?', 'Where is capital tied up?'],
    },
    {
      name: 'Customer Analytics Dashboard',
      type: 'CUSTOMERS',
      description: 'Understand customer lifetime value, churn patterns, and retention across segments.',
      kpis: ['Churn Rate', 'Customer LTV', 'NPS Score', 'Retention %'],
      decisions: ['Who is likely to churn?', 'Which segments are most valuable?'],
    },
    {
      name: 'Marketing ROI Dashboard',
      type: 'MARKETING',
      description: 'Measure campaign effectiveness and cost-per-acquisition across every channel.',
      kpis: ['CAC', 'ROAS', 'Conversion Rate', 'MQL Volume'],
      decisions: ['Which channels drive best ROI?', 'Where should we increase budget?'],
    },
  ];

  if (goalLower.includes('stock') || goalLower.includes('inventory')) {
    return [all[1], all[0], all[2], all[3]];
  }
  if (goalLower.includes('customer') || goalLower.includes('churn')) {
    return [all[2], all[0], all[3], all[1]];
  }
  if (goalLower.includes('marketing') || goalLower.includes('campaign')) {
    return [all[3], all[0], all[2], all[1]];
  }
  return all;
}