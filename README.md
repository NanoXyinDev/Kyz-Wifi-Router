# KYZ WiFi Manager PRO

Next.js 16 dashboard and server-side integration foundation for a single-owner FiberHome HG6145D2 network. New device records are shown with their database status. Router Allow/Block controls are intentionally not exposed in the web dashboard until a firmware-specific adapter can be verified. A queued Block command is **not proof** that the router has blocked a device.

## What is implemented

- Responsive admin dashboard that reads device, agent, heartbeat and event records from Supabase; no seeded demo device/agent rows are rendered.
- New Device Alarm driven only by newly received `wifi_device_events`; browser sound can be toggled, muted and dismissed. No simulated device alarm button is shown.
- Server-side audit records for first-seen devices in `wifi_device_events`; first-seen devices also trigger the configured Telegram owner alert.
- Telegram webhook endpoint with Telegram secret-header validation and exact owner-ID authorization.
- Telegram commands: `/start`, `/help`, `/status`, `/devices`, `/pending`.
- Inline Allow/Block callbacks. Decisions are stored as queued agent commands; the router is not changed by Telegram itself.
- Supabase server-side persistence for device observations, agent heartbeat and command queue.
- Android-agent HTTP bridge endpoints: heartbeat, device sync, command polling and command acknowledgement.
- Secrets are server-only; no service-role key or bot token is sent to the browser.

## Requirements

- Node.js 20.9+ and npm.
- Supabase project.
- Telegram bot created with BotFather.
- Vercel deployment with a stable HTTPS URL.
- Android agent implementation on the home LAN (not included as an APK in this project).

## Local run

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set all environment variables in `.env.local`, then open `http://localhost:3000`.

## Supabase setup

1. Open Supabase SQL Editor.
2. Run `supabase/schema.sql`.
3. Copy Project URL to `SUPABASE_URL` and the **service_role** key to `SUPABASE_SERVICE_ROLE_KEY`.
4. Keep the service-role key server-side only. Do not create public RLS policies for these tables.

## Vercel environment variables

Set these in Project → Settings → Environment Variables, for Production (and Preview if required):

| Variable | Purpose |
|---|---|
| `APP_URL` | Exact deployed HTTPS URL, no trailing slash |
| `TELEGRAM_BOT_TOKEN` | BotFather token |
| `TELEGRAM_OWNER_ID` | Numeric Telegram user ID of the only permitted owner |
| `TELEGRAM_WEBHOOK_SECRET` | Random secret used by Telegram webhook header |
| `AGENT_SHARED_SECRET` | Separate random bearer secret for Android Agent |
| `KYZ_ADMIN_SECRET` | Admin login secret; exchanged for an HttpOnly session cookie |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role key; server only |
| `CRON_SECRET` | Separate random secret protecting setup/status routes |

Generate distinct secrets in PowerShell:

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

After changing Vercel environment variables, redeploy.

## Register Telegram webhook from Windows CMD

After deployment succeeds and `/api/telegram/webhook` exists, run (replace placeholders locally; do not share the token):

```cmd
curl -X POST "https://YOUR-DOMAIN.vercel.app/api/telegram/setup" -H "Authorization: Bearer YOUR_CRON_SECRET"
```

Check registration:

```cmd
curl "https://YOUR-DOMAIN.vercel.app/api/telegram/status" -H "Authorization: Bearer YOUR_CRON_SECRET"
```

`matchesProject` must be `true`. The setup route calls Telegram `setWebhook` itself and sets the secret token.

## Android Local Agent API contract

All agent endpoints require `Authorization: Bearer AGENT_SHARED_SECRET`.

- `POST /api/agent/heartbeat` JSON: `{"agent_id":"android-home","latency_ms":120}`
- `POST /api/agent/devices` JSON: `{"devices":[{"name":"Phone","mac":"AA:BB:CC:DD:EE:FF","ip":"192.168.1.10","vendor":"Example"}]}`
- `GET /api/agent/commands` returns queued decisions.
- `POST /api/agent/ack` JSON: `{"id":"COMMAND_UUID","result":"applied|failed|unsupported","message":"optional detail"}`

Agent must poll with bounded intervals, apply only actions supported by a verified router adapter, and acknowledge the actual outcome. Never report `applied` unless the router confirms it. Implement Android foreground-service lifecycle, secure pairing, reconnect/backoff and local discovery in a separately built Android app; this repository does not contain that app.

## Real dashboard data and admin session

The dashboard does not seed or render sample devices or agents. It reads `wifi_devices`, `wifi_agents`, `wifi_agent_state`, and `wifi_device_events` through the authenticated `/api/dashboard/snapshot` endpoint. It polls every 10 seconds after an admin signs in. The `KYZ_ADMIN_SECRET` is exchanged once for an HMAC-signed, HttpOnly, SameSite=Strict session cookie with an 8-hour lifetime; browser polling and pairing actions use the cookie rather than resending the admin secret.

New Device Alarm is triggered only when a newly received event ID appears after the dashboard has established its initial baseline. Historical events do not replay as alarms on initial page load. The sound is generated in the browser and may require the owner to interact with the page before audio playback is permitted. The dashboard shows empty states when no real rows have been received. The Android APK and firmware-specific router adapter are still not included.

## Router support boundary

The FiberHome HG6145D2 firmware/API has not been inspected or verified here. The bridge deliberately does not log in to the router or claim to discover/block devices. Until a firmware-specific adapter is implemented and tested, device sync is only an observation feed and Block remains a queued request. Do not expose router admin UI to the public internet.

## Security notes

- Rotate any secret that has been exposed.
- Never put secrets in `NEXT_PUBLIC_*` variables.
- Use HTTPS only. Keep Supabase RLS enabled and do not grant anon/authenticated table access.
- Telegram commands and callbacks are restricted to the configured owner ID.
- MAC randomization can change device identity; MAC is not a permanent identity.
- Add rate limiting/monitoring at the deployment edge before exposing to a wider audience.

## Verification

Run `npm run typecheck`, `npm run lint`, and `npm run build`. Live Telegram, Supabase and router behavior require real credentials and a deployed environment; a successful local build does not prove those external integrations work.

## Dashboard interaction boundary

The web dashboard currently supports database-backed device/agent/event viewing, agent pairing-code generation, agent approval/revocation, automatic refresh, and browser alarms from real database events. It intentionally does not offer router Allow/Block buttons because a verified FiberHome router adapter and native Android agent are not included yet.

Telegram Bot API inline keyboard buttons do **not** support custom background or text colors. Telegram controls their appearance in each client; use clear labels and emoji rather than claiming custom colors are supported.

## Real pairing API (website/backend)
1. Set `KYZ_ADMIN_SECRET` to a long random secret in Vercel Environment Variables. Keep it server-only.
2. Run the updated `supabase/schema.sql` in Supabase SQL Editor.
3. Sign in to the admin dashboard using `KYZ_ADMIN_SECRET`. The site creates an HttpOnly admin session cookie. In Agents, click **Tambah device**. A one-time six-digit code valid for five minutes is returned.
4. The future Android APK must POST to `/api/pairing/redeem` with JSON `{ "code": "123456", "name": "Samsung A07", "platform": "Android 17" }`. The API returns an agent ID and one-time-displayed agent token. Store that token securely on Android.
5. The new agent is pending approval. Use the Agents API `PATCH /api/pairing/agents` with `{ "agentId": "...", "approved": true }` and the admin header `x-kyz-admin-key`.
6. Admin listing: `GET /api/pairing/agents` with `x-kyz-admin-key`. Revoke: `POST /api/pairing/revoke` with `{ "agentId": "..." }`.

Important: This implements website-side code generation and redemption API, not the Android APK or per-agent heartbeat authentication. The current agent endpoints still use `AGENT_SHARED_SECRET`; per-agent token verification and the APK must be implemented before production multi-agent trust is complete. Do not expose `KYZ_ADMIN_SECRET` in frontend environment variables or public source.

Pairing-code redemption is consumed atomically by the `consume_wifi_agent_pairing_code` SQL function so a code cannot be redeemed by two agents concurrently. The function is called only from the server using the Supabase service-role key.
