// src/app/api/dashboards/[id]/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const dashboard = await prisma.dashboard.findFirst({
    where: { id: params.id, userId: user.id },
    include: {
      widgets: true,
      dataset: {
        select: { id: true, name: true, type: true, columns: true, rowCount: true },
      },
    },
  });

  if (!dashboard) return NextResponse.json({ error: 'Dashboard not found' }, { status: 404 });

  // If dashboard has a dataset, compute quick summary metrics
  let metrics = null;
  if (dashboard.datasetId) {
    metrics = await computeDashboardMetrics(dashboard.datasetId, dashboard.type);
  }

  return NextResponse.json({ data: { ...dashboard, metrics } });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json();
    const dashboard = await prisma.dashboard.findFirst({
      where: { id: params.id, userId: user.id },
    });
    if (!dashboard) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const updated = await prisma.dashboard.update({
      where: { id: params.id },
      data: {
        name: body.name ?? dashboard.name,
        description: body.description,
        goal: body.goal,
        config: body.config ?? dashboard.config,
      },
    });

    return NextResponse.json({ data: updated });
  } catch (err) {
    return NextResponse.json({ error: 'Update failed' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await prisma.dashboard.deleteMany({ where: { id: params.id, userId: user.id } });
  return NextResponse.json({ message: 'Deleted' });
}

// ─── METRICS AGGREGATION ──────────────────────────────────────────────────────

async function computeDashboardMetrics(datasetId: string, type: string) {
  const rows = await prisma.datasetRow.findMany({
    where: { datasetId },
    select: { data: true },
    take: 5000, // Cap for performance
  });

  const data = rows.map((r) => r.data as Record<string, unknown>);
  if (data.length === 0) return null;

  // Generic numeric aggregations
  const numericCols = Object.entries(data[0])
    .filter(([, v]) => typeof v === 'number')
    .map(([k]) => k);

  const aggregations: Record<string, { sum: number; avg: number; min: number; max: number }> = {};

  for (const col of numericCols.slice(0, 10)) {
    const vals = data.map((r) => Number(r[col])).filter((v) => !isNaN(v));
    if (vals.length === 0) continue;
    const sum = vals.reduce((a, b) => a + b, 0);
    aggregations[col] = {
      sum: Math.round(sum * 100) / 100,
      avg: Math.round((sum / vals.length) * 100) / 100,
      min: Math.min(...vals),
      max: Math.max(...vals),
    };
  }

  return {
    rowCount: data.length,
    aggregations,
    sample: data.slice(0, 10),
  };
}
