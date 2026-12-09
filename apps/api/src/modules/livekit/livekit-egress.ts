import { createHmac } from 'crypto';

export interface LiveKitEgressResult {
  readonly started: boolean;
  readonly provider: 'livekit';
  readonly egressId?: string;
  readonly reason: string;
}

export async function startLiveKitRoomEgress(roomName: string): Promise<LiveKitEgressResult> {
  const apiKey = `${process.env.LIVEKIT_API_KEY || ''}`.trim();
  const apiSecret = `${process.env.LIVEKIT_API_SECRET || ''}`.trim();
  const serverUrl = `${process.env.LIVEKIT_WS_URL || ''}`.trim();
  if (!apiKey || !apiSecret || !serverUrl) {
    return {
      started: false,
      provider: 'livekit',
      reason: 'LiveKit egress is not configured, so no egress was started.',
    };
  }
  const fetchImpl = (globalThis as { fetch?: typeof fetch }).fetch;
  if (typeof fetchImpl !== 'function') {
    return {
      started: false,
      provider: 'livekit',
      reason: 'LiveKit egress has no HTTP client, so no egress was started.',
    };
  }
  const now = Math.floor(Date.now() / 1000);
  const token = signEgressToken(apiKey, apiSecret, now);
  const endpoint = `${serverUrl.replace(/^ws/i, 'http').replace(/\/+$/, '')}/twirp/livekit.Egress/StartRoomCompositeEgress`;
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ room_name: roomName }),
  });
  if (!response.ok) {
    return {
      started: false,
      provider: 'livekit',
      reason: `LiveKit egress was not accepted (${response.status}).`,
    };
  }
  const body = await response.json().catch(() => ({})) as { egress_id?: string; egressId?: string };
  return {
    started: true,
    provider: 'livekit',
    egressId: body.egress_id || body.egressId,
    reason: 'LiveKit accepted the room egress.',
  };
}

function signEgressToken(apiKey: string, apiSecret: string, now: number): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    iss: apiKey,
    sub: apiKey,
    nbf: now - 5,
    exp: now + 60,
    video: { roomRecord: true },
  })).toString('base64url');
  const signature = createHmac('sha256', apiSecret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${signature}`;
}
