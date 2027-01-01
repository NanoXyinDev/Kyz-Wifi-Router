import { NextResponse } from 'next/server';
import { authorizedAdminSession, readExternalJson } from '@/lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULT_REPOSITORY = 'NanoXyinDev/Kyz-Wifi-Router';

export async function GET(request: Request) {
  if (!authorizedAdminSession(request)) {
    return NextResponse.json({ ok: false, error: 'Sesi admin tidak valid.' }, { status: 401 });
  }

  const repository = process.env.GITHUB_REPOSITORY?.trim() || DEFAULT_REPOSITORY;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
    return NextResponse.json({ ok: false, error: 'GITHUB_REPOSITORY tidak valid.' }, { status: 500 });
  }
  const token = process.env.GITHUB_ACTIONS_TOKEN?.trim();
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const releaseResponse = await fetch(`https://api.github.com/repos/${repository}/releases/latest`, {
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
    if (!releaseResponse.ok) {
      return NextResponse.json({ ok: false, error: `Tidak bisa mengambil release APK (HTTP ${releaseResponse.status}).` }, { status: 502 });
    }
    const release = await readExternalJson<{
      assets?: Array<{ name?: string; url?: string; size?: number }>;
    }>(releaseResponse, 'GitHub Releases');
    const asset = release.assets?.find((item) => item.name === 'kyz-wifi-manager.apk' && item.url);
    if (!asset?.url) return NextResponse.json({ ok: false, error: 'Asset APK belum tersedia. Build APK terlebih dahulu.' }, { status: 404 });
    const assetUrl = new URL(asset.url);
    if (assetUrl.hostname !== 'api.github.com' || !assetUrl.pathname.startsWith(`/repos/${repository}/releases/assets/`)) {
      return NextResponse.json({ ok: false, error: 'URL asset release tidak valid.' }, { status: 502 });
    }

    const assetHeaders: Record<string, string> = { Accept: 'application/octet-stream', 'X-GitHub-Api-Version': '2022-11-28' };
    if (token) assetHeaders.Authorization = `Bearer ${token}`;
    const apkResponse = await fetch(assetUrl.toString(), {
      headers: assetHeaders,
      cache: 'no-store',
      signal: AbortSignal.timeout(60_000),
    });
    if (!apkResponse.ok || !apkResponse.body) {
      return NextResponse.json({ ok: false, error: `GitHub gagal mengirim APK (HTTP ${apkResponse.status}).` }, { status: 502 });
    }

    const responseHeaders = new Headers({
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Disposition': 'attachment; filename="kyz-wifi-manager.apk"',
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    });
    const contentLength = apkResponse.headers.get('content-length');
    if (contentLength && /^\d+$/.test(contentLength)) responseHeaders.set('Content-Length', contentLength);
    return new Response(apkResponse.body, { status: 200, headers: responseHeaders });
  } catch {
    return NextResponse.json({ ok: false, error: 'Download APK gagal. Coba lagi setelah memeriksa release GitHub.' }, { status: 502 });
  }
}
