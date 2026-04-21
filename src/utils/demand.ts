// src/utils/demand.ts
// Core demand planning calculation logic
// All calculations are pure functions — easy to test and reuse

import type { RawInventoryRow, InventoryItem, StockStatus } from '@/types';

// ─── CALCULATION CORE ─────────────────────────────────────────────────────────

export interface DemandCalcInput {
  productName: string;
  currentStock: number;
  monthlySales: number;
  leadTimeDays: number;
  safetyStockPct?: number; // e.g. 15 means 15%
}

export interface DemandCalcResult extends DemandCalcInput {
  dailySales: number;
  demandLeadTime: number;
  safetyStock: number;
  reorderPoint: number;
  status: StockStatus;
  daysUntilStockout: number;
  recommendedOrderQty: number;
}

/**
 * Calculate all demand planning metrics for a single product.
 *
 * Formulas:
 *   dailySales       = monthlySales / 30
 *   demandLeadTime   = dailySales × leadTimeDays
 *   safetyStock      = demandLeadTime × (safetyStockPct / 100)
 *   reorderPoint     = demandLeadTime + safetyStock
 *   status           = CRITICAL if stock ≤ reorderPoint
 *                      WARNING  if stock ≤ reorderPoint × 1.3
 *                      SAFE     otherwise
 *   daysUntilStockout = currentStock / dailySales
 */
export function calcDemand(input: DemandCalcInput): DemandCalcResult {
  const safetyPct = input.safetyStockPct ?? 15;

  const dailySales = input.monthlySales / 30;
  const demandLeadTime = dailySales * input.leadTimeDays;
  const safetyStock = demandLeadTime * (safetyPct / 100);
  const reorderPoint = demandLeadTime + safetyStock;
  const daysUntilStockout = dailySales > 0 ? input.currentStock / dailySales : Infinity;

  // Recommended order: enough to cover 2× lead time demand + safety stock, minus current stock
  const targetStock = demandLeadTime * 2 + safetyStock;
  const recommendedOrderQty = Math.max(0, Math.ceil(targetStock - input.currentStock));

  let status: StockStatus;
  if (input.currentStock <= reorderPoint) {
    status = 'CRITICAL';
  } else if (input.currentStock <= reorderPoint * 1.3) {
    status = 'WARNING';
  } else {
    status = 'SAFE';
  }

  return {
    ...input,
    safetyStockPct: safetyPct,
    dailySales: round2(dailySales),
    demandLeadTime: round2(demandLeadTime),
    safetyStock: round2(safetyStock),
    reorderPoint: round2(reorderPoint),
    daysUntilStockout: round2(daysUntilStockout),
    recommendedOrderQty,
    status,
  };
}

/**
 * Run demand calculations across an array of raw rows (from CSV/DB).
 */
export function calcDemandBatch(rows: DemandCalcInput[]): DemandCalcResult[] {
  return rows.map(calcDemand);
}

// ─── CSV ROW NORMALIZER ───────────────────────────────────────────────────────

/**
 * Convert a raw CSV/Excel row (with flexible column names) into a normalized
 * DemandCalcInput. Supports common header variations.
 */
export function normalizeInventoryRow(
  row: Record<string, unknown>,
  mapping?: Record<string, string>
): DemandCalcInput | null {
  // Field aliases — users may name columns differently
  const get = (aliases: string[]): unknown => {
    if (mapping) {
      for (const [src, target] of Object.entries(mapping)) {
        if (aliases.includes(target)) {
          return row[src];
        }
      }
    }
    for (const alias of aliases) {
      const found = Object.entries(row).find(
        ([k]) => k.toLowerCase().replace(/[\s_-]/g, '') === alias.toLowerCase().replace(/[\s_-]/g, '')
      );
      if (found !== undefined) return found[1];
    }
    return undefined;
  };

  const productName = String(
    get(['product_name', 'productname', 'product', 'name', 'item', 'sku']) ?? ''
  ).trim();

  const currentStock = toNum(get(['current_stock', 'currentstock', 'stock', 'quantity', 'qty', 'on_hand']));
  const monthlySales = toNum(get(['monthly_sales', 'monthlysales', 'sales', 'monthly_demand', 'demand']));
  const leadTimeDays = toNum(get(['lead_time_days', 'leadtimedays', 'lead_time', 'leadtime', 'delivery_days', 'days']));
  const safetyStockPct = toNum(
    get(['safety_stock_pct', 'safetystockpct', 'safety_stock', 'safety_pct', 'buffer_pct']),
    15
  );

  if (!productName || isNaN(currentStock) || isNaN(monthlySales) || isNaN(leadTimeDays)) {
    return null;
  }

  return { productName, currentStock, monthlySales, leadTimeDays, safetyStockPct };
}

// ─── SUMMARY STATS ────────────────────────────────────────────────────────────

export interface DemandSummary {
  total: number;
  critical: number;
  warning: number;
  safe: number;
  totalStockValue: number;
  criticalProducts: DemandCalcResult[];
  topRiskByVelocity: DemandCalcResult[];
}

export function summarizeDemand(items: DemandCalcResult[]): DemandSummary {
  const critical = items.filter((i) => i.status === 'CRITICAL');
  const warning  = items.filter((i) => i.status === 'WARNING');
  const safe     = items.filter((i) => i.status === 'SAFE');

  // Top risky = critical items sorted by highest monthly sales (highest revenue impact)
  const topRiskByVelocity = [...critical]
    .sort((a, b) => b.monthlySales - a.monthlySales)
    .slice(0, 5);

  const totalStockValue = items.reduce((sum, i) => sum + i.currentStock * (i.monthlySales / 30), 0);

  return {
    total: items.length,
    critical: critical.length,
    warning: warning.length,
    safe: safe.length,
    totalStockValue: round2(totalStockValue),
    criticalProducts: critical,
    topRiskByVelocity,
  };
}

// ─── REORDER MESSAGE ──────────────────────────────────────────────────────────

export function getReorderMessage(item: DemandCalcResult): string {
  if (item.status === 'CRITICAL') {
    if (item.daysUntilStockout < 1) {
      return `⛔ Stockout imminent! Order ${item.recommendedOrderQty} units immediately.`;
    }
    return `🔴 Order ${item.recommendedOrderQty} units now — ${Math.ceil(item.daysUntilStockout)} days of stock remaining.`;
  }
  if (item.status === 'WARNING') {
    return `🟡 Approaching reorder point. Consider ordering ${item.recommendedOrderQty} units within ${Math.ceil(item.daysUntilStockout - item.leadTimeDays)} days.`;
  }
  return `🟢 Stock is healthy for ~${Math.ceil(item.daysUntilStockout)} days.`;
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function toNum(val: unknown, fallback = NaN): number {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  return isNaN(n) ? fallback : n;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
