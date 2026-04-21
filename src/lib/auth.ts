// src/lib/auth.ts
// JWT-based authentication utilities

import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { prisma } from './prisma';

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET ?? 'fallback-secret-change-in-production'
);

const COOKIE_NAME = 'dashai_token';
const TOKEN_EXPIRY = '7d';

// ─── TOKEN MANAGEMENT ─────────────────────────────────────────────────────────

export async function createToken(userId: string): Promise<string> {
  return await new SignJWT({ userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(TOKEN_EXPIRY)
    .sign(JWT_SECRET);
}

export async function verifyToken(token: string): Promise<{ userId: string } | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return { userId: payload.userId as string };
  } catch {
    return null;
  }
}

// ─── SERVER-SIDE AUTH ─────────────────────────────────────────────────────────

/**
 * Get the authenticated user from the current request (Server Component / API Route)
 */
export async function getAuthUser() {
  const cookieStore = cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifyToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, email: true, name: true, createdAt: true },
  });

  return user;
}

/**
 * Get auth user from an API request (for API routes)
 */
export async function getAuthUserFromRequest(req: NextRequest) {
  // Try Authorization header first (Bearer token)
  const authHeader = req.headers.get('authorization');
  let token = authHeader?.replace('Bearer ', '');

  // Fall back to cookie
  if (!token) {
    token = req.cookies.get(COOKIE_NAME)?.value;
  }

  if (!token) return null;

  const payload = await verifyToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, email: true, name: true, createdAt: true },
  });

  return user;
}

export { COOKIE_NAME };
