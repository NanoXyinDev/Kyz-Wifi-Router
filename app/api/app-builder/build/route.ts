import { NextResponse } from 'next/server';
import { authorizedAdminSession } from '@/lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULT_REPOSITORY = 'NanoXyinDev/Kyz-Wifi-Router';
const WORKFLOW_FILE = 'build-web-apk.yml';

function jsonError(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status });
}

function validPackageId(value: string) {
  return value.length <= 180 && /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,5}$/.test(value);
}

export async function POST(request: Request) {
  if (!authorizedAdminSession(request)) return jsonError(401, 'Sesi admin tidak valid. Login ulang.');

  const token = process.env.GITHUB_ACTIONS_TOKEN?.trim();
  if (!token) return jsonError(503, 'GITHUB_ACTIONS_TOKEN belum diisi di Vercel.');

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'Body request harus berupa JSON yang valid.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return jsonError(400, 'Payload builder tidak valid.');

  const input = body as Record<string, unknown>;
  const appName = typeof input.appName === 'string' ? input.appName.trim() : '';
  const siteUrl = typeof input.siteUrl === 'string' ? input.siteUrl.trim() : '';
  const packageId = typeof input.packageId === 'string' ? input.packageId.trim() : '';
  const versionName = typeof input.versionName === 'string' ? input.versionName.trim() : '1.0.0';

  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]{2,39}$/.test(appName)) {
    return jsonError(400, 'Nama aplikasi harus 3–40 karakter dan hanya boleh memakai huruf, angka, spasi, titik, garis bawah, atau tanda hubung.');
  }
  try {
    const parsed = new URL(siteUrl);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || siteUrl.length > 2048) throw new Error('invalid URL');
  } catch {
    return jsonError(400, 'Website URL wajib URL HTTPS yang valid.');
  }
  if (!validPackageId(packageId)) return jsonError(400, 'Package ID tidak valid. Contoh: com.kyz.wifimanager.');
  if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(versionName)) {
    return jsonError(400, 'Version harus memakai format angka seperti 1.0.0.');
  }

  const repository = process.env.GITHUB_REPOSITORY?.trim() || DEFAULT_REPOSITORY;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
    return jsonError(500, 'GITHUB_REPOSITORY tidak valid.');
  }

  const endpoint = `https://api.github.com/repos/${repository}/actions/workflows/${WORKFLOW_FILE}/dispatches`;
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ref: 'main',
        inputs: { app_name: appName, site_url: siteUrl, package_id: packageId, version_name: versionName },
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return jsonError(502, 'Tidak bisa menghubungi GitHub Actions. Coba lagi.');
  }

  if (response.status !== 204) {
    const detail = (await response.text().catch(() => '')).slice(0, 500);
    return NextResponse.json({
      ok: false,
      error: response.status === 404
        ? 'Workflow build-web-apk.yml tidak ditemukan di branch default repository.'
        : `GitHub menolak permintaan build (HTTP ${response.status}). Periksa token dan izin Actions: write.`,
      ...(detail ? { detail } : {}),
    }, { status: 502 });
  }

  return NextResponse.json({
    ok: true,
    message: 'Build APK berhasil dikirim ke GitHub Actions. Setelah selesai, APK terbaru tersedia di Download Center.',
    actionsUrl: `https://github.com/${repository}/actions/workflows/${WORKFLOW_FILE}`,
  }, { status: 202 });
}
