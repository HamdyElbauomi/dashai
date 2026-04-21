// src/app/api/dashboards/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthUserFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { DashboardType } from '@prisma/client';

const CreateDashboardSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  goal: z.string().optional(),
  type: z.nativeEnum(DashboardType),
  datasetId: z.string().optional(),
  config: z.record(z.unknown()).optional(),
});

export async function GET(req: NextRequest) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const dashboards = await prisma.dashboard.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: 'desc' },
    include: {
      dataset: { select: { id: true, name: true, type: true } },
      _count: { select: { widgets: true } },
    },
  });

  return NextResponse.json({ data: dashboards });
}

export async function POST(req: NextRequest) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json();
    const parsed = CreateDashboardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0].message }, { status: 400 });
    }

    const dashboard = await prisma.dashboard.create({
      data: {
        userId: user.id,
        name: parsed.data.name,
        description: parsed.data.description,
        goal: parsed.data.goal,
        type: parsed.data.type,
        datasetId: parsed.data.datasetId,
        config: (parsed.data.config ?? {}) as object,
      },
    });

    return NextResponse.json({ data: dashboard }, { status: 201 });
  } catch (err) {
    console.error('[dashboards POST]', err);
    return NextResponse.json({ error: 'Failed to create dashboard' }, { status: 500 });
  }
}
