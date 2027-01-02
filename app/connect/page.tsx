'use client';

import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Check, ChevronRight, Clock3, Smartphone, Wifi } from 'lucide-react';

type Session = { agentId: string; agentToken: string; name: string };

const STORAGE_KEY = 'kyz_connected_device';

export default function ConnectDevice() {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [approved, setApproved] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const fromLink = new URLSearchParams(window.location.search).get('code') ?? '';
    setCode(fromLink.replace(/\D/g, '').slice(0, 6));
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) setSession(JSON.parse(saved) as Session);
    } catch {
      // Penyimpanan browser tidak tersedia; device bisa pairing ulang.
    }
    setReady(true);
  }, []);

  const forget = useCallback(() => {
    try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* abaikan */ }
    setSession(null);
    setApproved(false);
    setCode('');
  }, []);

  const callStatus = useCallback((current: Session, method: 'POST' | 'DELETE') => fetch('/api/device/status', {
    method,
    headers: { authorization: `Bearer ${current.agentToken}`, 'x-agent-id': current.agentId },
    cache: 'no-store',
  }), []);

  useEffect(() => {
    if (!session) return;
    let active = true;
    const check = async () => {
      try {
        const response = await callStatus(session, 'POST');
        if (!active) return;
        if (response.status === 401) {
          forget();
          setError('Device ini sudah dihapus oleh admin. Minta kode baru untuk connect lagi.');
          return;
        }
        if (!response.ok) throw new Error();
        const data = await response.json() as { approved: boolean };
        if (!active) return;
        setApproved(data.approved);
        setError('');
      } catch {
        if (active) setError('Koneksi ke server terputus. Mencoba lagi…');
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), 15_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [session, callStatus, forget]);

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const platform = /android/i.test(navigator.userAgent) ? 'Android Web'
        : /iphone|ipad/i.test(navigator.userAgent) ? 'iOS Web' : 'Web';
      const response = await fetch('/api/pairing/redeem', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code, name: name.trim(), platform }),
      });
      const data = await response.json() as { agentId?: string; agentToken?: string; error?: string };
      if (!response.ok || !data.agentId || !data.agentToken) throw new Error(data.error || 'Gagal connect device.');
      const next = { agentId: data.agentId, agentToken: data.agentToken, name: name.trim() };
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* sesi tetap jalan selama halaman terbuka */ }
      setSession(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal connect device.');
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!session || busy) return;
    setBusy(true);
    try {
      const response = await callStatus(session, 'DELETE');
      if (!response.ok && response.status !== 401) throw new Error();
      forget();
      setError('');
    } catch {
      setError('Gagal memutuskan device. Coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  const brand = <div className="authBrand"><span><Wifi size={24} /></span><div><b>KYZ<span>WIFI</span></b><small>MANAGER PRO</small></div></div>;

  if (!ready) return <main className="authShell"><div className="authCard">{brand}<p>Memuat…</p></div></main>;

  if (session) {
    return (
      <main className="authShell">
        <div className="authCard">
          {brand}
          <div className="authIcon">{approved ? <Check size={22} /> : <Clock3 size={22} />}</div>
          <p className="eyebrow">{approved ? 'DEVICE CONNECTED' : 'MENUNGGU PERSETUJUAN'}</p>
          <h1>{session.name}</h1>
          <p className="authDescription" role="status">
            {approved
              ? 'Device sudah terhubung. Biarkan halaman ini terbuka supaya statusnya tetap Online di dashboard.'
              : 'Buka dashboard admin, masuk ke menu Agents, lalu tekan Approve pada device ini.'}
          </p>
          {error && <p className="formError" role="alert">{error}</p>}
          <button className="primaryBtn authSubmit" type="button" onClick={disconnect} disabled={busy}>{busy ? 'Memutuskan…' : 'Disconnect device'}</button>
        </div>
      </main>
    );
  }

  return (
    <main className="authShell">
      <form className="authCard" onSubmit={connect}>
        {brand}
        <div className="authIcon"><Smartphone size={22} /></div>
        <p className="eyebrow">CONNECT DEVICE</p>
        <h1>Hubungkan device</h1>
        <p className="authDescription">Masukkan kode 6 digit dari dashboard admin. Kode berlaku 5 menit dan hanya bisa dipakai sekali.</p>
        <label htmlFor="pair-code">Kode pairing</label>
        <input id="pair-code" className="authInput" inputMode="numeric" autoComplete="one-time-code" placeholder="123456" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} />
        <label htmlFor="device-name" style={{ marginTop: 14 }}>Nama device</label>
        <input id="device-name" className="authInput" maxLength={80} placeholder="Contoh: HP Kamar" value={name} onChange={(event) => setName(event.target.value)} />
        {error && <p className="formError" role="alert">{error}</p>}
        <button className="primaryBtn authSubmit" type="submit" disabled={busy || code.length !== 6 || !name.trim()}>
          {busy ? 'Menghubungkan…' : 'Connect Device'} <ChevronRight size={16} />
        </button>
      </form>
    </main>
  );
}
