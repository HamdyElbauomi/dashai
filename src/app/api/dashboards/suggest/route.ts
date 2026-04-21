// src/app/api/dashboards/suggest/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthUserFromRequest } from '@/lib/auth';
import { generateDashboardSuggestions } from '@/lib/ai';
import { prisma } from '@/lib/prisma';

const SuggestSchema = z.object({
  goal: z.string().min(3).max(500),
  dataDescription: z.string().optional(),
  datasetId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json();
    const parsed = SuggestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0].message }, { status: 400 });
    }

    const { goal, dataDescription, datasetId } = parsed.data;

    // Get column names from dataset if provided
    let columns: string[] = [];
    let autoDesc = dataDescription ?? '';

    if (datasetId) {
      const dataset = await prisma.dataset.findFirst({
        where: { id: datasetId, userId: user.id },
      });
      if (dataset) {
        const cols = dataset.columns as Array<{ name: string }>;
        columns = cols.map((c) => c.name);
        autoDesc = autoDesc || `${dataset.type} dataset with ${dataset.rowCount} rows`;
      }
    } else if (!autoDesc) {
      // Build description from all user datasets
      const datasets = await prisma.dataset.findMany({
        where: { userId: user.id },
        select: { type: true, rowCount: true, name: true },
        take: 5,
      });
      if (datasets.length > 0) {
        autoDesc = datasets.map((d) => `${d.name} (${d.type})`).join(', ');
      } else {
        autoDesc = 'general business data';
      }
    }

    const suggestions = await generateDashboardSuggestions(goal, autoDesc, columns);

    return NextResponse.json({ data: suggestions });
  } catch (err) {
    console.error('[suggest]', err);
    return NextResponse.json({ error: 'Failed to generate suggestions' }, { status: 500 });
  }
}
