import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { db, safeEqual, SupabaseRequestError } from '@/lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type AgentRow = { agent_id: string; name: string; approved: boolean; token_hash: string };

const noStore = { 'Cache-Control': 'no-store' };

// Device yang sudah pairing membuktikan identitasnya dengan token miliknya sendiri.
async function findDevice(req: Request) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  const agentId = req.headers.get('x-agent-id') || '';
  if (!token || !/^agent_[a-f0-9]{18}$/.test(agentId)) return null;

  const rows = await db<AgentRow[]>(`wifi_agents?agent_id=eq.${agentId}&select=agent_id,name,approved,token_hash&limit=1`);
  const agent = rows?.[0];
  const hash = createHash('sha256').update(token).digest('hex');
  return agent && safeEqual(hash, agent.token_hash) ? agent : null;
}

function failure(error: unknown) {
  console.error('[device/status] Failed:', error instanceof Error ? error.message : String(error));
  const status = error instanceof SupabaseRequestError ? error.status : 503;
  return NextResponse.json({ ok: false, error: 'Gagal menghubungi database.' }, { status: status >= 500 ? status : 503, headers: noStore });
}

function unauthorized() {
  return NextResponse.json({ ok: false, error: 'Device tidak dikenal atau sudah dihapus.' }, { status: 401, headers: noStore });
}

// Cek status persetujuan sekaligus kirim heartbeat.
export async function POST(req: Request) {
  try {
    const agent = await findDevice(req);
    if (!agent) return unauthorized();

    if (agent.approved) {
      const updatedAt = new Date().toISOString();
      await db('wifi_agent_state', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ agent_id: agent.agent_id, online: true, router_status: 'unverified', updated_at: updatedAt }),
      });
      await db(`wifi_agents?agent_id=eq.${agent.agent_id}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ online: true, updated_at: updatedAt }),
      });
    }

    return NextResponse.json({ ok: true, name: agent.name, approved: agent.approved }, { headers: noStore });
  } catch (error) {
    return failure(error);
  }
}

// Device memutuskan dirinya sendiri.
export async function DELETE(req: Request) {
  try {
    const agent = await findDevice(req);
    if (!agent) return unauthorized();

    await db(`wifi_agent_state?agent_id=eq.${agent.agent_id}`, { method: 'DELETE' });
    await db(`wifi_agents?agent_id=eq.${agent.agent_id}`, { method: 'DELETE' });
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch (error) {
    return failure(error);
  }
}
