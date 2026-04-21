# DashAI — AI-Powered Dashboard Builder

A production-ready SaaS platform for business intelligence, AI-guided dashboard building, and demand planning.

---

## 🏗️ Architecture Overview

```
dashai/
├── prisma/
│   ├── schema.prisma          # Full DB schema (Users, Datasets, Dashboards, DemandPlans, Alerts)
│   └── seed.ts                # Demo data seeder
├── public/
│   ├── sample_inventory.csv   # 22-product demo inventory
│   ├── sample_sales.csv       # Multi-month sales data
│   └── sample_customers.csv   # Customer analytics data
└── src/
    ├── app/
    │   ├── (auth)/            # Login / Register (no sidebar)
    │   │   ├── login/page.tsx
    │   │   └── register/page.tsx
    │   ├── (dashboard)/       # Protected app routes (with sidebar)
    │   │   ├── layout.tsx     # Auth guard + sidebar wrapper
    │   │   ├── assistant/     # AI Chat with NVIDIA NIM
    │   │   ├── upload/        # CSV/Excel upload + column preview
    │   │   ├── suggest/       # AI dashboard suggestions flow
    │   │   ├── builder/       # Dashboard list + detail with Recharts
    │   │   ├── demand/        # Demand planning table + alerts
    │   │   └── settings/      # Profile + API config
    │   └── api/
    │       ├── auth/          # register / login / logout / me
    │       ├── chat/          # NVIDIA NIM proxy (secure, server-side)
    │       ├── datasets/      # Upload, parse, persist CSV/Excel
    │       ├── dashboards/    # CRUD + AI suggest endpoint
    │       ├── demand/        # Import, calculate, persist demand plans
    │       └── alerts/        # Alerts CRUD
    ├── components/
    │   ├── ui/                # Badge, Modal, Spinner, EmptyState, Tabs, etc.
    │   └── layout/            # Sidebar navigation
    ├── hooks/useApi.ts        # Typed fetch hook
    ├── lib/
    │   ├── ai.ts              # NVIDIA NIM client (OpenAI-compatible SDK)
    │   ├── auth.ts            # JWT creation + verification
    │   ├── prisma.ts          # Prisma singleton
    │   └── utils.ts           # cn, formatNumber, formatCurrency, etc.
    ├── store/authStore.ts     # Zustand auth state (persisted)
    ├── types/index.ts         # All TypeScript interfaces
    └── utils/
        ├── demand.ts          # Pure demand calc functions + normalizer
        └── fileParser.ts      # CSV (PapaParse) + Excel (xlsx) parsers
```

---

## ⚡ Quick Start

### 1. Clone and install

```bash
git clone <repo>
cd dashai
npm install
```

### 2. Set up environment

```bash
cp .env.example .env.local
```

Edit `.env.local`:

```env
# PostgreSQL (local or Supabase)
DATABASE_URL="postgresql://postgres:password@localhost:5432/dashai"

# JWT secret (run: openssl rand -base64 32)
JWT_SECRET="your-32-char-secret-here"

# NVIDIA NIM API key (get from https://integrate.api.nvidia.com)
NVIDIA_API_KEY="nvapi-xxxxxxxxxxxxxxxxxxxx"
NVIDIA_BASE_URL="https://integrate.api.nvidia.com/v1"
NVIDIA_MODEL="meta/llama-3.1-70b-instruct"
```

### 3. Set up PostgreSQL

**Option A — Local PostgreSQL:**
```bash
# macOS
brew install postgresql@15
brew services start postgresql@15
createdb dashai

# Ubuntu/Debian
sudo apt install postgresql
sudo -u postgres createdb dashai
```

**Option B — Docker:**
```bash
docker run --name dashai-db \
  -e POSTGRES_DB=dashai \
  -e POSTGRES_PASSWORD=password \
  -p 5432:5432 \
  -d postgres:15
```

**Option C — Supabase (cloud, free tier):**
1. Create project at [supabase.com](https://supabase.com)
2. Copy the connection string from Settings > Database
3. Paste into `DATABASE_URL` in `.env.local`

### 4. Run database migrations

```bash
# Generate Prisma client
npm run db:generate

# Push schema to database
npm run db:push

# Seed with demo data
npm run db:seed
```

### 5. Start the dev server

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000)

**Demo credentials:**
- Email: `demo@dashai.com`
- Password: `demo123`

---

## 🔑 Getting an NVIDIA NIM API Key

1. Go to [https://integrate.api.nvidia.com](https://integrate.api.nvidia.com)
2. Sign up / log in
3. Navigate to **API Keys** and create a new key
4. Paste it as `NVIDIA_API_KEY` in `.env.local`

The app works without an API key — the chat will return a 500 error but all other features (upload, demand planning, dashboards) work fully.

**Alternative providers** — Since NVIDIA NIM uses the OpenAI-compatible API, you can swap to:
- OpenAI: set `NVIDIA_BASE_URL=https://api.openai.com/v1` and `NVIDIA_API_KEY=sk-...`
- Anthropic: set `NVIDIA_BASE_URL=https://api.anthropic.com/v1`
- Local Ollama: set `NVIDIA_BASE_URL=http://localhost:11434/v1` and `NVIDIA_API_KEY=ollama`

---

## 📊 Using the App

### Step 1: Upload Data
Go to **Data Upload** and upload one of the sample files from `public/`:
- `sample_inventory.csv` → for demand planning
- `sample_sales.csv` → for sales dashboards
- `sample_customers.csv` → for customer analytics

### Step 2: Run Demand Planning
Go to **Demand Planning** and click **Import Inventory**. Upload `sample_inventory.csv`. The system will:
- Auto-calculate daily sales, demand during lead time, safety stock, reorder point
- Flag products as CRITICAL / WARNING / SAFE
- Create alerts for critical items

### Step 3: Get Dashboard Suggestions
Go to **Suggest Dashboards**, describe your goal (e.g. "prevent stockouts"), and let AI suggest the right dashboards based on your uploaded data.

### Step 4: Build a Dashboard
Click **Build Dashboard** on any suggestion. The dashboard will load your real data and display KPI cards, bar/line/area charts, and a data table.

### Step 5: Chat with AI
Go to **AI Assistant** and ask questions like:
- "Which products are at risk of stockout?"
- "What dashboard should I build for my sales team?"
- "Explain reorder point calculation"

---

## 🗄️ Database Schema Summary

| Table | Description |
|-------|-------------|
| `User` | Auth — email, hashed password |
| `Dataset` | Uploaded file metadata (name, type, columns, rowCount) |
| `DatasetRow` | Individual parsed rows (JSON) |
| `Dashboard` | Dashboard config + linked dataset |
| `Widget` | Chart/KPI widgets per dashboard |
| `ChatSession` | Chat conversation container |
| `ChatMessage` | Individual messages (USER / ASSISTANT) |
| `DemandPlan` | Container for a demand planning run |
| `InventoryItem` | Product with all calculated demand fields |
| `Alert` | Stockout / reorder alerts |

---

## 🧮 Demand Planning Formulas

```
Daily Sales       = monthly_sales / 30
Demand Lead Time  = daily_sales × lead_time_days
Safety Stock      = demand_lead_time × (safety_stock_pct / 100)
Reorder Point     = demand_lead_time + safety_stock

Status:
  CRITICAL → current_stock ≤ reorder_point
  WARNING  → current_stock ≤ reorder_point × 1.3
  SAFE     → current_stock > reorder_point × 1.3
```

---

## 🚀 Production Deployment

### Vercel (recommended)

```bash
npm install -g vercel
vercel --prod
```

Set environment variables in Vercel dashboard:
- `DATABASE_URL` (use Supabase or Neon for serverless-compatible Postgres)
- `JWT_SECRET`
- `NVIDIA_API_KEY`

### Docker

```bash
docker build -t dashai .
docker run -p 3000:3000 --env-file .env.local dashai
```

---

## 📦 Key Dependencies

| Package | Purpose |
|---------|---------|
| `next` 14 | Full-stack React framework |
| `@prisma/client` | Type-safe database ORM |
| `openai` | NVIDIA NIM API client (OpenAI-compatible) |
| `papaparse` | Client-side CSV parsing |
| `xlsx` | Server-side Excel parsing |
| `recharts` | React charts library |
| `zustand` | Lightweight state management |
| `jose` | JWT creation and verification |
| `bcryptjs` | Password hashing |
| `zod` | Request validation |
| `lucide-react` | Icons |
| `tailwindcss` | Utility-first CSS |

---

## 🔒 Security Notes

- **API keys** are stored server-side only in environment variables — never sent to the browser
- **Passwords** are hashed with bcrypt (12 rounds)
- **JWT tokens** are stored in httpOnly cookies (not localStorage)
- **User isolation** — all queries filter by `userId` to prevent cross-user data access
- **Input validation** — all API routes use Zod schemas

---

## 📝 CSV Format Guide

### Inventory (Demand Planning)
```csv
product_name,current_stock,monthly_sales,lead_time_days,safety_stock_pct
Widget A,100,300,7,15
Widget B,20,150,14,20
```

### Sales
```csv
date,product_name,category,revenue,units_sold,region
2024-01-01,Product A,Electronics,5000,50,North
```

### Customers
```csv
customer_id,name,plan,monthly_revenue,churn_risk,nps_score
C001,Acme Corp,Enterprise,2500,Low,9
```

The column mapper in the upload UI will auto-detect and let you remap any column names.
