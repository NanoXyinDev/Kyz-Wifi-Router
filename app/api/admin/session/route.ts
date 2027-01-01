import { NextResponse } from 'next/server';
import {
  adminSessionCookie,
  authorizedAdminSession,
  clearAdminSessionCookie,
  config,
  createAdminSessionToken,
  safeEqual,
} from '@/lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isSecureRequest(req: Request) {
  return process.env.NODE_ENV === 'production' || new URL(req.url).protocol === 'https:';
}

export async function GET(req: Request) {
  const response = NextResponse.json({ authenticated: authorizedAdminSession(req) });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export async function POST(req: Request) {
  if (!config.adminSecret) {
    return NextResponse.json({ error: 'KYZ_ADMIN_SECRET belum dikonfigurasi di server.' }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Payload tidak valid.' }, { status: 400 });
  }

  const secret = body && typeof body === 'object' && 'secret' in body && typeof body.secret === 'string'
    ? body.secret
    : '';
  if (!secret || !safeEqual(secret, config.adminSecret)) {
    return NextResponse.json({ error: 'Admin secret tidak valid.' }, { status: 401 });
  }

  const response = NextResponse.json({ authenticated: true, expiresInSeconds: 8 * 60 * 60 });
  response.headers.set('Set-Cookie', adminSessionCookie(createAdminSessionToken(), isSecureRequest(req)));
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export async function DELETE(req: Request) {
  const response = NextResponse.json({ authenticated: false });
  response.headers.set('Set-Cookie', clearAdminSessionCookie(isSecureRequest(req)));
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
