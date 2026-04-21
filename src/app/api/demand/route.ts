// src/app/api/demand/route.ts
// Demand planning: import from CSV, run calculations, persist results

import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { calcDemand, normalizeInventoryRow, summarizeDemand } from '@/utils/demand';
import { parseCSV, parseExcel } from '@/utils/fileParser';
import { StockStatus } from '@prisma/client';

// ─── GET /api/demand ─────────────────────────────────────────────────────────
// List demand plans with summary

export async function GET(req: NextRequest) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const plans = await prisma.demandPlan.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: 'desc' },
    include: {
      _count: { select: { items: true } },
      items: {
        where: { status: { in: ['CRITICAL', 'WARNING'] } },
        orderBy: [{ status: 'asc' }, { monthlySales: 'desc' }],
        take: 10,
      },
    },
  });

  return NextResponse.json({ data: plans });
}

// ─── POST /api/demand ─────────────────────────────────────────────────────────
// Create a demand plan from a CSV/Excel upload OR from an existing dataset

export async function POST(req: NextRequest) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const contentType = req.headers.get('content-type') ?? '';

    let rawRows: Record<string, unknown>[] = [];
    let planName = 'Demand Plan';
    let datasetId: string | undefined;

    if (contentType.includes('multipart/form-data')) {
      // File upload path
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      planName = (formData.get('name') as string) || planName;

      if (!file) {
        return NextResponse.json({ error: 'No file provided' }, { status: 400 });
      }

      const ext = file.name.split('.').pop()?.toLowerCase();
      if (ext === 'csv') {
        const text = await file.text();
        rawRows = parseCSV(text).rows;
      } else if (ext === 'xlsx' || ext === 'xls') {
        const bytes = await file.arrayBuffer();
        rawRows = parseExcel(Buffer.from(bytes)).rows;
      } else {
        return NextResponse.json({ error: 'Unsupported file type' }, { status: 400 });
      }
    } else {
      // JSON path — use existing datasetId or inline rows
      const body = await req.json();
      planName = body.name ?? planName;
      datasetId = body.datasetId;

      if (datasetId) {
        const dbRows = await prisma.datasetRow.findMany({
          where: { datasetId },
          select: { data: true },
          take: 5000,
        });
        rawRows = dbRows.map((r) => r.data as Record<string, unknown>);
      } else if (Array.isArray(body.rows)) {
        rawRows = body.rows;
      } else {
        return NextResponse.json({ error: 'Provide a file, datasetId, or rows array' }, { status: 400 });
      }
    }

    if (rawRows.length === 0) {
      return NextResponse.json({ error: 'No data rows found' }, { status: 400 });
    }

    // Normalize + calculate
    const normalized = rawRows.map((r) => normalizeInventoryRow(r)).filter(Boolean);

    if (normalized.length === 0) {
      return NextResponse.json(
        {
          error:
            'Could not parse product data. Ensure columns: product_name, current_stock, monthly_sales, lead_time_days',
        },
        { status: 422 }
      );
    }

    const calculated = normalized.map((n) => calcDemand(n!));
    const summary = summarizeDemand(calculated);

    // Persist demand plan
    const plan = await prisma.demandPlan.create({
      data: {
        userId: user.id,
        datasetId: datasetId ?? null,
        name: planName,
      },
    });

    // Bulk insert items
    await prisma.inventoryItem.createMany({
      data: calculated.map((item) => ({
        demandPlanId: plan.id,
        productName: item.productName,
        currentStock: item.currentStock,
        monthlySales: item.monthlySales,
        leadTimeDays: item.leadTimeDays,
        safetyStockPct: item.safetyStockPct ?? 15,
        dailySales: item.dailySales,
        demandLeadTime: item.demandLeadTime,
        safetyStock: item.safetyStock,
        reorderPoint: item.reorderPoint,
        status: item.status as StockStatus,
      })),
    });

    // Create alerts for critical items
    if (summary.critical > 0) {
      await prisma.alert.createMany({
        data: summary.criticalProducts.slice(0, 10).map((p) => ({
          userId: user.id,
          demandPlanId: plan.id,
          type: 'STOCKOUT' as const,
          title: `Critical: ${p.productName}`,
          message: `Only ${p.currentStock} units left. Reorder point: ${p.reorderPoint}. Days until stockout: ${Math.ceil(p.daysUntilStockout)}.`,
          severity: 'CRITICAL' as const,
        })),
      });
    }

    return NextResponse.json(
      {
        data: {
          planId: plan.id,
          summary,
          items: calculated,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[demand POST]', err);
    return NextResponse.json({ error: 'Failed to process demand plan' }, { status: 500 });
  }
}
