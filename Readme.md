<div align="center">

# KYZ WiFi Manager PRO

**Network visibility · Android Agent pairing · Telegram alerts · APK Center**

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org/)
[![Supabase](https://img.shields.io/badge/Database-Supabase-3FCF8E?logo=supabase)](https://supabase.com/)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel-black?logo=vercel)](https://vercel.com/)
[![GitHub Actions](https://img.shields.io/badge/CI-GitHub_Actions-2088FF?logo=githubactions)](https://github.com/features/actions)

[Dashboard](https://kyz-wifi-router.vercel.app/) · [Repository](https://github.com/NanoXyinDev/Kyz-Wifi-Router) · [Issues](https://github.com/NanoXyinDev/Kyz-Wifi-Router/issues)

</div>

---

## Contents

- [Overview](#overview)
- [Current capabilities](#current-capabilities)
- [Architecture](#architecture)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Environment variables](#environment-variables)
- [Supabase setup](#supabase-setup)
- [Vercel deployment](#vercel-deployment)
- [Telegram bot setup](#telegram-bot-setup)
- [Android Agent and pairing](#android-agent-and-pairing)
- [Agent API](#agent-api)
- [APK Center](#apk-center)
- [Router compatibility](#router-compatibility)
- [Security](#security)
- [Troubleshooting](#troubleshooting)
- [Development checks](#development-checks)
- [Project status](#project-status)

## Overview

KYZ WiFi Manager PRO is a Next.js dashboard and server-side integration foundation for monitoring device observations associated with a single-owner home network, currently targeting the FiberHome HG6145D2.

The application uses Supabase for persistence, Telegram for owner notifications and command requests, Vercel for deployment, and GitHub Actions for the Web-to-APK build workflow.

> **Important:** The current APK workflow creates a WebView wrapper for the website. It is not the native Android Local Agent. The native agent, verified router integration, and complete per-agent authentication flow are separate work.

## Current capabilities

- Responsive admin dashboard.
- Supabase-backed device, agent, heartbeat, and event records.
- No seeded demo device or agent rows in the dashboard.
- Automatic dashboard refresh after admin authentication.
- New-device alarms based on newly received database events.
- Server-side first-seen device event records.
- Telegram owner alerts for first-seen devices.
- Telegram webhook with secret-header validation and owner-ID authorization.
- Telegram commands: `/start`, `/help`, `/status`, `/devices`, `/pending`.
- Telegram inline Allow/Block decisions stored as queued agent commands.
- Android Agent bridge endpoints for heartbeat, device sync, command polling, and acknowledgement.
- Admin-only pairing-code creation and agent approval/revocation APIs.
- Admin-only APK Center for dispatching the Web-to-APK GitHub Actions workflow.
- Server-side handling of application secrets.

### Current limitations

- The dashboard does not directly log in to or control the FiberHome router.
- Allow/Block decisions are queued requests; they do not prove that a router rule was applied.
- The Android WebView APK does not scan the LAN or operate as a background monitoring agent.
- Pairing API support exists on the website/backend, but the Android APK does not yet implement the complete native pairing and per-agent token lifecycle.
- Agent bridge endpoints currently use the shared `AGENT_SHARED_SECRET`; production per-agent token verification remains separate work.

## Architecture

```text
                         ┌─────────────────────┐
                         │     Admin Browser   │
                         │   Next.js Dashboard │
                         └──────────┬──────────┘
                                    │ HTTPS
                         ┌──────────▼──────────┐
                         │    Vercel / Next.js │
                         │ Dashboard + API     │
                         └──────┬────────┬─────┘
                                │        │
                      ┌─────────▼─┐  ┌───▼──────────┐
                      │ Supabase  │  │ Telegram Bot │
                      │ Database  │  │ Webhook/API  │
                      └───────────┘  └──────────────┘

                         GitHub Actions
                               │
                         Android WebView
                            APK build

       Native Android Local Agent and verified router adapter:
                    separate implementation
```

## Requirements

- Node.js 20.9 or newer.
- npm.
- A Supabase project.
- A Telegram bot created through [@BotFather](https://t.me/BotFather).
- A Vercel project with a stable HTTPS deployment URL.
- A GitHub repository with GitHub Actions enabled.
- A native Android Local Agent implementation for actual LAN monitoring.

## Quick start

Clone the repository and install dependencies:

```bash
git clone https://github.com/NanoXyinDev/Kyz-Wifi-Router.git
cd Kyz-Wifi-Router
npm install
```

Create a local environment file:

```bash
cp .env.example .env.local
```

Add the required environment variables to `.env.local`, then start the development server:

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

On Windows PowerShell, copy the example environment file with:

```powershell
Copy-Item .env.example .env.local
```

Never commit `.env.local` or real credentials.

## Environment variables

Configure variables in Vercel under **Project → Settings → Environment Variables**. Use Production and, when needed, Preview.

| Variable | Purpose |
|---|---|
| `APP_URL` | Exact deployed HTTPS URL, without a trailing slash |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side Supabase service-role key; never expose to the browser |
| `TELEGRAM_BOT_TOKEN` | Telegram bot token from BotFather |
| `TELEGRAM_OWNER_ID` | Numeric Telegram user ID allowed to control the bot |
| `TELEGRAM_WEBHOOK_SECRET` | Secret used to validate Telegram webhook requests |
| `AGENT_SHARED_SECRET` | Bearer secret for the current Android Agent bridge endpoints |
| `KYZ_ADMIN_SECRET` | Admin login secret exchanged for an HttpOnly session cookie |
| `CRON_SECRET` | Secret protecting setup/status operations |
| `GITHUB_ACTIONS_TOKEN` | GitHub fine-grained token used by the server to dispatch/read workflow and release data |
| `GITHUB_REPOSITORY` | Optional repository override; default: `NanoXyinDev/Kyz-Wifi-Router` |

### Secret handling

- Use the exact environment variable names expected by the deployed source code.
- Do not add `NEXT_PUBLIC_` to private keys or tokens.
- Do not put secrets in source files, README examples, screenshots, browser code, or client-side configuration.
- Use separate random values for each secret.
- After changing Vercel environment variables, redeploy the application.
- Rotate credentials that have been exposed.

Generate a random secret in PowerShell:

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

## Supabase setup

1. Open your Supabase project.
2. Open **SQL Editor**.
3. Execute the SQL in `supabase/schema.sql`.
4. Copy the project URL into `SUPABASE_URL`.
5. Configure the server-side key expected by the current application source as `SUPABASE_SERVICE_ROLE_KEY`.
6. Keep the key server-side only.
7. Redeploy Vercel after updating environment variables.

The dashboard reads these tables:

- `wifi_devices`
- `wifi_agents`
- `wifi_agent_state`
- `wifi_device_events`

Pairing also uses:

- `wifi_agent_pairing_codes`
- `consume_wifi_agent_pairing_code` SQL function

A successful diagnostics response with zero rows is a healthy database connection; it means no records have been received yet.

Do not create public `anon` or `authenticated` policies that expose these internal tables. Keep Row Level Security enabled and access the tables through authorized server-side code.

## Vercel deployment

1. Import `NanoXyinDev/Kyz-Wifi-Router` into Vercel.
2. Select the `main` branch.
3. Set the Root Directory to the repository root (`./`) where `package.json` is located.
4. Select the Next.js framework preset.
5. Configure the environment variables listed above.
6. Deploy.
7. After changing environment variables, trigger a new deployment.

The production dashboard is:

[https://kyz-wifi-router.vercel.app/](https://kyz-wifi-router.vercel.app/)

## Telegram bot setup

1. Create a bot through [@BotFather](https://t.me/BotFather).
2. Configure `TELEGRAM_BOT_TOKEN`.
3. Set `TELEGRAM_OWNER_ID` to the numeric ID of the authorized owner.
4. Generate a unique `TELEGRAM_WEBHOOK_SECRET`.
5. Configure `CRON_SECRET`.
6. Deploy the application before registering the webhook.

Register the webhook from Windows CMD (replace the placeholders locally):

```cmd
curl -X POST "https://YOUR-DOMAIN.vercel.app/api/telegram/setup" -H "Authorization: Bearer YOUR_CRON_SECRET"
```

Check webhook status:

```cmd
curl "https://YOUR-DOMAIN.vercel.app/api/telegram/status" -H "Authorization: Bearer YOUR_CRON_SECRET"
```

The status response should report `matchesProject: true`.

Supported bot commands:

| Command | Function |
|---|---|
| `/start` | Start the bot |
| `/help` | Show supported commands |
| `/status` | Show system status |
| `/devices` | List known devices |
| `/pending` | Show pending decisions |

Telegram inline Allow/Block actions create queued decisions. They do not directly change the router configuration.

## Android Agent and pairing

### Current website-side pairing flow

1. Sign in to the admin dashboard using `KYZ_ADMIN_SECRET`.
2. Open the **Agents** section.
3. Select **Tambah device**.
4. The backend creates a one-time six-digit pairing code with a five-minute validity period.
5. The future native Android Agent redeems the code through `POST /api/pairing/redeem`.
6. The newly registered agent remains pending until approved by the owner.
7. The owner approves or revokes the agent through the pairing management API.

### Pairing redemption request

```http
POST /api/pairing/redeem
Content-Type: application/json
```

```json
{
  "code": "123456",
  "name": "Android Device",
  "platform": "Android"
}
```

The API returns an agent ID and a one-time-displayed agent token when redemption succeeds. The native Android application must store the token securely.

### Pairing management

List registered agents:

```http
GET /api/pairing/agents
x-kyz-admin-key: YOUR_KYZ_ADMIN_SECRET
```

Approve an agent:

```http
PATCH /api/pairing/agents
Content-Type: application/json
x-kyz-admin-key: YOUR_KYZ_ADMIN_SECRET
```

```json
{
  "agentId": "AGENT_ID",
  "approved": true
}
```

Revoke an agent:

```http
POST /api/pairing/revoke
Content-Type: application/json
x-kyz-admin-key: YOUR_KYZ_ADMIN_SECRET
```

```json
{
  "agentId": "AGENT_ID"
}
```

Pairing-code redemption is consumed atomically by the `consume_wifi_agent_pairing_code` SQL function so that a code cannot be redeemed by two agents concurrently.

> **Pairing boundary:** The website/backend supports code generation, redemption, and agent administration. The current WebView APK does not yet implement the native Android pairing client or complete per-agent heartbeat authentication.

## Agent API

The current bridge endpoints require:

```http
Authorization: Bearer YOUR_AGENT_SHARED_SECRET
```

### Heartbeat

```http
POST /api/agent/heartbeat
Content-Type: application/json
```

```json
{
  "agent_id": "android-home",
  "latency_ms": 120
}
```

### Device synchronization

```http
POST /api/agent/devices
Content-Type: application/json
```

```json
{
  "devices": [
    {
      "name": "Android Phone",
      "mac": "AA:BB:CC:DD:EE:FF",
      "ip": "192.168.1.10",
      "vendor": "Example"
    }
  ]
}
```

### Poll queued commands

```http
GET /api/agent/commands
```

### Acknowledge a command

```http
POST /api/agent/ack
Content-Type: application/json
```

```json
{
  "id": "COMMAND_UUID",
  "result": "applied",
  "message": "Optional result detail"
}
```

Allowed result values:

- `applied`
- `failed`
- `unsupported`

The Agent must acknowledge the actual result. Never report `applied` unless the requested operation was truly applied and verified.

A production native Agent still needs secure token storage, per-agent authentication, local network discovery, foreground-service lifecycle handling, reconnect/backoff behavior, and a verified router adapter.

## APK Center

The admin dashboard includes an APK Center that can dispatch:

```text
.github/workflows/build-web-apk.yml
```

The workflow builds an Android WebView wrapper for an HTTPS website and publishes a GitHub Release containing:

```text
kyz-wifi-manager.apk
```

### GitHub token

Create a fine-grained personal access token restricted to:

- Resource owner: `NanoXyinDev`
- Repository: `Kyz-Wifi-Router`
- Actions: Read and write
- Contents: Read and write (needed for publishing a release)
- Metadata: Read-only

Store the token in Vercel as:

```text
GITHUB_ACTIONS_TOKEN
```

Optionally configure:

```text
GITHUB_REPOSITORY=NanoXyinDev/Kyz-Wifi-Router
```

Do not use a token that has been exposed. Revoke exposed tokens and create a replacement.

### Build from GitHub

1. Ensure `.github/workflows/build-web-apk.yml` exists on the default branch.
2. Ensure GitHub Actions is enabled for the repository.
3. Configure the Vercel GitHub token environment variable.
4. Redeploy Vercel.
5. Sign in to the admin dashboard.
6. Open **APK Center**.
7. Enter the HTTPS website URL, app name, package ID, and version.
8. Start the build and follow the GitHub Actions run.
9. When the workflow completes, download the APK from the workflow artifact or published release.

### APK limitation

This APK is a WebView wrapper for the website. It does not:

- Discover devices on the local network.
- Log in to the FiberHome router.
- Apply router Allow/Block rules.
- Run the native Android monitoring foreground service.
- Complete the native Android Agent pairing lifecycle.

The native Local Agent is a separate application deliverable.

## Router compatibility

Target router:

```text
FiberHome HG6145D2
```

The router firmware/API has not been verified by this project. The server does not claim to log in to the router, discover devices directly from it, or apply access-control rules.

Until a firmware-specific adapter is implemented and tested:

- Device records are observations received by the backend.
- Allow/Block decisions remain queued commands.
- A queued command is not proof of a router change.
- Do not expose the router administration interface to the public internet.

## Security

- Keep Supabase service-role credentials on the server only.
- Keep Telegram bot tokens and GitHub tokens on the server only.
- Never expose secrets through `NEXT_PUBLIC_*` variables.
- Use HTTPS for deployed endpoints.
- Keep Supabase Row Level Security enabled.
- Restrict Telegram commands and callbacks to the configured owner ID.
- Use distinct secrets for admin sessions, Telegram webhook validation, Agent access, and cron/setup routes.
- Rotate any credential that has appeared in chat, logs, screenshots, or public commits.
- Do not commit `.env.local`, private keys, signing keystores, or generated credentials.
- MAC addresses can change because of device MAC randomization and should not be treated as permanent identity.
- Add rate limiting and monitoring before exposing the service to a wider audience.

## Troubleshooting

| Problem | What to check |
|---|---|
| `NEXT_NO_VERSION` | Confirm `package.json` is in Vercel's Root Directory and includes `next` in dependencies. |
| `HTTP 401: Invalid API key` | Check the Supabase key name used by the deployed source, key value, project URL, and server-only configuration. |
| Dashboard cannot read KYZ data | Open `/api/admin/diagnostics` after signing in and inspect the table checks. |
| Pairing code creation fails | Check `KYZ_ADMIN_SECRET`, Supabase schema, pairing table, and pairing RPC diagnostics. |
| Workflow not found | Confirm `.github/workflows/build-web-apk.yml` exists on the repository's default branch with the exact filename. |
| GitHub API returns `403` | Check token repository access and the required Actions/Contents permissions for the requested endpoint. |
| APK is not available | Run the workflow successfully and confirm the release asset was published. |
| APK shows a blank page | Check that the configured website URL is HTTPS and publicly reachable. |
| Agent heartbeat is missing | The WebView wrapper is not the native Agent; a separate Agent implementation must send heartbeat requests. |
| Router device blocking does not work | A verified firmware-specific router adapter is not included yet. |

### Supabase diagnostics

After deployment:

1. Sign in to the admin dashboard.
2. Open `/api/admin/diagnostics` in the same browser session.
3. Review the table and pairing RPC checks.
4. If the schema is outdated, apply the current `supabase/schema.sql` in Supabase SQL Editor.
5. Review Vercel Function Logs for bounded server-side error details.

The diagnostics endpoint does not return secret values.

## Development checks

Run the available checks locally:

```bash
npm run typecheck
npm run lint
npm run build
```

A successful local build does not prove that external Supabase, Telegram, GitHub, Android Agent, or router integrations work. Test those integrations in their intended environments.

## Project status

| Component | Status |
|---|---|
| Next.js admin dashboard | Implemented |
| Supabase persistence | Implemented |
| Telegram webhook and owner commands | Implemented |
| First-seen device events and alerts | Implemented |
| Website-side pairing code API | Implemented |
| Agent approval/revocation API | Implemented |
| Shared-secret Agent bridge endpoints | Implemented |
| GitHub Actions WebView APK workflow | Workflow file required on default branch |
| Native Android Local Agent | Not included |
| Complete native pairing client | Not included |
| Per-agent heartbeat token verification | Not complete |
| Verified FiberHome router adapter | Not included |
| Actual router Allow/Block enforcement | Not included |

---

<div align="center">

**KYZ WiFi Manager PRO**

Built for controlled, owner-operated network visibility.

[Open Dashboard](https://kyz-wifi-router.vercel.app/) · [View Source](https://github.com/NanoXyinDev/Kyz-Wifi-Router)

</div>
