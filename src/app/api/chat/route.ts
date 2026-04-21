// src/app/api/chat/route.ts
// Secure server-side AI chat — NVIDIA API key never touches the client

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthUserFromRequest } from '@/lib/auth';
import { chatWithAI, type ChatContext } from '@/lib/ai';
import { prisma } from '@/lib/prisma';
import { summarizeDemand, calcDemandBatch, normalizeInventoryRow } from '@/utils/demand';

const ChatRequestSchema = z.object({
  sessionId: z.string().optional().nullable(),
  message: z.string().min(1, 'Message cannot be empty').max(2000),
  includeDataContext: z.boolean().default(true),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = ChatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0].message }, { status: 400 });
    }

    const { sessionId, message, includeDataContext } = parsed.data;

    // ─── Get or create chat session ───────────────────────────────────────────
    let session;
    if (sessionId) {
      session = await prisma.chatSession.findFirst({
        where: { id: sessionId, userId: user.id },
        include: {
          messages: {
            orderBy: { createdAt: 'asc' },
            take: 20, // Last 20 messages for context window
          },
        },
      });
    }

    if (!session) {
      session = await prisma.chatSession.create({
        data: {
          userId: user.id,
          title: message.slice(0, 60),
        },
        include: { messages: true },
      });
    }

    // ─── Build data context ───────────────────────────────────────────────────
    let context: ChatContext | undefined;

    if (includeDataContext) {
      context = await buildDataContext(user.id);
    }

    // ─── Build message history for AI ─────────────────────────────────────────
    const history = (session.messages ?? []).map((m) => ({
      role: m.role.toLowerCase() as 'user' | 'assistant',
      content: m.content,
    }));

    // ─── Call AI ──────────────────────────────────────────────────────────────
    const aiResponse = await chatWithAI(
      [...history, { role: 'user', content: message }],
      context
    );

    // ─── Persist both messages ─────────────────────────────────────────────────
    await prisma.chatMessage.createMany({
      data: [
        { sessionId: session.id, role: 'USER', content: message },
        { sessionId: session.id, role: 'ASSISTANT', content: aiResponse },
      ],
    });

    // Update session title if it's the first message
    if ((session.messages ?? []).length === 0) {
      await prisma.chatSession.update({
        where: { id: session.id },
        data: { title: message.slice(0, 60) },
      });
    }

    return NextResponse.json({
      data: {
        sessionId: session.id,
        message: aiResponse,
        context: context ? { hasData: true } : { hasData: false },
      },
    });
  } catch (err) {
    console.error('[chat]', err);
    return NextResponse.json({ error: 'Failed to process chat message' }, { status: 500 });
  }
}

// ─── GET chat history for a session ──────────────────────────────────────────

export async function GET(req: NextRequest) {
  try {
    const user = await getAuthUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get('sessionId');

    if (sessionId) {
      // Get single session with messages
      const session = await prisma.chatSession.findFirst({
        where: { id: sessionId, userId: user.id },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
      });
      return NextResponse.json({ data: session });
    }

    // List all sessions
    const sessions = await prisma.chatSession.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: 'desc' },
      take: 20,
      include: {
        messages: { take: 1, orderBy: { createdAt: 'desc' } },
        _count: { select: { messages: true } },
      },
    });

    return NextResponse.json({ data: sessions });
  } catch (err) {
    console.error('[chat GET]', err);
    return NextResponse.json({ error: 'Failed to load chat history' }, { status: 500 });
  }
}

// ─── CONTEXT BUILDER ──────────────────────────────────────────────────────────

async function buildDataContext(userId: string): Promise<ChatContext> {
  const context: ChatContext = {};

  // Get latest demand plan with items
  const demandPlan = await prisma.demandPlan.findFirst({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    include: {
      items: { take: 50, orderBy: { status: 'asc' } },
    },
  });

  if (demandPlan && demandPlan.items.length > 0) {
    const critical = demandPlan.items.filter((i) => i.status === 'CRITICAL');
    const warning  = demandPlan.items.filter((i) => i.status === 'WARNING');

    const criticalNames = critical.slice(0, 3).map((i) => i.productName).join(', ');

    context.demandAlerts = `${critical.length} products CRITICAL (${criticalNames}), ${warning.length} WARNING out of ${demandPlan.items.length} total.`;
  }

  // Get dataset summary
  const datasets = await prisma.dataset.findMany({
    where: { userId },
    select: { name: true, type: true, rowCount: true },
    take: 5,
    orderBy: { createdAt: 'desc' },
  });

  if (datasets.length > 0) {
    context.datasetSummary = datasets
      .map((d) => `${d.name} (${d.type}, ${d.rowCount} rows)`)
      .join('; ');
  }

  return context;
}