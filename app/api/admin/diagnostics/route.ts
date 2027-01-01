import { NextResponse } from 'next/server';
import { authorizedAdminSession, config, db, SupabaseRequestError } from '@/lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Check = { ok: boolean; status?: number; code?: string; message?: string };

function describeError(error: unknown): Check {
  const message = error instanceof Error ? error.message : String(error);
  const statusMatch = message.match(/Database error (\d{3})/);
  const jsonMatch = message.match(/Database error \d{3}: (\{[\s\S]*\})/);
  let code: string | undefined = error instanceof SupabaseRequestError ? error.code : undefined;
  let status: number | undefined = error instanceof SupabaseRequestError ? error.status : undefined;
  let safeMessage = message.slice(0, 240);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[1]) as { code?: unknown; message?: unknown; details?: unknown };
      if (typeof parsed.code === 'string') code = parsed.code;
      if (typeof parsed.message === 'string') safeMessage = parsed.message.slice(0, 240);
    } catch { /* Keep the bounded original message. */ }
  }
  return {
    ok: false,
    ...(status !== undefined ? { status } : statusMatch ? { status: Number(statusMatch[1]) } : {}),
    ...(code ? { code } : {}),
    message: safeMessage,
  };
}

async function checkTable(path: string): Promise<Check> {
  try {
    await db<unknown[]>(path);
    return { ok: true, status: 200, message: 'Table bisa dibaca.' };
  } catch (error) {
    return describeError(error);
  }
}

export async function GET(req: Request) {
  if (!authorizedAdminSession(req)) {
    return NextResponse.json({ error: 'Admin session tidak valid.' }, { status: 401 });
  }

  const supabaseKeyType = !config.supabaseKey
    ? 'missing'
    : config.supabaseKey.startsWith('sb_secret_')
      ? 'secret_key'
      : config.supabaseKey.startsWith('sb_publishable_')
        ? 'publishable_key'
        : config.supabaseKey.startsWith('eyJ')
          ? 'legacy_jwt_key'
          : 'unknown';
  const envChecks = {
    supabaseUrlPresent: Boolean(config.supabaseUrl),
    supabaseUrlFormat: /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(config.supabaseUrl),
    serviceRoleKeyPresent: Boolean(config.supabaseKey),
    serviceRoleKeyType: supabaseKeyType,
    serviceRoleKeyValidType: supabaseKeyType === 'secret_key' || supabaseKeyType === 'legacy_jwt_key',
  };

  const tables = {
    wifi_devices: await checkTable('wifi_devices?select=id&limit=1'),
    wifi_agents: await checkTable('wifi_agents?select=agent_id&limit=1'),
    wifi_agent_state: await checkTable('wifi_agent_state?select=agent_id&limit=1'),
    wifi_device_events: await checkTable('wifi_device_events?select=id&limit=1'),
    wifi_agent_pairing_codes: await checkTable('wifi_agent_pairing_codes?select=id&limit=1'),
  };

  let pairingRpc: Check;
  try {
    await db<unknown>('rpc/consume_wifi_agent_pairing_code', {
      method: 'POST',
      body: JSON.stringify({ p_code_hash: '0'.repeat(64) }),
    });
    pairingRpc = { ok: true, status: 200, message: 'Fungsi RPC dapat dipanggil.' };
  } catch (error) {
    pairingRpc = describeError(error);
  }

  const ok = envChecks.supabaseUrlPresent
    && envChecks.supabaseUrlFormat
    && envChecks.serviceRoleKeyPresent
    && envChecks.serviceRoleKeyValidType
    && Object.values(tables).every((check) => check.ok)
    && pairingRpc.ok;
  const response = NextResponse.json({
    ok,
    checkedAt: new Date().toISOString(),
    env: envChecks,
    supabaseAuthMode: supabaseKeyType === 'secret_key' ? 'apikey-only' : supabaseKeyType === 'legacy_jwt_key' ? 'apikey-and-bearer' : 'invalid-or-missing',
    tables,
    pairingRpc,
    note: 'Tidak ada URL project, API key, atau nilai secret yang dikembalikan.',
  });
  response.headers.set('Cache-Control', 'no-store, private');
  response.headers.set('Vary', 'Cookie');
  return response;
}
