import { NextResponse } from 'next/server';
import { createHash, randomInt } from 'node:crypto';
import { authorizedAdminOrSession, config, db, SupabaseRequestError } from '@/lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!authorizedAdminOrSession(req)) {
    return NextResponse.json({ ok: false, error: 'Sesi admin tidak valid. Login ulang lalu coba lagi.', errorCode: 'ADMIN_SESSION_REQUIRED' }, { status: 401 });
  }

  if (!config.supabaseUrl || !config.supabaseKey) {
    return NextResponse.json({ ok: false, error: 'Supabase belum dikonfigurasi di Vercel.', errorCode: 'SUPABASE_NOT_CONFIGURED' }, { status: 503 });
  }

  let label = 'Android Agent';
  try {
    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const body: unknown = await req.json();
      if (body && typeof body === 'object' && 'label' in body && typeof body.label === 'string') {
        label = body.label.trim().slice(0, 80) || label;
      }
    }
  } catch {
    return NextResponse.json({ ok: false, error: 'Payload pairing tidak valid.', errorCode: 'INVALID_REQUEST_BODY' }, { status: 400 });
  }

  const code = String(randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  try {
    await db<unknown>('wifi_agent_pairing_codes', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        code_hash: createHash('sha256').update(code).digest('hex'),
        expires_at: expiresAt,
        used_at: null,
        created_at: new Date().toISOString(),
        label,
      }),
    });

    const response = NextResponse.json({ ok: true, code, expiresAt, expiresInSeconds: 300 });
    response.headers.set('Cache-Control', 'no-store, private');
    response.headers.set('Vary', 'Cookie');
    return response;
  } catch (error) {
    const status = error instanceof SupabaseRequestError ? error.status : 503;
    const detail = error instanceof SupabaseRequestError ? error.message : 'Koneksi database gagal atau timeout.';
    console.error('[pairing/create] Supabase insert failed:', error instanceof Error ? error.message : String(error));
    return NextResponse.json({
      ok: false,
      error: 'Gagal menyimpan pairing code ke Supabase.',
      errorCode: error instanceof SupabaseRequestError && error.code ? error.code : 'PAIRING_CREATE_FAILED',
      detail: detail.slice(0, 240),
    }, { status: status >= 400 && status < 600 ? status : 503 });
  }
}
