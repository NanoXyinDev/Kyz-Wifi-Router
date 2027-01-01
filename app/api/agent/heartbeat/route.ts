import { NextResponse } from 'next/server';
import { authorizedAgent, db } from '@/lib/server';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!authorizedAgent(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid heartbeat payload' }, { status: 400 });
  }

  const payload = body as Record<string, unknown>;
  const agentId = typeof payload.agent_id === 'string' ? payload.agent_id.trim() : '';
  if (!agentId || !/^[a-zA-Z0-9._:-]{1,80}$/.test(agentId)) {
    return NextResponse.json({ error: 'agent_id is required and must be valid' }, { status: 400 });
  }

  const latencyMs = typeof payload.latency_ms === 'number' && Number.isFinite(payload.latency_ms)
    ? Math.max(0, Math.min(60_000, Math.round(payload.latency_ms)))
    : null;
  const routerStatus = typeof payload.router_status === 'string'
    && ['connected', 'unverified', 'unavailable', 'error'].includes(payload.router_status)
    ? payload.router_status
    : 'unverified';
  const routerModel = typeof payload.router_model === 'string'
    ? payload.router_model.trim().slice(0, 100) || null
    : null;
  const updatedAt = new Date().toISOString();

  await db('wifi_agent_state', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      agent_id: agentId,
      online: true,
      router_status: routerStatus,
      router_model: routerModel,
      latency_ms: latencyMs,
      updated_at: updatedAt,
    }),
  });

  // Keep the registration row in sync when this heartbeat belongs to a paired agent.
  await db(`wifi_agents?agent_id=eq.${encodeURIComponent(agentId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ online: true, updated_at: updatedAt }),
  });

  return NextResponse.json({ ok: true, receivedAt: updatedAt, routerStatus });
}
