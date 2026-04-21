// src/app/api/datasets/route.ts
// Dataset CRUD: upload CSV/Excel, list, persist rows

import { NextRequest, NextResponse } from 'next/server';
import { getAuthUserFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { parseCSV, parseExcel, inferColumns, detectDatasetType } from '@/utils/fileParser';
import { DatasetType } from '@prisma/client';

// ─── GET /api/datasets ────────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const datasets = await prisma.dataset.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      type: true,
      fileName: true,
      fileSize: true,
      rowCount: true,
      columns: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({ data: datasets });
}

// ─── POST /api/datasets ───────────────────────────────────────────────────────
// Accepts multipart/form-data with a "file" field

export async function POST(req: NextRequest) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const datasetName = (formData.get('name') as string) || '';
    const datasetType = (formData.get('type') as string) || '';
    const mappingRaw = formData.get('mapping') as string | null;
    const columnMapping: Record<string, string> = mappingRaw ? JSON.parse(mappingRaw) : {};

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // Size check (10MB default)
    const maxSize = parseInt(process.env.MAX_FILE_SIZE ?? '10485760');
    if (file.size > maxSize) {
      return NextResponse.json({ error: `File too large. Max ${maxSize / 1024 / 1024}MB` }, { status: 413 });
    }

    // Parse file
    const ext = file.name.split('.').pop()?.toLowerCase();
    let parsed;

    if (ext === 'csv') {
      const text = await file.text();
      parsed = parseCSV(text);
    } else if (ext === 'xlsx' || ext === 'xls') {
      const bytes = await file.arrayBuffer();
      parsed = parseExcel(Buffer.from(bytes));
    } else {
      return NextResponse.json({ error: 'Unsupported file type. Use CSV or Excel.' }, { status: 400 });
    }

    if (parsed.rowCount === 0) {
      return NextResponse.json({ error: 'File is empty or has no valid rows' }, { status: 400 });
    }

    const columns = inferColumns(parsed.headers, parsed.rows);
    const detectedType = detectDatasetType(parsed.headers) as DatasetType;
    const finalType = (datasetType || detectedType) as DatasetType;

    // Persist dataset metadata
    const dataset = await prisma.dataset.create({
      data: {
        userId: user.id,
        name: datasetName || file.name.replace(/\.[^.]+$/, ''),
        type: finalType,
        fileName: file.name,
        fileSize: file.size,
        rowCount: parsed.rowCount,
        columns: columns as unknown as object,
      },
    });

    // Persist rows in batches (avoid hitting DB limits)
    const BATCH_SIZE = 500;
    for (let i = 0; i < parsed.rows.length; i += BATCH_SIZE) {
      const batch = parsed.rows.slice(i, i + BATCH_SIZE);
      await prisma.datasetRow.createMany({
        data: batch.map((row, j) => ({
          datasetId: dataset.id,
          rowIndex: i + j,
          data: row as object,
        })),
      });
    }

    return NextResponse.json(
      { data: { ...dataset, preview: parsed.preview } },
      { status: 201 }
    );
  } catch (err) {
    console.error('[datasets POST]', err);
    return NextResponse.json({ error: 'Failed to upload dataset' }, { status: 500 });
  }
}
