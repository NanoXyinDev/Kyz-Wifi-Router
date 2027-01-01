import { createHmac, timingSafeEqual } from 'node:crypto';

const env = (key: string) => process.env[key]?.trim() || '';
export const config = {
  telegramToken: env('TELEGRAM_BOT_TOKEN'),
  telegramOwnerId: env('TELEGRAM_OWNER_ID'),
  telegramSecret: env('TELEGRAM_WEBHOOK_SECRET'),
  agentSecret: env('AGENT_SHARED_SECRET'),
  adminSecret: env('KYZ_ADMIN_SECRET'),
  supabaseUrl: env('SUPABASE_URL').replace(/\/$/, ''),
  supabaseKey: env('SUPABASE_SERVICE_ROLE_KEY'),
  appUrl: env('APP_URL').replace(/\/$/, ''),
};
export function configured() { return ['TELEGRAM_BOT_TOKEN','TELEGRAM_OWNER_ID','TELEGRAM_WEBHOOK_SECRET','AGENT_SHARED_SECRET','SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','APP_URL'].filter(k => !env(k)); }
export function safeEqual(a: string, b: string) { const aa=Buffer.from(a), bb=Buffer.from(b); return aa.length===bb.length && timingSafeEqual(aa,bb); }
export function authorizedAgent(req: Request) { return !!config.agentSecret && safeEqual(req.headers.get('authorization') || '', `Bearer ${config.agentSecret}`); }
export async function db<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!config.supabaseUrl || !config.supabaseKey) throw new Error('Database belum dikonfigurasi');
  const response = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, { ...init, headers: { apikey: config.supabaseKey, Authorization: `Bearer ${config.supabaseKey}`, 'Content-Type':'application/json', ...(init.headers || {}) }, cache:'no-store' });
  const body = await response.text();
  if (!response.ok) throw new Error(`Database error ${response.status}: ${body.slice(0,300)}`);
  return (body ? JSON.parse(body) : null) as T;
}
export async function telegram(method: string, payload: unknown) {
  if (!config.telegramToken) throw new Error('TELEGRAM_BOT_TOKEN belum diatur');
  const r = await fetch(`https://api.telegram.org/bot${config.telegramToken}/${method}`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(payload), cache:'no-store', signal:AbortSignal.timeout(12000) });
  const data = await r.json();
  if (!r.ok || !data.ok) throw new Error(data.description || `Telegram HTTP ${r.status}`);
  return data.result;
}
export async function ownerMessage(text: string, reply_markup?: unknown) {
  if (!config.telegramOwnerId) return;
  return telegram('sendMessage', { chat_id:config.telegramOwnerId, text, ...(reply_markup ? {reply_markup}: {}) });
}
export function validTelegramSecret(req: Request) { return !!config.telegramSecret && safeEqual(req.headers.get('x-telegram-bot-api-secret-token') || '', config.telegramSecret); }

export function authorizedAdmin(req: Request) { return !!config.adminSecret && safeEqual(req.headers.get('x-kyz-admin-key') || '', config.adminSecret); }
