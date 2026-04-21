// src/types/index.ts
// Shared TypeScript types across the application

// ─── AUTH ─────────────────────────────────────────────────────────────────────

export interface User {
  id: string;
  email: string;
  name?: string | null;
  createdAt: string;
}

export interface AuthSession {
  user: User;
  token: string;
}

// ─── DATASETS ─────────────────────────────────────────────────────────────────

export type DatasetType = 'SALES' | 'INVENTORY' | 'CUSTOMERS' | 'MARKETING' | 'PRODUCTS' | 'CUSTOM';

export interface ColumnDef {
  name: string;
  originalName: string;
  type: 'string' | 'number' | 'date' | 'boolean';
  sample: string | number | boolean | null;
  mapped?: string; // target field name after mapping
}

export interface Dataset {
  id: string;
  userId: string;
  name: string;
  description?: string | null;
  type: DatasetType;
  fileName: string;
  fileSize: number;
  rowCount: number;
  columns: ColumnDef[];
  createdAt: string;
  updatedAt: string;
}

export interface DatasetRow {
  id: string;
  datasetId: string;
  rowIndex: number;
  data: Record<string, unknown>;
}

// ─── DASHBOARDS ───────────────────────────────────────────────────────────────

export type DashboardType = 'SALES' | 'MARKETING' | 'CUSTOMERS' | 'INVENTORY' | 'OPERATIONS' | 'DEMAND_PLANNING' | 'CUSTOM';
export type WidgetType = 'KPI_CARD' | 'BAR_CHART' | 'LINE_CHART' | 'PIE_CHART' | 'AREA_CHART' | 'SCATTER_CHART' | 'TABLE';

export interface WidgetConfig {
  dataKey?: string;
  xKey?: string;
  yKey?: string;
  groupBy?: string;
  aggregation?: 'sum' | 'avg' | 'count' | 'max' | 'min';
  color?: string;
  format?: 'number' | 'currency' | 'percent';
  filter?: Record<string, unknown>;
}

export interface WidgetPosition {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Widget {
  id: string;
  dashboardId: string;
  type: WidgetType;
  title: string;
  config: WidgetConfig;
  position: WidgetPosition;
}

export interface DashboardConfig {
  dateRange?: { from?: string; to?: string };
  filters?: Record<string, unknown>;
  refreshInterval?: number;
}

export interface Dashboard {
  id: string;
  userId: string;
  datasetId?: string | null;
  name: string;
  description?: string | null;
  goal?: string | null;
  type: DashboardType;
  config: DashboardConfig;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
  widgets?: Widget[];
  dataset?: Dataset | null;
}

// ─── DASHBOARD SUGGESTIONS ────────────────────────────────────────────────────

export interface DashboardSuggestion {
  id: string;
  name: string;
  description: string;
  type: DashboardType;
  kpis: string[];
  decisions: string[];
  recommendedFor: DatasetType[];
  accentColor: string;
}

// ─── CHAT ─────────────────────────────────────────────────────────────────────

export type MessageRole = 'USER' | 'ASSISTANT';

export interface ChatMessageMetadata {
  suggestedDashboards?: string[];
  urgentAlerts?: number;
  actions?: Array<{ label: string; action: string; data?: unknown }>;
  chartData?: unknown;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: MessageRole;
  content: string;
  metadata?: ChatMessageMetadata | null;
  createdAt: string;
}

export interface ChatSession {
  id: string;
  userId: string;
  title: string;
  context?: Record<string, unknown> | null;
  messages?: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

// ─── DEMAND PLANNING ──────────────────────────────────────────────────────────

export type StockStatus = 'SAFE' | 'WARNING' | 'CRITICAL';

export interface InventoryItem {
  id: string;
  demandPlanId: string;
  productName: string;
  currentStock: number;
  monthlySales: number;
  leadTimeDays: number;
  safetyStockPct: number;
  // Calculated
  dailySales: number;
  demandLeadTime: number;
  safetyStock: number;
  reorderPoint: number;
  status: StockStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DemandPlan {
  id: string;
  userId: string;
  datasetId?: string | null;
  name: string;
  items?: InventoryItem[];
  createdAt: string;
  updatedAt: string;
}

// Raw CSV row before calculation
export interface RawInventoryRow {
  product_name: string;
  current_stock: number;
  monthly_sales: number;
  lead_time_days: number;
  safety_stock_pct?: number;
}

// ─── ALERTS ───────────────────────────────────────────────────────────────────

export type AlertType = 'STOCKOUT' | 'LOW_STOCK' | 'REORDER_NEEDED' | 'DATA_IMPORTED' | 'DASHBOARD_CREATED';
export type AlertSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface Alert {
  id: string;
  userId: string;
  demandPlanId?: string | null;
  type: AlertType;
  title: string;
  message: string;
  severity: AlertSeverity;
  isRead: boolean;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

// ─── API RESPONSES ────────────────────────────────────────────────────────────

export interface ApiResponse<T> {
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ─── FILE UPLOAD ──────────────────────────────────────────────────────────────

export interface ParsedFile {
  headers: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  preview: Record<string, unknown>[];
}

export interface ColumnMapping {
  sourceColumn: string;
  targetField: string;
  type: 'string' | 'number' | 'date' | 'boolean';
}
