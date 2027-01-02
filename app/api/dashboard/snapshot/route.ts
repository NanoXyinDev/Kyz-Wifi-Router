import { NextResponse } from 'next/server';
import { authorizedAdminSession, db, SupabaseRequestError } from '@/lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type DeviceRow = {
  id: string;
  name: string;
  mac: string;
  ip: string | null;
  vendor: string | null;
  status: string;
  last_seen: string | null;
  updated_at: string;
};

type AgentRow = {
  agent_id: string;
  name: string;
  platform: string;
  approved: boolean;
  created_at: string;
  updated_at: string;
};

type AgentStateRow = {
  agent_id: string;
  online: boolean;
  router_status: string;
  router_model: string | null;
  latency_ms: number | null;
  updated_at: string;
};

type EventRow = {
  id: string;
  device_id: string | null;
  event_type: string;
  device_name: string;
  ip: string | null;
  mac: string;
  created_at: string;
};

export async function GET(req: Request) {
  if (!authorizedAdminSession(req)) {
    return NextResponse.json({ error: 'Admin key tidak valid.' }, { status: 401 });
  }

  try {
    const [devices, agents, agentStates, events] = await Promise.all([
      db<DeviceRow[]>('wifi_devices?select=id,name,mac,ip,vendor,status,last_seen,updated_at&order=last_seen.desc.nullslast&limit=250'),
      db<AgentRow[]>('wifi_agents?select=agent_id,name,platform,approved,created_at,updated_at&order=created_at.desc&limit=100'),
      db<AgentStateRow[]>('wifi_agent_state?select=agent_id,online,router_status,router_model,latency_ms,updated_at&order=updated_at.desc&limit=100'),
      db<EventRow[]>('wifi_device_events?select=id,device_id,event_type,device_name,ip,mac,created_at&order=created_at.desc&limit=30'),
    ]);

    const statesByAgent = new Map<string, AgentStateRow>(agentStates.map((state) => [state.agent_id, state] as const));
    const now = Date.now();
    const agentList = agents.map((agent) => {
      const state = statesByAgent.get(agent.agent_id);
      const lastHeartbeat = state?.updated_at ? Date.parse(state.updated_at) : 0;
      const online = Boolean(agent.approved && state?.online && Number.isFinite(lastHeartbeat) && now - lastHeartbeat <= 90_000);
      return {
        ...agent,
        online,
        last_seen: state?.updated_at ?? null,
        router_status: state?.router_status ?? 'unverified',
        router_model: state?.router_status === 'connected' ? state.router_model : null,
        latency_ms: state?.latency_ms ?? null,
      };
    });

    const approvedOnlineAgentIds = new Set(agentList.filter((agent) => agent.online).map((agent) => agent.agent_id));
    const latestState = agentStates
      .filter((state) => approvedOnlineAgentIds.has(state.agent_id))
      .sort((a, b) => Number(b.router_status === 'connected') - Number(a.router_status === 'connected')
        || Date.parse(b.updated_at) - Date.parse(a.updated_at))[0] ?? null;
    const latestAgentConnected = latestState !== null;
    const routerOnline = latestAgentConnected && latestState?.router_status === 'connected';

    const response = NextResponse.json({
      devices,
      agents: agentList,
      agentStates,
      events,
      agentConnected: latestAgentConnected,
      router: {
        online: routerOnline,
        status: latestAgentConnected ? latestState?.router_status ?? 'unverified' : 'offline',
        model: routerOnline ? latestState?.router_model ?? null : null,
        latencyMs: latestState?.latency_ms ?? null,
        lastHeartbeat: latestState?.updated_at ?? null,
      },
      generatedAt: new Date().toISOString(),
    });
    response.headers.set('Cache-Control', 'no-store, private');
    response.headers.set('Vary', 'Cookie');
    return response;
  } catch (cause) {
    const diagnostic = cause instanceof Error ? cause.message : String(cause);
    const detail = cause instanceof SupabaseRequestError
      ? `HTTP ${cause.status}${cause.code ? ` · ${cause.code}` : ''}: ${cause.message}`.slice(0, 320)
      : diagnostic.slice(0, 240);
    console.error('[dashboard/snapshot] Supabase read failed:', detail);
    const response = NextResponse.json(
      { error: 'Gagal membaca data KYZ dari Supabase.', errorCode: 'SUPABASE_READ_FAILED', detail, diagnosticsUrl: '/api/admin/diagnostics' },
      { status: 503 },
    );
    response.headers.set('Cache-Control', 'no-store, private');
    return response;
  }
}
