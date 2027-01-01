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
    const response = await fetch(`https://api.github.com/repos/${repository}/releases/latest`, {
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
    });
    if (response.status === 404) return NextResponse.json({ ok: true, available: false, message: 'Belum ada APK yang dipublikasikan. Jalankan Web-to-APK Builder terlebih dahulu.' });
    if (!response.ok) return NextResponse.json({ ok: false, available: false, error: `Gagal memeriksa release GitHub (HTTP ${response.status}).` }, { status: 502 });

    const release = await readExternalJson<{
      tag_name?: string;
      name?: string;
      published_at?: string;
      html_url?: string;
      assets?: Array<{ name?: string; browser_download_url?: string; size?: number; content_type?: string }>;
    }>(response, 'GitHub Releases');
    const asset = release.assets?.find((item) => item.name === 'kyz-wifi-manager.apk');
    if (!asset?.browser_download_url) {
      return NextResponse.json({ ok: true, available: false, message: 'Release ditemukan, tetapi asset kyz-wifi-manager.apk belum tersedia.' });
    }

    return NextResponse.json({
      ok: true,
      available: true,
      name: release.name || 'KYZ WiFi Manager Web APK',
      version: release.tag_name || 'latest',
      publishedAt: release.published_at || null,
      releaseUrl: release.html_url || null,
      downloadUrl: '/api/app-builder/download',
      size: asset.size || null,
    });
  } catch {
    return NextResponse.json({ ok: false, available: false, error: 'Tidak bisa memeriksa release APK sekarang.' }, { status: 502 });
  }
}
