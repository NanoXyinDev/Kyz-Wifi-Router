import { NextResponse } from 'next/server';
import { authorizedAgent, db, ownerMessage } from '@/lib/server';

export const runtime = 'nodejs';

type IncomingDevice = {
  mac: string;
  name: string;
  ip: string | null;
  vendor: string | null;
  last_seen: string;
};

type ExistingDevice = {
  mac: string;
  status: string;
};

type SavedDevice = {
  id: string;
  name: string;
};

function parseIncomingDevices(value: unknown): IncomingDevice[] {
  if (!Array.isArray(value) || value.length > 250) return [];

  const now = new Date().toISOString();
  return value.flatMap((item: unknown): IncomingDevice[] => {
    if (!item || typeof item !== 'object') return [];

    const device = item as Record<string, unknown>;
    if (
      typeof device.name !== 'string' ||
      device.name.length > 100 ||
      typeof device.mac !== 'string' ||
      !/^[0-9a-f:.-]{5,32}$/i.test(device.mac)
    ) {
      return [];
    }

    return [{
      mac: device.mac.toLowerCase(),
      name: device.name,
      ip: typeof device.ip === 'string' ? device.ip.slice(0, 45) : null,
      vendor: typeof device.vendor === 'string' ? device.vendor.slice(0, 100) : null,
      last_seen: now,
    }];
  });
}

export async function POST(req: Request) {
  if (!authorizedAgent(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!body || typeof body !== 'object' || !('devices' in body) || !Array.isArray(body.devices) || body.devices.length > 250) {
    return NextResponse.json({ error: 'devices must be an array (max 250)' }, { status: 400 });
  }

  const incoming = parseIncomingDevices(body.devices);
  const existing: ExistingDevice[] = incoming.length
    ? await db(`wifi_devices?mac=in.(${incoming.map((device: IncomingDevice) => encodeURIComponent(device.mac)).join(',')})&select=mac,status`)
    : [];
  const known = new Map<string, string>(existing.map((device): [string, string] => [device.mac, device.status]));
  const fresh = incoming.filter((device) => !known.has(device.mac));
  const rows = incoming.map((device) => ({
    ...device,
    status: known.get(device.mac) || 'pending',
    updated_at: new Date().toISOString(),
  }));

  if (rows.length) {
    await db('wifi_devices?on_conflict=mac', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(rows),
    });
  }

  for (const device of fresh) {
    const saved: SavedDevice[] = await db(
      `wifi_devices?mac=eq.${encodeURIComponent(device.mac)}&select=id,name`,
    );
    const record = saved[0];
    if (!record) continue;

    await db('wifi_device_events', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        device_id: record.id,
        event_type: 'new_device_detected',
        device_name: record.name,
        ip: device.ip,
        mac: device.mac,
      }),
    });

    await ownerMessage(
      `🚨 PERANGKAT BARU TERDETEKSI\n${record.name}\nIP: ${device.ip || '—'}\nMAC: ${device.mac}\nMenunggu keputusan owner.`,
      {
        inline_keyboard: [[
          { text: 'Allow', callback_data: `allow:${record.id}` },
          { text: 'Block', callback_data: `block:${record.id}` },
        ]],
      },
    );
  }

  return NextResponse.json({
    ok: true,
    received: rows.length,
    newDevices: fresh.length,
    approvalMode: 'manual',
  });
}
