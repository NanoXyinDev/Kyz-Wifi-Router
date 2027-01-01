import { NextResponse } from 'next/server';
import { authorizedAdminOrSession, db, SupabaseRequestError } from '@/lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!authorizedAdminOrSession(req)) return NextResponse.json({ error: 'Sesi admin tidak valid.' }, { status: 401 });
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'JSON tidak valid.' }, { status: 400 }); }
  if (!body || typeof body !== 'object' || !('agentId' in body) || typeof body.agentId !== 'string' || !body.agentId.trim()) {
    return NextResponse.json({ error: 'agentId wajib diisi.' }, { status: 400 });
  }
  try {
    await db<unknown>(`wifi_agents?agent_id=eq.${encodeURIComponent(body.agentId)}`, { method: 'DELETE' });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[pairing/revoke] Failed:', error instanceof Error ? error.message : String(error));
    const status = error instanceof SupabaseRequestError ? error.status : 503;
    return NextResponse.json({
      ok: false,
      error: 'Gagal menghapus agent.',
      errorCode: error instanceof SupabaseRequestError && error.code ? error.code : 'AGENT_REVOKE_FAILED',
      detail: (error instanceof Error ? error.message : 'Koneksi database gagal.').slice(0, 240),
    }, { status: status >= 400 && status < 600 ? status : 503 });
  }
}
