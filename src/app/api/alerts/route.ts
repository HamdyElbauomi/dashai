// src/app/api/alerts/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET(req: NextRequest) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const unreadOnly = searchParams.get('unread') === 'true';

  const alerts = await prisma.alert.findMany({
    where: {
      userId: user.id,
      ...(unreadOnly ? { isRead: false } : {}),
    },
    orderBy: [{ severity: 'asc' }, { createdAt: 'desc' }],
    take: 50,
  });

  const unreadCount = await prisma.alert.count({
    where: { userId: user.id, isRead: false },
  });

  return NextResponse.json({ data: { alerts, unreadCount } });
}

// Mark alerts as read
export async function PATCH(req: NextRequest) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json();
  const ids: string[] = body.ids ?? [];

  if (ids.length === 0) {
    // Mark all as read
    await prisma.alert.updateMany({
      where: { userId: user.id },
      data: { isRead: true },
    });
  } else {
    await prisma.alert.updateMany({
      where: { userId: user.id, id: { in: ids } },
      data: { isRead: true },
    });
  }

  return NextResponse.json({ message: 'Alerts marked as read' });
}
