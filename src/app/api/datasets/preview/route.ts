// src/app/api/datasets/preview/route.ts
// Quick preview parse for Excel files (CSV is parsed client-side)

import { NextRequest, NextResponse } from 'next/server';
import { parseExcel } from '@/utils/fileParser';
import { getAuthUserFromRequest } from '@/lib/auth';

export async function POST(req: NextRequest) {
  const user = await getAuthUserFromRequest(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    if (!file) return NextResponse.json({ error: 'No file' }, { status: 400 });

    const bytes = await file.arrayBuffer();
    const parsed = parseExcel(Buffer.from(bytes));

    return NextResponse.json({
      data: {
        headers: parsed.headers,
        rows: parsed.rows,
        rowCount: parsed.rowCount,
        preview: parsed.preview,
      },
    });
  } catch (err) {
    return NextResponse.json({ error: 'Parse failed' }, { status: 500 });
  }
}
