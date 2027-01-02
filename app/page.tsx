'use client';

import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  Check,
  ChevronRight,
  CircleAlert,
  Clock3,
  Cpu,
  Database,
  Download,
  ExternalLink,
  Globe,
  Hammer,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Network,
  Package,
  RefreshCw,
  Router,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Wifi,
  X,
} from 'lucide-react';

type DeviceStatus = 'pending' | 'trusted' | 'block_requested' | 'blocked' | 'offline' | string;
type Device = {
  id: string;
  name: string;
  mac: string;
  ip: string | null;
  vendor: string | null;
  status: DeviceStatus;
  last_seen: string | null;
  updated_at: string;
};
type Agent = {
  agent_id: string;
  name: string;
  platform: string;
  approved: boolean;
  online: boolean;
  created_at: string;
  updated_at: string;
  last_seen: string | null;
  router_status: string;
  router_model: string | null;
  latency_ms: number | null;
};
type DeviceEvent = {
  id: string;
  device_id: string | null;
  event_type: string;
  device_name: string;
  ip: string | null;
  mac: string;
  created_at: string;
};
type Snapshot = {
  devices: Device[];
  agents: Agent[];
  agentStates: Array<{
    agent_id: string;
    online: boolean;
    router_status: string;
    router_model: string | null;
    latency_ms: number | null;
    updated_at: string;
  }>;
  events: DeviceEvent[];
  agentConnected: boolean;
  router: {
    online: boolean;
    status: string;
    model: string | null;
    latencyMs: number | null;
    lastHeartbeat: string | null;
  };
  generatedAt: string;
};

type NavItem = {
  label: string;
  icon: typeof LayoutDashboard;
};

const navigation: NavItem[] = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Devices', icon: Smartphone },
  { label: 'Agents', icon: Cpu },
  { label: 'APK Center', icon: Package },
  { label: 'Security', icon: ShieldCheck },
  { label: 'Network', icon: Network },
  { label: 'Settings', icon: Settings },
];

function formatDate(value: string | null | undefined) {
  if (!value) return 'Belum pernah';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Waktu tidak diketahui';
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function statusLabel(status: DeviceStatus) {
  const labels: Record<string, string> = {
    pending: 'Pending',
    trusted: 'Trusted',
    block_requested: 'Block queued',
    blocked: 'Blocked',
    offline: 'Offline',
  };
  return labels[status] ?? status;
}

function statusClass(status: DeviceStatus) {
  if (status === 'trusted') return 'trusted';
  if (status === 'pending' || status === 'block_requested') return 'pending';
  if (status === 'blocked' || status === 'offline') return 'blocked';
  return 'neutral';
}

function macLabel(mac: string) {
  return mac.toUpperCase();
}


async function readApiJson<T>(response: Response): Promise<T> {
  const raw = await response.text();
  if (!raw.trim()) {
    throw new Error(`Server mengirim respons kosong (HTTP ${response.status}). Cek Vercel Functions Logs.`);
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    const preview = raw.replace(/\s+/g, ' ').slice(0, 160);
    throw new Error(`Respons server bukan JSON (HTTP ${response.status}): ${preview}`);
  }
}

export default function Home() {
  const [tab, setTab] = useState('Overview');
  const [adminAuthenticated, setAdminAuthenticated] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [keyDraft, setKeyDraft] = useState('');
  const [keyError, setKeyError] = useState('');
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [pairCode, setPairCode] = useState('');
  const [pairExpiresAt, setPairExpiresAt] = useState<string | null>(null);
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentNotice, setAgentNotice] = useState('');
  const [apkAppName, setApkAppName] = useState('KYZ WiFi Manager');
  const [apkSiteUrl, setApkSiteUrl] = useState('https://kyz-wifi-router.vercel.app');
  const [apkPackageId, setApkPackageId] = useState('com.kyz.wifimanager');
  const [apkVersion, setApkVersion] = useState('1.0.0');
  const [apkBuildBusy, setApkBuildBusy] = useState(false);
  const [apkBuildNotice, setApkBuildNotice] = useState('');
  const [apkActionsUrl, setApkActionsUrl] = useState('');
  const [apkRelease, setApkRelease] = useState<{ available: boolean; name?: string; version?: string; publishedAt?: string | null; downloadUrl?: string; size?: number | null; message?: string; error?: string } | null>(null);
  const [apkReleaseLoading, setApkReleaseLoading] = useState(false);
  const [alarmEnabled, setAlarmEnabled] = useState(true);
  const [alarmOpen, setAlarmOpen] = useState(false);
  const [alarmMessage, setAlarmMessage] = useState('');
  const [clock, setClock] = useState(Date.now());
  const audioRef = useRef<AudioContext | null>(null);
  const alarmTimerRef = useRef<number | null>(null);
  const seenEventsRef = useRef<Set<string> | null>(null);

  const stopAlarm = useCallback(() => {
    if (alarmTimerRef.current !== null) {
      window.clearInterval(alarmTimerRef.current);
      alarmTimerRef.current = null;
    }
  }, []);

  const playTone = useCallback(() => {
    try {
      const AudioContextClass = window.AudioContext;
      if (!AudioContextClass) return;
      const context = audioRef.current ?? new AudioContextClass();
      audioRef.current = context;
      if (context.state === 'suspended') void context.resume();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.11, context.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.3);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.31);
    } catch {
      // Browser audio can be unavailable until the owner interacts with the page.
    }
  }, []);

  const handleNewEvents = useCallback((events: DeviceEvent[]) => {
    const currentIds = new Set(events.map((event) => event.id));
    if (seenEventsRef.current === null) {
      seenEventsRef.current = currentIds;
      return;
    }

    const newlyDetected = events.filter((event) => !seenEventsRef.current?.has(event.id));
    seenEventsRef.current = currentIds;
    if (newlyDetected.length === 0) return;

    const event = newlyDetected[0];
    const details = [event.device_name, event.ip ? `IP ${event.ip}` : null, `MAC ${event.mac}`]
      .filter(Boolean)
      .join(' · ');
    setAlarmMessage(newlyDetected.length > 1 ? `${newlyDetected.length} perangkat baru terdeteksi. Yang terbaru: ${details}` : details);
    setAlarmOpen(true);
    if (alarmEnabled) {
      playTone();
      if (alarmTimerRef.current !== null) window.clearInterval(alarmTimerRef.current);
      alarmTimerRef.current = window.setInterval(playTone, 1000);
    }
  }, [alarmEnabled, playTone]);

  const loadSnapshot = useCallback(async (quiet = false) => {
    if (!quiet) setRefreshing(true);
    try {
      const response = await fetch('/api/dashboard/snapshot', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const data = await readApiJson<Snapshot | { error?: string; detail?: string }>(response);
      if (!response.ok) {
        const baseMessage = 'error' in data && typeof data.error === 'string' ? data.error : 'Gagal memuat dashboard.';
        const detail = 'detail' in data && typeof data.detail === 'string' ? data.detail : '';
        const message = [baseMessage, detail].filter(Boolean).join(' — ');
        if (response.status === 401) {
          setAdminAuthenticated(false);
          setSnapshot(null);
          seenEventsRef.current = null;
          return;
        }
        throw new Error(message);
      }
      const result = data as Snapshot;
      setSnapshot(result);
      setError('');
      handleNewEvents(result.events ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Koneksi ke server gagal.');
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, [handleNewEvents]);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/session', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Session check failed');
        return readApiJson<{ authenticated?: boolean }>(response);
      })
      .then((data) => { if (active) setAdminAuthenticated(Boolean(data.authenticated)); })
      .catch(() => { if (active) setAdminAuthenticated(false); })
      .finally(() => { if (active) setAuthChecking(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!adminAuthenticated) return;
    setLoading(true);
    void loadSnapshot();
    const timer = window.setInterval(() => void loadSnapshot(true), 10_000);
    return () => window.clearInterval(timer);
  }, [adminAuthenticated, loadSnapshot]);

  useEffect(() => {
    if (!adminAuthenticated) return;
    let active = true;
    setApkReleaseLoading(true);
    fetch('/api/app-builder/latest', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        const data = await readApiJson<{ available?: boolean; name?: string; version?: string; publishedAt?: string | null; downloadUrl?: string; size?: number | null; message?: string; error?: string }>(response);
        if (!response.ok) throw new Error(data.error || 'Gagal memeriksa APK terbaru.');
        if (active) setApkRelease(data as { available: boolean; name?: string; version?: string; publishedAt?: string | null; downloadUrl?: string; size?: number | null; message?: string; error?: string });
      })
      .catch((cause) => {
        if (active) setApkRelease({ available: false, error: cause instanceof Error ? cause.message : 'Gagal memeriksa APK terbaru.' });
      })
      .finally(() => { if (active) setApkReleaseLoading(false); });
    return () => { active = false; };
  }, [adminAuthenticated]);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => () => {
    if (alarmTimerRef.current !== null) window.clearInterval(alarmTimerRef.current);
    if (audioRef.current) void audioRef.current.close();
  }, []);

  const devices = snapshot?.devices ?? [];
  const agents = snapshot?.agents ?? [];
  const events = snapshot?.events ?? [];
  const pendingCount = devices.filter((device) => device.status === 'pending').length;
  const onlineAgents = agents.filter((agent) => agent.online).length;
  const filteredDevices = devices.filter((device) =>
    `${device.name} ${device.ip ?? ''} ${device.mac} ${device.vendor ?? ''}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  async function connectAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const secret = keyDraft.trim();
    if (!secret) {
      setKeyError('Masukkan KYZ_ADMIN_SECRET terlebih dahulu.');
      return;
    }
    setLoading(true);
    setKeyError('');
    try {
      const response = await fetch('/api/admin/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ secret }),
      });
      const data = await readApiJson<{ error?: string; authenticated?: boolean }>(response);
      if (!response.ok || !data.authenticated) throw new Error(data.error || 'Gagal membuat sesi admin.');
      setKeyDraft('');
      seenEventsRef.current = null;
      if (audioRef.current?.state === 'suspended') void audioRef.current.resume();
      setAdminAuthenticated(true);
    } catch (cause) {
      setKeyError(cause instanceof Error ? cause.message : 'Gagal menghubungkan dashboard.');
    } finally {
      setLoading(false);
    }
  }

  async function disconnectAdmin() {
    stopAlarm();
    await fetch('/api/admin/session', { method: 'DELETE', credentials: 'same-origin' }).catch(() => undefined);
    setAdminAuthenticated(false);
    setKeyDraft('');
    setSnapshot(null);
    setPairCode('');
    setPairExpiresAt(null);
    seenEventsRef.current = null;
  }

  async function createPairing() {
    if (!adminAuthenticated || agentBusy) return;
    setAgentBusy(true);
    setAgentNotice('Membuat kode pairing…');
    try {
      const response = await fetch('/api/pairing/create', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify({ label: 'Android Agent' }),
      });
      const data = await readApiJson<{ code?: string; expiresAt?: string; error?: string; detail?: string; errorCode?: string }>(response);
      if (!response.ok || !data.code) throw new Error([data.error, data.detail, data.errorCode ? `Kode: ${data.errorCode}` : null].filter(Boolean).join(' — ') || 'Gagal membuat pairing code.');
      setPairCode(data.code);
      setPairExpiresAt(data.expiresAt ?? null);
      setAgentNotice('Kode dibuat oleh server, berlaku 5 menit, dan hanya bisa dipakai sekali.');
    } catch (cause) {
      setAgentNotice(cause instanceof Error ? cause.message : 'Gagal membuat pairing code.');
    } finally {
      setAgentBusy(false);
    }
  }

  async function agentAction(agentId: string, action: 'approve' | 'revoke') {
    if (!adminAuthenticated || agentBusy) return;
    setAgentBusy(true);
    setAgentNotice(action === 'approve' ? 'Menyetujui agent…' : 'Menghapus agent…');
    try {
      const response = action === 'approve'
        ? await fetch('/api/pairing/agents', {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ agentId, approved: true }),
          })
        : await fetch('/api/pairing/revoke', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ agentId }),
          });
      const data = await readApiJson<{ error?: string; detail?: string; errorCode?: string }>(response);
      if (!response.ok) throw new Error([data.error, data.detail, data.errorCode ? `Kode: ${data.errorCode}` : null].filter(Boolean).join(' — ') || 'Aksi agent gagal.');
      setAgentNotice(action === 'approve' ? 'Agent disetujui.' : 'Agent berhasil dihapus.');
      await loadSnapshot(true);
    } catch (cause) {
      setAgentNotice(cause instanceof Error ? cause.message : 'Aksi agent gagal.');
    } finally {
      setAgentBusy(false);
    }
  }

  async function startApkBuild(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (apkBuildBusy) return;
    setApkBuildBusy(true);
    setApkBuildNotice('Mengirim permintaan build ke GitHub Actions…');
    setApkActionsUrl('');
    try {
      const response = await fetch('/api/app-builder/build', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ appName: apkAppName, siteUrl: apkSiteUrl, packageId: apkPackageId, versionName: apkVersion }),
      });
      const data = await readApiJson<{ ok?: boolean; message?: string; error?: string; actionsUrl?: string }>(response);
      if (!response.ok || !data.ok) throw new Error(data.error || 'Gagal memulai build APK.');
      setApkBuildNotice(data.message || 'Build berhasil dikirim.');
      setApkActionsUrl(data.actionsUrl || '');
    } catch (cause) {
      setApkBuildNotice(cause instanceof Error ? cause.message : 'Gagal memulai build APK.');
    } finally {
      setApkBuildBusy(false);
    }
  }

  async function refreshApkRelease() {
    setApkReleaseLoading(true);
    try {
      const response = await fetch('/api/app-builder/latest', { credentials: 'same-origin', cache: 'no-store' });
      const data = await readApiJson<{ available?: boolean; name?: string; version?: string; publishedAt?: string | null; downloadUrl?: string; size?: number | null; message?: string; error?: string }>(response);
      if (!response.ok) throw new Error(data.error || 'Gagal memeriksa APK terbaru.');
      setApkRelease(data as { available: boolean; name?: string; version?: string; publishedAt?: string | null; downloadUrl?: string; size?: number | null; message?: string; error?: string });
    } catch (cause) {
      setApkRelease({ available: false, error: cause instanceof Error ? cause.message : 'Gagal memeriksa APK terbaru.' });
    } finally {
      setApkReleaseLoading(false);
    }
  }

  async function copyPairCode() {
    try {
      await navigator.clipboard.writeText(pairCode);
      setAgentNotice('Pairing code berhasil disalin.');
    } catch {
      setAgentNotice('Browser menolak akses clipboard. Salin kode secara manual.');
    }
  }

  async function copyConnectLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/connect?code=${pairCode}`);
      setAgentNotice('Link connect berhasil disalin. Kirim ke device yang mau dihubungkan.');
    } catch {
      setAgentNotice('Browser menolak akses clipboard. Buka /connect di device lalu ketik kodenya.');
    }
  }

  if (authChecking) {
    return <main className="authShell"><div className="authCard authChecking"><div className="authBrand"><span><Wifi size={24} /></span><div><b>KYZ<span>WIFI</span></b><small>MANAGER PRO</small></div></div><p>Memeriksa sesi admin…</p></div></main>;
  }

  if (!adminAuthenticated) {
    return (
      <main className="authShell">
        <form className="authCard" onSubmit={connectAdmin}>
          <div className="authBrand"><span><Wifi size={24} /></span><div><b>KYZ<span>WIFI</span></b><small>MANAGER PRO</small></div></div>
          <div className="authIcon"><LockKeyhole size={22} /></div>
          <p className="eyebrow">PRIVATE ADMIN ACCESS</p>
          <h1>Hubungkan dashboard</h1>
          <p className="authDescription">Masukkan KYZ_ADMIN_SECRET untuk membaca data perangkat, agent, dan aktivitas yang benar-benar tersimpan di Supabase.</p>
          <label htmlFor="admin-secret">Admin secret</label>
          <input
            id="admin-secret"
            className="authInput"
            type="password"
            value={keyDraft}
            onChange={(event) => setKeyDraft(event.target.value)}
            autoComplete="current-password"
            placeholder="Masukkan KYZ_ADMIN_SECRET"
          />
          {keyError && <p className="formError" role="alert">{keyError}</p>}
          <button className="primaryBtn authSubmit" type="submit" disabled={!keyDraft.trim() || loading}>
            {loading ? 'Menghubungkan…' : 'Connect securely'} <ChevronRight size={16} />
          </button>
          <a className="panelLink" href="/connect" style={{ justifyContent: 'center', marginTop: 16 }}><Smartphone size={14} /> Connect Device dengan kode pairing</a>
          <p className="authFoot"><LockKeyhole size={13} /> Secret hanya disimpan sementara di memori halaman ini.</p>
        </form>
      </main>
    );
  }

  const router = snapshot?.router;
  const routerModel = router?.model ?? 'Belum terdeteksi';
  const lastSync = snapshot?.generatedAt ? formatDate(snapshot.generatedAt) : 'Belum tersinkron';

  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brandMark"><Wifi size={21} /></div>
          <div><b>KYZ<span>WIFI</span></b><small>MANAGER PRO</small></div>
        </div>
        <div className="workspace">
          <div className="avatar">K</div>
          <div><b>Home Network</b><small>Live database workspace</small></div>
        </div>
        <label className="navLabel">WORKSPACE</label>
        {navigation.map(({ label, icon: Icon }) => (
          <button key={label} onClick={() => setTab(label)} className={`navItem ${tab === label ? 'active' : ''}`}>
            <Icon size={18} />{label}
            {label === 'Devices' && <em>{devices.length}</em>}
            {label === 'Security' && pendingCount > 0 && <em>{pendingCount}</em>}
          </button>
        ))}
        <a className="navItem" href="/connect" target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}><Wifi size={18} />Connect Device</a>
        <div className="sideBottom">
          <div className="agentCard">
            <div className="agentTop"><span className={`pulse ${onlineAgents ? 'pulseOnline' : ''}`} /> AGENT STATUS</div>
            <b>{onlineAgents ? `${onlineAgents} agent online` : 'No active agent'}</b>
            <small>{onlineAgents ? 'Heartbeat diterima dalam 90 detik terakhir' : 'Belum ada heartbeat aktif dari Android Agent'}</small>
            <button onClick={() => setTab('Agents')}>Manage agents <ChevronRight size={14} /></button>
          </div>
          <div className="profile">
            <div className="avatar owner">O</div>
            <div><b>Admin session</b><small>Sesi admin aktif</small></div>
            <button className="iconBtn" aria-label="Disconnect admin" onClick={disconnectAdmin}><LogOut size={16} /></button>
          </div>
        </div>
      </aside>

      <section className="main">
        <header className="topbar">
          <div className="crumb">Workspace <span>/</span> <b>{tab}</b></div>
          <div className="topActions">
            <span className={`connection ${snapshot?.agentConnected ? 'connectionOnline' : ''}`}>
              <i /> {snapshot?.agentConnected ? 'Agent connected' : 'No agent heartbeat'}
            </span>
            <button className="iconBtn" aria-label="Security events" onClick={() => setTab('Security')}>
              <Bell size={18} />{pendingCount > 0 && <i className="dot" />}
            </button>
            <button className="iconBtn" aria-label="Refresh dashboard" onClick={() => void loadSnapshot()} disabled={refreshing}>
              <RefreshCw size={17} className={refreshing ? 'spin' : ''} />
            </button>
          </div>
        </header>

        <div className="content">
          <div className="welcome">
            <div>
              <div className="eyebrow">LIVE DATABASE <span>•</span> {new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: '2-digit', year: 'numeric' }).format(new Date(clock))}</div>
              <h1>{tab === 'Overview' ? 'Network overview' : tab}</h1>
              <p>Data hanya ditampilkan jika benar-benar diterima dan tersimpan di server.</p>
            </div>
            <button className="outlineBtn" onClick={() => setTab('Agents')}><Cpu size={16} /> Manage agents</button>
          </div>

          {error && <div className="notice noticeError"><CircleAlert size={17} /><span>{error}</span><a className="diagnosticLink" href="/api/admin/diagnostics" target="_blank" rel="noreferrer">Diagnostik</a><button onClick={() => void loadSnapshot()} aria-label="Retry"><RefreshCw size={15} /></button></div>}
          {!snapshot && !error && <div className="notice"><Database size={17} /><span>Mengambil data langsung dari Supabase…</span></div>}

          <div className="alarmBar">
            <div className="alarmBadge"><Bell size={17} /></div>
            <div className="alarmCopy"><b>New Device Alarm</b><small>{alarmEnabled ? 'Alarm browser aktif untuk event perangkat baru dari database' : 'Suara alarm browser dinonaktifkan'}</small></div>
            <button className={`alarmToggle ${alarmEnabled ? 'on' : ''}`} onClick={() => setAlarmEnabled((value) => !value)}>{alarmEnabled ? 'ON' : 'OFF'}</button>
            <span className="lastSyncLabel">Sync: {lastSync}</span>
          </div>

          {tab === 'Overview' && (
            <>
              <div className="stats">
                <div className="stat"><div className="statHead"><span>DEVICES IN DATABASE</span><Smartphone size={17} /></div><strong>{devices.length.toString().padStart(2, '0')}</strong><small>Data dari agent, bukan data contoh</small></div>
                <div className="stat"><div className="statHead"><span>PENDING REVIEW</span><ShieldAlert size={17} /></div><strong>{pendingCount.toString().padStart(2, '0')}</strong><small>Menunggu keputusan owner</small></div>
                <div className="stat"><div className="statHead"><span>ACTIVE AGENTS</span><Cpu size={17} /></div><strong>{onlineAgents.toString().padStart(2, '0')}</strong><small>{agents.length} agent terdaftar</small></div>
                <div className="stat"><div className="statHead"><span>ROUTER LATENCY</span><Activity size={17} /></div><strong className="statusText">{router?.online && router.latencyMs !== null ? `${router.latencyMs} ms` : '—'}</strong><small>{router?.online ? 'Heartbeat aktual' : 'Menunggu heartbeat'}</small></div>
              </div>

              <div className="sectionHead"><div><h2>Perangkat jaringan</h2><p>Daftar perangkat yang dikirim agent dan tersimpan di Supabase.</p></div><button className="textBtn" onClick={() => setTab('Devices')}>Lihat semua <ChevronRight size={15} /></button></div>
              <DeviceTable devices={devices.slice(0, 6)} loading={!snapshot} />

              <div className="bottomGrid">
                <div className="panel">
                  <div className="panelTitle"><h3><ShieldCheck size={18} /> Status keamanan</h3><i className="pill pending">{pendingCount} pending</i></div>
                  <div className="securityLine"><div className="shieldCircle"><ShieldCheck size={22} /></div><div><b>Approval status dari database</b><small>Status perangkat tidak diubah secara lokal oleh browser.</small></div></div>
                  <button className="panelLink" onClick={() => setTab('Security')}>Buka security log <ChevronRight size={15} /></button>
                </div>
                <div className="panel">
                  <div className="panelTitle"><h3><Router size={18} /> Router & agent</h3><i className={`pill ${snapshot?.agentConnected ? 'trusted' : 'blocked'}`}>{snapshot?.agentConnected ? 'Agent online' : 'Agent offline'}</i></div>
                  <div className="routerLine"><div className="routerGlyph"><Wifi size={22} /></div><div><b>{routerModel}</b><small>{router?.lastHeartbeat ? `Heartbeat ${formatDate(router.lastHeartbeat)}` : 'Belum ada heartbeat'}</small></div></div>
                  <button className="panelLink" onClick={() => setTab('Network')}>Lihat koneksi <ChevronRight size={15} /></button>
                </div>
              </div>
            </>
          )}

          {tab === 'Devices' && (
            <>
              <div className="sectionHead"><div><h2>Semua perangkat</h2><p>{devices.length} record tersimpan · refresh otomatis setiap 10 detik</p></div><div className="search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama, IP, MAC…" /></div></div>
              <DeviceTable devices={filteredDevices} loading={!snapshot} />
              <p className="readOnlyNote"><LockKeyhole size={14} /> Tampilan perangkat bersifat read-only. Kontrol allow/block router tidak ditampilkan sebelum adapter router nyata tersedia.</p>
            </>
          )}

          {tab === 'Agents' && (
            <>
              <div className="sectionHead"><div><h2>Agent management</h2><p>Daftar agent dibaca dari tabel Supabase `wifi_agents`.</p></div><button className="outlineBtn" onClick={createPairing} disabled={agentBusy}><Cpu size={15} /> {agentBusy ? 'Memproses…' : 'Tambah device'}</button></div>
              <div className="bottomGrid">
                <div className="panel">
                  <div className="panelTitle"><h3><Activity size={18} /> Agent monitor</h3><i className={`pill ${onlineAgents ? 'trusted' : 'blocked'}`}>{onlineAgents} online</i></div>
                  <p className="panelDescription">Status online dihitung dari heartbeat database dalam 90 detik terakhir. Device yang belum mengirim heartbeat tidak dianggap online.</p>
                  <div className="agentMetric"><b>{agents.length}</b><span>Agent terdaftar</span></div>
                  <div className="agentMetric"><b>{onlineAgents}</b><span>Heartbeat aktif</span></div>
                </div>
                <div className="panel">
                  <div className="panelTitle"><h3><Smartphone size={18} /> Pairing device</h3><span className="muted">5 menit · sekali pakai</span></div>
                  <p className="panelDescription">Buat kode, lalu buka halaman /connect di device yang mau dihubungkan dan masukkan kodenya.</p>
                  <button className="primaryBtn" onClick={createPairing} disabled={agentBusy}>{agentBusy ? 'Membuat kode…' : 'Generate pairing code'}</button>
                  {pairCode && <div className="pairCode"><b>{pairCode}</b><small>Kode server · kedaluwarsa {formatDate(pairExpiresAt)}</small><button className="alarmTest" onClick={copyPairCode}>Salin kode</button><button className="alarmTest" onClick={copyConnectLink}>Salin link connect</button></div>}
                  {agentNotice && <p className="inlineNotice" role="status">{agentNotice}</p>}
                </div>
              </div>
              <div className="sectionHead"><div><h2>Registered agents</h2><p>Tanpa data contoh; daftar kosong berarti belum ada agent yang pairing.</p></div></div>
              <AgentList agents={agents} busy={agentBusy} loading={!snapshot} onAction={agentAction} />
              <p className="readOnlyNote"><CircleAlert size={14} /> APK WebView tersedia di APK Center, tetapi bukan Android Agent. Pairing pemantau WiFi tetap menunggu APK native yang mengirim heartbeat dan data jaringan.</p>
            </>
          )}

          {tab === 'APK Center' && (
            <>
              <div className="apkHero">
                <div className="apkHeroIcon"><Package size={27} /></div>
                <div className="apkHeroCopy">
                  <span className="eyebrow">ANDROID DISTRIBUTION</span>
                  <h2>KYZ APK Center</h2>
                  <p>Build APK pembungkus website langsung dari dashboard, lalu unduh hasil release terbaru.</p>
                </div>
                <span className="apkVersionBadge">Web-to-APK</span>
              </div>

              <div className="apkGrid">
                <form className="panel apkPanel" onSubmit={startApkBuild}>
                  <div className="panelTitle"><h3><Hammer size={18} /> Web-to-APK Builder</h3><span className="pill pending">GitHub Actions</span></div>
                  <p className="panelDescription">Masukkan URL HTTPS website, nama aplikasi, dan package ID. Server akan meminta GitHub Actions membangun APK Android WebView.</p>
                  <label className="apkLabel" htmlFor="apk-app-name">Nama aplikasi</label>
                  <input id="apk-app-name" className="apkInput" value={apkAppName} onChange={(event) => setApkAppName(event.target.value)} minLength={3} maxLength={40} required />
                  <label className="apkLabel" htmlFor="apk-site-url">Website URL (HTTPS)</label>
                  <input id="apk-site-url" className="apkInput" type="url" value={apkSiteUrl} onChange={(event) => setApkSiteUrl(event.target.value)} placeholder="https://example.com" required />
                  <label className="apkLabel" htmlFor="apk-package-id">Android package ID</label>
                  <input id="apk-package-id" className="apkInput" value={apkPackageId} onChange={(event) => setApkPackageId(event.target.value)} pattern="[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,5}" required />
                  <label className="apkLabel" htmlFor="apk-version">Versi APK</label>
                  <input id="apk-version" className="apkInput" value={apkVersion} onChange={(event) => setApkVersion(event.target.value)} pattern="[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}" required />
                  <button className="primaryBtn apkBuildButton" type="submit" disabled={apkBuildBusy}>
                    <Hammer size={16} /> {apkBuildBusy ? 'Mengirim build…' : 'Generate APK'}
                  </button>
                  {apkBuildNotice && <p className="apkNotice" role="status">{apkBuildNotice}</p>}
                  {apkActionsUrl && <a className="panelLink apkActionsLink" href={apkActionsUrl} target="_blank" rel="noreferrer">Lihat progres build di GitHub Actions <ExternalLink size={14} /></a>}
                </form>

                <div className="apkSideStack">
                  <div className="panel apkPanel apkDownloadPanel">
                    <div className="panelTitle"><h3><Download size={18} /> Download APK</h3><button className="iconBtn" type="button" aria-label="Refresh APK" onClick={() => void refreshApkRelease()} disabled={apkReleaseLoading}><RefreshCw size={15} className={apkReleaseLoading ? 'spin' : ''} /></button></div>
                    {apkReleaseLoading && <div className="apkReleaseState"><RefreshCw size={20} className="spin" /><b>Memeriksa release terbaru…</b></div>}
                    {!apkReleaseLoading && apkRelease?.available && (
                      <div className="apkReleaseState">
                        <div className="apkReadyIcon"><Check size={21} /></div>
                        <b>{apkRelease.name || 'KYZ WiFi Manager Web APK'}</b>
                        <span>{apkRelease.version} · {apkRelease.size ? `${(apkRelease.size / 1024 / 1024).toFixed(1)} MB` : 'APK tersedia'}</span>
                        {apkRelease.publishedAt && <small>Dipublikasikan {formatDate(apkRelease.publishedAt)}</small>}
                        <a className="primaryBtn apkDownloadButton" href={apkRelease.downloadUrl} target="_blank" rel="noreferrer"><Download size={16} /> Download APK</a>
                      </div>
                    )}
                    {!apkReleaseLoading && !apkRelease?.available && (
                      <div className="apkReleaseState">
                        <div className="apkWaitingIcon"><Package size={22} /></div>
                        <b>APK belum tersedia</b>
                        <span>{apkRelease?.error || apkRelease?.message || 'Jalankan Web-to-APK Builder untuk membuat release pertama.'}</span>
                        <button className="outlineBtn" type="button" onClick={() => setApkBuildNotice('Isi form Web-to-APK Builder, lalu klik Generate APK.')}>Cara membuat APK</button>
                      </div>
                    )}
                  </div>

                  <div className="panel apkPanel apkInfoPanel">
                    <div className="panelTitle"><h3><Globe size={18} /> Jenis aplikasi</h3></div>
                    <div className="apkTypeRow"><span className="apkTypeDot ready" /><div><b>Web APK</b><small>Membungkus website KYZ di Android WebView. Build otomatis tersedia melalui GitHub Actions.</small></div><span className="pill pending">Web wrapper</span></div>
                    <div className="apkTypeRow"><span className="apkTypeDot planned" /><div><b>Native WiFi Agent</b><small>Foreground service, monitoring jaringan lokal, heartbeat, dan pairing native. APK ini belum dibuat.</small></div><span className="pill blocked">Belum tersedia</span></div>
                    <p className="apkWarning"><CircleAlert size={15} /> Web APK bukan Android Agent. APK wrapper tidak bisa memindai router atau memantau WiFi saat layar mati.</p>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'Security' && (
            <>
              <div className="securitySummary panel">
                <div className="panelTitle"><h3><ShieldCheck size={19} /> Security events</h3><span className="pill pending">{pendingCount} pending device</span></div>
                <p>Event di bawah dibaca dari `wifi_device_events`. Dashboard tidak membuat perangkat atau alarm buatan.</p>
              </div>
              <div className="sectionHead"><div><h2>Perangkat menunggu review</h2><p>Record status `pending` yang tersimpan di database.</p></div></div>
              <DeviceTable devices={devices.filter((device) => device.status === 'pending')} loading={!snapshot} />
              <div className="sectionHead"><div><h2>Riwayat perangkat baru</h2><p>30 event terbaru dari Supabase.</p></div></div>
              <EventList events={events} loading={!snapshot} />
            </>
          )}

          {tab === 'Network' && (
            <div className="settingsGrid">
              <div className="panel"><h3>Router connection</h3><p>{routerModel}</p><small>{snapshot?.agentConnected ? 'Heartbeat agent aktif' : 'Belum ada heartbeat dari agent'}</small><p className="muted">Status laporan router: {router?.status ?? 'unverified'}. Router hanya dianggap connected jika agent melaporkan akses router berhasil.</p></div>
              <div className="panel"><h3>Latest heartbeat</h3><p>{formatDate(router?.lastHeartbeat)}</p><small>Latency: {router?.latencyMs ?? '—'} ms</small></div>
              <div className="panel"><h3>Database sync</h3><p>{lastSync}</p><small>Snapshot diperbarui setiap 10 detik.</small></div>
              <div className="panel"><h3>Data source</h3><p>Supabase REST API</p><small>Server-side service role; browser tidak mengakses service role key.</small></div>
            </div>
          )}

          {tab === 'Settings' && (
            <div className="settingsGrid">
              <div className="panel"><h3>Dashboard access</h3><p>Admin key session</p><small>Admin secret dipakai sekali untuk membuat cookie HttpOnly dan tidak dikirim pada polling selanjutnya.</small><button className="panelLink" onClick={disconnectAdmin}>Disconnect admin <LogOut size={14} /></button></div>
              <div className="panel"><h3>Refresh interval</h3><p>10 detik</p><small>Snapshot database dimuat ulang otomatis selama dashboard terbuka.</small></div>
              <div className="panel"><h3>New device alarm</h3><p>{alarmEnabled ? 'Browser sound enabled' : 'Browser sound disabled'}</p><small>Alarm hanya dipicu event baru yang diterima setelah dashboard tersambung.</small><button className="panelLink" onClick={() => setAlarmEnabled((value) => !value)}>Ubah pengaturan suara</button></div>
              <div className="panel"><h3>Router control</h3><p>Not enabled</p><small>Perintah router tidak diklaim berhasil sampai adapter FiberHome diverifikasi.</small></div>
            </div>
          )}

          <footer>© 2027 KYZ WiFi Manager <span>Live database view · no seeded device records</span></footer>
        </div>
      </section>

      {alarmOpen && (
        <div className="alarmOverlay" role="alertdialog" aria-modal="true" aria-labelledby="alarm-title">
          <div className="alarmDialog">
            <div className="alarmPulseIcon"><Bell size={25} /></div>
            <span className="alarmKicker">REAL DATABASE EVENT</span>
            <h2 id="alarm-title">Perangkat baru terdeteksi</h2>
            <p>{alarmMessage}</p>
            <div className="alarmDialogActions"><button className="alarmStop" onClick={stopAlarm}>Mute alarm</button><button className="primaryBtn" onClick={() => { stopAlarm(); setAlarmOpen(false); setTab('Security'); }}>Periksa event</button></div>
            <button className="alarmDismiss" onClick={() => { stopAlarm(); setAlarmOpen(false); }}>Tutup peringatan</button>
          </div>
        </div>
      )}
    </main>
  );
}

function DeviceTable({ devices, loading = false }: { devices: Device[]; loading?: boolean }) {
  if (loading) {
    return <div className="emptyState"><div className="emptyStateIcon"><RefreshCw size={23} /></div><h3>Memuat perangkat</h3><p>Mengambil record terbaru dari Supabase…</p></div>;
  }
  if (devices.length === 0) {
    return (
      <div className="emptyState">
        <div className="emptyStateIcon"><Database size={23} /></div>
        <h3>Belum ada data perangkat</h3>
        <p>Dashboard tidak menggunakan data contoh. Perangkat akan muncul setelah Android Agent mengirim daftar dari jaringan dan server menyimpannya di Supabase.</p>
      </div>
    );
  }

  return (
    <div className="deviceTable">
      <div className="tableHead tableHeadReal"><span>DEVICE</span><span>IP ADDRESS</span><span>STATUS</span><span>LAST SEEN</span></div>
      {devices.map((device) => (
        <div className="deviceRow deviceRowReal" key={device.id}>
          <div className="deviceName"><div className="deviceIcon"><Smartphone size={17} /></div><div><b>{device.name}</b><small>{device.vendor || 'Unknown vendor'} · {macLabel(device.mac)}</small></div></div>
          <span className="mono">{device.ip || '—'}</span>
          <span><i className={`pill ${statusClass(device.status)}`}>{statusLabel(device.status)}</i></span>
          <span className="muted">{formatDate(device.last_seen)}</span>
        </div>
      ))}
    </div>
  );
}

function AgentList({ agents, busy, loading = false, onAction }: { agents: Agent[]; busy: boolean; loading?: boolean; onAction: (id: string, action: 'approve' | 'revoke') => void }) {
  if (loading) {
    return <div className="emptyState"><div className="emptyStateIcon"><RefreshCw size={23} /></div><h3>Memuat agent</h3><p>Mengambil daftar agent dari Supabase…</p></div>;
  }
  if (agents.length === 0) {
    return <div className="emptyState"><div className="emptyStateIcon"><Cpu size={23} /></div><h3>Belum ada device terhubung</h3><p>Generate pairing code, lalu masukkan di halaman /connect pada device. Setelah berhasil, perangkat akan muncul di sini.</p></div>;
  }
  return (
    <div className="deviceTable">
      {agents.map((agent) => (
        <div className="agentRow" key={agent.agent_id}>
          <div className="deviceIcon"><Smartphone size={17} /></div>
          <div className="agentRowInfo"><b>{agent.name}</b><small>{agent.platform} · {agent.agent_id}</small><small>Last heartbeat: {formatDate(agent.last_seen)}</small></div>
          <i className={`pill ${agent.online ? 'trusted' : 'blocked'}`}>{agent.online ? 'Online' : 'Offline'}</i>
          <i className={`pill ${agent.approved ? 'trusted' : 'pending'}`}>{agent.approved ? 'Approved' : 'Pending'}</i>
          {!agent.approved && <button className="allow" disabled={busy} onClick={() => onAction(agent.agent_id, 'approve')}><Check size={14} /> Approve</button>}
          <button className="block" disabled={busy} onClick={() => onAction(agent.agent_id, 'revoke')}><X size={14} /> Hapus</button>
        </div>
      ))}
    </div>
  );
}

function EventList({ events, loading = false }: { events: DeviceEvent[]; loading?: boolean }) {
  if (loading) {
    return <div className="emptyState"><div className="emptyStateIcon"><RefreshCw size={23} /></div><h3>Memuat event</h3><p>Mengambil riwayat dari Supabase…</p></div>;
  }
  if (events.length === 0) {
    return <div className="emptyState"><div className="emptyStateIcon"><Bell size={23} /></div><h3>Belum ada event perangkat baru</h3><p>Riwayat akan terisi setelah agent mendeteksi MAC address yang belum pernah tersimpan.</p></div>;
  }
  return (
    <div className="eventList">
      {events.map((event) => (
        <div className="eventRow" key={event.id}>
          <div className="eventIcon"><ShieldAlert size={17} /></div>
          <div className="eventInfo"><b>{event.device_name}</b><small>{event.ip || 'IP tidak tersedia'} · {macLabel(event.mac)}</small></div>
          <span className="eventTime"><Clock3 size={13} /> {formatDate(event.created_at)}</span>
        </div>
      ))}
    </div>
  );
}
