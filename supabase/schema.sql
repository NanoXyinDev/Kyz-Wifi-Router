create extension if not exists pgcrypto;
create table if not exists public.wifi_devices (
 id uuid primary key default gen_random_uuid(), mac text not null unique, name text not null,
 ip text, vendor text, status text not null default 'pending' check (status in ('pending','trusted','block_requested','blocked','offline')),
 last_seen timestamptz,
 updated_at timestamptz not null default now()
);
create table if not exists public.wifi_agent_state (
 agent_id text primary key, online boolean not null default false, router_status text not null default 'unverified',
 router_model text, latency_ms integer, updated_at timestamptz not null default now()
);
create table if not exists public.wifi_commands (
 id uuid primary key default gen_random_uuid(), device_id uuid references public.wifi_devices(id) on delete cascade,
 action text not null check(action in ('allow','block')), source text not null, status text not null default 'queued' check(status in ('queued','applied','failed','unsupported')),
 result_message text, created_at timestamptz not null default now(), processed_at timestamptz
);
alter table public.wifi_devices enable row level security;
alter table public.wifi_agent_state enable row level security;
alter table public.wifi_commands enable row level security;
-- No anon/authenticated policies: access is server-side only via service role.
create index if not exists wifi_commands_queue_idx on public.wifi_commands(status,created_at);


-- Audit log for first-seen devices. Read/write only through server-side service role.
create table if not exists public.wifi_device_events (
 id uuid primary key default gen_random_uuid(),
 device_id uuid references public.wifi_devices(id) on delete cascade,
 event_type text not null check (event_type in ('new_device_detected')),
 device_name text not null,
 ip text,
 mac text not null,
 created_at timestamptz not null default now()
);
alter table public.wifi_device_events enable row level security;
create index if not exists wifi_device_events_created_idx on public.wifi_device_events(created_at desc);

-- Real Android-agent pairing. Tokens are stored as SHA-256 hashes only.
create table if not exists public.wifi_agent_pairing_codes (
 id uuid primary key default gen_random_uuid(),
 code_hash text not null unique,
 label text,
 expires_at timestamptz not null,
 used_at timestamptz,
 created_at timestamptz not null default now()
);
create index if not exists wifi_agent_pairing_expiry_idx on public.wifi_agent_pairing_codes(expires_at) where used_at is null;
create table if not exists public.wifi_agents (
 agent_id text primary key,
 name text not null,
 platform text not null default 'Android',
 token_hash text not null,
 approved boolean not null default false,
 online boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.wifi_agent_pairing_codes enable row level security;
alter table public.wifi_agents enable row level security;

-- Atomic one-time code consumption prevents two phones redeeming the same code.
create or replace function public.consume_wifi_agent_pairing_code(p_code_hash text)
returns uuid language plpgsql security definer set search_path=public as $$
declare consumed_id uuid;
begin
 update public.wifi_agent_pairing_codes set used_at=now()
 where code_hash=p_code_hash and used_at is null and expires_at>now()
 returning id into consumed_id;
 return consumed_id;
end; $$;
revoke all on function public.consume_wifi_agent_pairing_code(text) from public, anon, authenticated;

-- Explicit server-role permissions; keep RLS enabled and do not add anon/authenticated policies.
grant usage on schema public to service_role;
grant select, insert, update, delete on table
  public.wifi_devices,
  public.wifi_agent_state,
  public.wifi_commands,
  public.wifi_device_events,
  public.wifi_agent_pairing_codes,
  public.wifi_agents
to service_role;
grant execute on function public.consume_wifi_agent_pairing_code(text) to service_role;

-- Refresh PostgREST's schema cache after the schema has been installed.
notify pgrst, 'reload schema';
