import { NextResponse } from 'next/server';
import { createHash, randomBytes } from 'node:crypto';
import { config, db, SupabaseRequestError } from '@/lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RedeemBody = { code?: unknown; name?: unknown; platform?: unknown };

export async function POST(req: Request) {
  let body: RedeemBody;
  try {
    body = await req.json() as RedeemBody;
  } catch {
    return NextResponse.json({ ok: false, error: 'Body request harus berupa JSON yang valid.', errorCode: 'INVALID_JSON' }, { status: 400 });
  }

  const code = typeof body.code === 'string' ? body.code.trim() : '';
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
  const platform = typeof body.platform === 'string' ? body.platform.trim().slice(0, 40) || 'Android' : 'Android';
  if (!/^\d{6}$/.test(code) || !name) {
    return NextResponse.json({ ok: false, error: 'Kode 6 digit dan nama device wajib diisi.', errorCode: 'INVALID_PAIRING_INPUT' }, { status: 400 });
  }
  if (!config.supabaseUrl || !config.supabaseKey) {
    return NextResponse.json({ ok: false, error: 'Supabase belum dikonfigurasi di server.', errorCode: 'SUPABASE_NOT_CONFIGURED' }, { status: 503 });
  }

  try {
    const hash = createHash('sha256').update(code).digest('hex');
    const consumed = await db<string | null>('rpc/consume_wifi_agent_pairing_code', {
      method: 'POST',
      body: JSON.stringify({ p_code_hash: hash }),
    });
    if (!consumed) {
      return NextResponse.json({ ok: false, error: 'Kode salah, kedaluwarsa, atau sudah dipakai.', errorCode: 'PAIRING_CODE_INVALID' }, { status: 400 });
    }

    const agentId = `agent_${randomBytes(9).toString('hex')}`;
    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');

    await db<unknown>('wifi_agents', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        agent_id: agentId,
        name,
        platform,
        token_hash: tokenHash,
        approved: false,
        online: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }),
    });

    return NextResponse.json({ ok: true, agentId, agentToken: token, approved: false, message: 'Menunggu persetujuan admin.' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const status = error instanceof SupabaseRequestError ? error.status : 503;
    console.error('[pairing/redeem] Failed:', error instanceof Error ? error.message : String(error));
    return NextResponse.json({
      ok: false,
      error: 'Pairing gagal diproses oleh database.',
      errorCode: error instanceof SupabaseRequestError && error.code ? error.code : 'PAIRING_REDEEM_FAILED',
      detail: (error instanceof Error ? error.message : 'Koneksi database gagal.').slice(0, 240),
    }, { status: status >= 400 && status < 600 ? status : 503 });
  }
}
