// src/app/api/demand/[id]/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { summarizeDemand } from '@/utils/demand';
import type { DemandCalcResult } from '@/utils/demand';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status'); // CRITICAL | WARNING | SAFE | all
  const search = searchParams.get('search') ?? '';
  const sortBy = searchParams.get('sortBy') ?? 'status';
  const sortDir = (searchParams.get('sortDir') ?? 'asc') as 'asc' | 'desc';

  const plan = await prisma.demandPlan.findFirst({
    where: { id: params.id, userId: user.id },
  });
  if (!plan) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const items = await prisma.inventoryItem.findMany({
    where: {
      demandPlanId: params.id,
      ...(status && status !== 'ALL' ? { status: status as 'SAFE' | 'WARNING' | 'CRITICAL' } : {}),
      ...(search ? { productName: { contains: search, mode: 'insensitive' } } : {}),
    },
    orderBy: validSort(sortBy, sortDir),
  });

  // Re-summarize from full item set (not filtered) for accurate counts
  const allItems = await prisma.inventoryItem.findMany({
    where: { demandPlanId: params.id },
    select: {
      productName: true, currentStock: true, monthlySales: true,
      leadTimeDays: true, safetyStockPct: true, dailySales: true,
      demandLeadTime: true, safetyStock: true, reorderPoint: true, status: true,
    },
  });

  const summary = {
    total: allItems.length,
    critical: allItems.filter((i) => i.status === 'CRITICAL').length,
    warning: allItems.filter((i) => i.status === 'WARNING').length,
    safe: allItems.filter((i) => i.status === 'SAFE').length,
  };

  return NextResponse.json({ data: { plan, items, summary } });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await prisma.demandPlan.deleteMany({ where: { id: params.id, userId: user.id } });
  return NextResponse.json({ message: 'Deleted' });
}

function validSort(field: string, dir: 'asc' | 'desc') {
  const allowed = ['productName', 'currentStock', 'monthlySales', 'reorderPoint', 'status', 'dailySales'];
  const f = allowed.includes(field) ? field : 'status';
  return { [f]: dir };
}
