// src/app/api/auth/logout/route.ts
import { NextResponse } from 'next/server';
import { COOKIE_NAME } from '@/lib/auth';

export async function POST() {
  const response = NextResponse.json({ message: 'Logged out' });
  response.cookies.delete(COOKIE_NAME);
  return response;
}
