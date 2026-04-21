// src/app/api/datasets/[id]/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// ─── GET /api/datasets/:id ────────────────────────────────────────────────────

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get('page') ?? '1');
  const pageSize = Math.min(parseInt(searchParams.get('pageSize') ?? '100'), 500);

  const dataset = await prisma.dataset.findFirst({
    where: { id: params.id, userId: user.id },
  });

  if (!dataset) return NextResponse.json({ error: 'Dataset not found' }, { status: 404 });

  const [rows, total] = await Promise.all([
    prisma.datasetRow.findMany({
      where: { datasetId: params.id },
      orderBy: { rowIndex: 'asc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.datasetRow.count({ where: { datasetId: params.id } }),
  ]);

  return NextResponse.json({
    data: {
      dataset,
      rows: rows.map((r) => r.data),
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    },
  });
}

// ─── DELETE /api/datasets/:id ─────────────────────────────────────────────────

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const dataset = await prisma.dataset.findFirst({
    where: { id: params.id, userId: user.id },
  });

  if (!dataset) return NextResponse.json({ error: 'Dataset not found' }, { status: 404 });

  await prisma.dataset.delete({ where: { id: params.id } });

  return NextResponse.json({ message: 'Dataset deleted' });
}
