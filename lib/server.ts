import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const env = (key: string) => process.env[key]?.trim() || '';
export const config = {
  telegramToken: env('TELEGRAM_BOT_TOKEN'),
  telegramOwnerId: env('TELEGRAM_OWNER_ID'),
  telegramSecret: env('TELEGRAM_WEBHOOK_SECRET'),
  agentSecret: env('AGENT_SHARED_SECRET'),
  adminSecret: env('KYZ_ADMIN_SECRET'),
  supabaseUrl: env('SUPABASE_URL').replace(/\/$/, ''),
  // Prefer the current Supabase secret-key variable; keep the old name as a migration fallback.
  supabaseKey: env('SUPABASE_SECRET_KEY') || env('SUPABASE_SERVICE_ROLE_KEY'),
  appUrl: env('APP_URL').replace(/\/$/, ''),
};
export function configured() {
  const required = ['TELEGRAM_BOT_TOKEN','TELEGRAM_OWNER_ID','TELEGRAM_WEBHOOK_SECRET','AGENT_SHARED_SECRET','SUPABASE_URL','APP_URL'];
  const missing = required.filter((key) => !env(key));
  if (!env('SUPABASE_SECRET_KEY') && !env('SUPABASE_SERVICE_ROLE_KEY')) missing.push('SUPABASE_SECRET_KEY');
  return missing;
}
export function safeEqual(a: string, b: string) { const aa=Buffer.from(a), bb=Buffer.from(b); return aa.length===bb.length && timingSafeEqual(aa,bb); }
export function authorizedAgent(req: Request) { return !!config.agentSecret && safeEqual(req.headers.get('authorization') || '', `Bearer ${config.agentSecret}`); }
export class SupabaseRequestError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'SupabaseRequestError';
    this.status = status;
    this.code = code;
  }
}

export async function readExternalJson<T>(response: Response, serviceName: string): Promise<T> {
  const body = await response.text();
  if (!body.trim()) {
    throw new Error(`${serviceName} mengirim respons kosong (HTTP ${response.status}).`);
  }
  try {
    return JSON.parse(body) as T;
  } catch {
    throw new Error(`${serviceName} mengirim respons non-JSON (HTTP ${response.status}).`);
  }
}

export async function db<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!config.supabaseUrl || !config.supabaseKey) {
    throw new SupabaseRequestError(503, 'SUPABASE_URL atau SUPABASE_SECRET_KEY belum dikonfigurasi.');
  }
  if (config.supabaseKey.startsWith('sb_publishable_')) {
    throw new SupabaseRequestError(400, 'Key Supabase yang dipasang adalah publishable key. Backend KYZ memerlukan sb_secret_... atau legacy service_role key.');
  }

  const headers = new Headers(init.headers);
  headers.set('apikey', config.supabaseKey);
  headers.set('Accept', 'application/json');
  if (!headers.has('Content-Type') && init.body) headers.set('Content-Type', 'application/json');

  // New Supabase sb_secret_* keys are API keys, not JWTs: send them only via apikey.
  // Legacy service_role keys are JWTs and still require the Authorization bearer header.
  if (config.supabaseKey.startsWith('sb_secret_')) {
    headers.delete('Authorization');
  } else {
    headers.set('Authorization', `Bearer ${config.supabaseKey}`);
  }

  let response: Response;
  try {
    response = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
      ...init,
      headers,
      cache: 'no-store',
      signal: init.signal ?? AbortSignal.timeout(15_000),
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'network error';
    throw new SupabaseRequestError(503, `Tidak dapat menghubungi Supabase Data API: ${detail.slice(0, 180)}`);
  }

  const body = await response.text();
  if (!response.ok) {
    let message = body.slice(0, 500) || response.statusText || 'Supabase request gagal.';
    let code: string | undefined;
    if (body.trim()) {
      try {
        const parsed = JSON.parse(body) as { message?: unknown; code?: unknown; details?: unknown };
        if (typeof parsed.message === 'string') message = parsed.message;
        if (typeof parsed.code === 'string') code = parsed.code;
        if (typeof parsed.details === 'string' && parsed.details) message += ` (${parsed.details.slice(0, 180)})`;
      } catch {
        // Keep a bounded plain-text response when Supabase or its gateway returns non-JSON.
      }
    }
    throw new SupabaseRequestError(response.status, message, code);
  }

  // PostgREST uses 204/empty bodies for requests with Prefer: return=minimal.
  if (!body.trim()) return null as T;
  try {
    return JSON.parse(body) as T;
  } catch {
    throw new SupabaseRequestError(502, 'Supabase mengembalikan respons sukses yang bukan JSON. Periksa Data API dan response format.');
  }
}

export async function telegram<T = unknown>(method: string, payload: unknown): Promise<T> {
  if (!config.telegramToken) throw new Error('TELEGRAM_BOT_TOKEN belum diatur');
  const response = await fetch(`https://api.telegram.org/bot${config.telegramToken}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
  });
  const data = await readExternalJson<{ ok?: boolean; description?: string; result?: T }>(response, `Telegram ${method}`);
  if (!response.ok || !data.ok) throw new Error(data.description || `Telegram HTTP ${response.status}`);
  return data.result as T;
}
export async function ownerMessage(text: string, reply_markup?: unknown) {
  if (!config.telegramOwnerId) return;
  return telegram('sendMessage', { chat_id:config.telegramOwnerId, text, ...(reply_markup ? {reply_markup}: {}) });
}
export function validTelegramSecret(req: Request) { return !!config.telegramSecret && safeEqual(req.headers.get('x-telegram-bot-api-secret-token') || '', config.telegramSecret); }

export function authorizedAdmin(req: Request) { return !!config.adminSecret && safeEqual(req.headers.get('x-kyz-admin-key') || '', config.adminSecret); }


const ADMIN_SESSION_COOKIE = 'kyz_admin_session';
const ADMIN_SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;

function signAdminSession(payload: string) {
  if (!config.adminSecret) throw new Error('KYZ_ADMIN_SECRET belum dikonfigurasi');
  return createHmac('sha256', config.adminSecret).update(payload).digest('base64url');
}

export function createAdminSessionToken() {
  const payload = `${Date.now()}.${randomBytes(18).toString('base64url')}`;
  return `${payload}.${signAdminSession(payload)}`;
}

export function authorizedAdminSession(req: Request) {
  if (!config.adminSecret) return false;
  const cookieHeader = req.headers.get('cookie') || '';
  const cookie = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${ADMIN_SESSION_COOKIE}=`));
  if (!cookie) return false;

  const token = cookie.slice(ADMIN_SESSION_COOKIE.length + 1);
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [timestampText, nonce, signature] = parts;
  const timestamp = Number(timestampText);
  if (!Number.isFinite(timestamp) || !nonce || !signature) return false;
  const ageMs = Date.now() - timestamp;
  if (ageMs < -60_000 || ageMs > ADMIN_SESSION_MAX_AGE_SECONDS * 1000) return false;

  const payload = `${timestampText}.${nonce}`;
  try {
    return safeEqual(signature, signAdminSession(payload));
  } catch {
    return false;
  }
}

export function authorizedAdminOrSession(req: Request) {
  return authorizedAdmin(req) || authorizedAdminSession(req);
}

export function adminSessionCookie(token: string, secure: boolean) {
  return `${ADMIN_SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${ADMIN_SESSION_MAX_AGE_SECONDS}${secure ? '; Secure' : ''}`;
}

export function clearAdminSessionCookie(secure: boolean) {
  return `${ADMIN_SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;
}
