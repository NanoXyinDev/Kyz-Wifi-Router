import { NextResponse } from 'next/server';
import { authorizedAdminOrSession, db, SupabaseRequestError } from '@/lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function failure(error: unknown, action: string) {
  console.error(`[pairing/agents] ${action} failed:`, error instanceof Error ? error.message : String(error));
  const status = error instanceof SupabaseRequestError ? error.status : 503;
  return NextResponse.json({
    ok: false,
    error: `Gagal ${action} data agent.`,
    errorCode: error instanceof SupabaseRequestError && error.code ? error.code : 'AGENT_DATABASE_ERROR',
    detail: (error instanceof Error ? error.message : 'Koneksi database gagal.').slice(0, 240),
  }, { status: status >= 400 && status < 600 ? status : 503 });
}

export async function GET(req: Request) {
  if (!authorizedAdminOrSession(req)) return NextResponse.json({ error: 'Sesi admin tidak valid.' }, { status: 401 });
  try {
    const agents = await db<unknown[]>('wifi_agents?select=agent_id,name,platform,approved,online,created_at,updated_at&order=created_at.desc');
    return NextResponse.json({ agents: agents ?? [] }, { headers: { 'Cache-Control': 'no-store, private' } });
  } catch (error) {
    return failure(error, 'membaca');
  }
}

export async function PATCH(req: Request) {
  if (!authorizedAdminOrSession(req)) return NextResponse.json({ error: 'Sesi admin tidak valid.' }, { status: 401 });
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'JSON tidak valid.' }, { status: 400 }); }
  if (!body || typeof body !== 'object' || !('agentId' in body) || typeof body.agentId !== 'string' || !('approved' in body) || typeof body.approved !== 'boolean') {
    return NextResponse.json({ error: 'agentId dan approved wajib valid.' }, { status: 400 });
  }
  try {
    await db<unknown>(`wifi_agents?agent_id=eq.${encodeURIComponent(body.agentId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ approved: body.approved, updated_at: new Date().toISOString() }),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return failure(error, 'memperbarui');
  }
}
