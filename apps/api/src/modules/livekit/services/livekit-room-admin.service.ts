import { Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';
import { createHmac } from 'crypto';

type AdminFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

export interface ParticipantPermissionUpdate {
  readonly canPublish?: boolean;
  readonly canSubscribe?: boolean;
  readonly canPublishData?: boolean;
}

/**
 * Phase 11 — LiveKit server-side participant control via the Twirp REST API.
 * Signs a short-lived admin JWT (video.roomAdmin) per call. All methods are
 * best-effort from callers (moderation/stage) — callers keep their own durable
 * state as the source of truth and apply these to the live session when LiveKit
 * is configured.
 */
@Injectable()
export class LiveKitRoomAdminService {
  // `fetchImpl` is a test seam, not a DI dependency: its type erases to the bare
  // `Function` token, which Nest cannot resolve. `@Optional()` makes Nest inject
  // `undefined` here so production falls back to `globalThis.fetch` (see `call`).
  constructor(@Optional() private readonly fetchImpl?: AdminFetch) {}

  async updateParticipant(roomId: string, identity: string, permission: ParticipantPermissionUpdate): Promise<void> {
    await this.call('UpdateParticipant', {
      room: roomId,
      identity,
      permission: {
        ...(permission.canPublish !== undefined ? { can_publish: permission.canPublish } : {}),
        ...(permission.canSubscribe !== undefined ? { can_subscribe: permission.canSubscribe } : {}),
        ...(permission.canPublishData !== undefined ? { can_publish_data: permission.canPublishData } : {}),
      },
    });
  }

  async removeParticipant(roomId: string, identity: string): Promise<void> {
    await this.call('RemoveParticipant', { room: roomId, identity });
  }

  /** Best-effort mute by revoking publish permission for the participant. */
  async setParticipantMuted(roomId: string, identity: string, muted: boolean): Promise<void> {
    await this.updateParticipant(roomId, identity, { canPublish: !muted });
  }

  /**
   * Best-effort deafen by revoking the participant's subscribe permission — a
   * deafened participant stops receiving (hearing) other participants' tracks.
   */
  async setParticipantDeafened(roomId: string, identity: string, deafened: boolean): Promise<void> {
    await this.updateParticipant(roomId, identity, { canSubscribe: !deafened });
  }

  /**
   * Put a participant into (or out of) audience-only mode: an audience member can
   * still subscribe (listen/watch) but cannot publish audio, video, or data.
   * Promoting back to speaker is the inverse (audienceOnly=false).
   */
  async setAudienceMode(roomId: string, identity: string, audienceOnly: boolean): Promise<void> {
    await this.updateParticipant(roomId, identity, {
      canPublish: !audienceOnly,
      canPublishData: !audienceOnly,
      canSubscribe: true,
    });
  }

  private async call(method: string, body: Record<string, unknown>): Promise<void> {
    const { apiKey, apiSecret, baseUrl } = this.config();
    const fetchImpl = this.fetchImpl || ((globalThis as any).fetch as AdminFetch | undefined);
    if (typeof fetchImpl !== 'function') {
      throw new ServiceUnavailableException('A fetch implementation is required for LiveKit admin calls.');
    }
    const token = this.signAdminJwt(apiKey, apiSecret, String(body.room || ''));
    const response = await fetchImpl(`${baseUrl}/twirp/livekit.RoomService/${method}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const message = await response.text().catch(() => '');
      throw new Error(`LiveKit ${method} failed (${response.status}): ${message}`);
    }
  }

  private config(): { apiKey: string; apiSecret: string; baseUrl: string } {
    const apiKey = `${process.env.LIVEKIT_API_KEY || ''}`.trim();
    const apiSecret = `${process.env.LIVEKIT_API_SECRET || ''}`.trim();
    const wsUrl = `${process.env.LIVEKIT_WS_URL || process.env.LIVEKIT_URL || ''}`.trim();
    const apiUrl = `${process.env.LIVEKIT_API_URL || ''}`.trim();
    const baseUrl = (apiUrl || wsUrl.replace(/^ws/, 'http')).replace(/\/+$/, '');
    if (!apiKey || !apiSecret || !baseUrl) {
      throw new ServiceUnavailableException('LiveKit admin API is not configured.');
    }
    return { apiKey, apiSecret, baseUrl };
  }

  private signAdminJwt(apiKey: string, apiSecret: string, room: string): string {
    const now = Math.floor(Date.now() / 1000);
    const header = this.b64({ alg: 'HS256', typ: 'JWT' });
    const payload = this.b64({
      iss: apiKey,
      nbf: now - 5,
      exp: now + 60,
      video: { roomAdmin: true, room },
    });
    const signature = createHmac('sha256', apiSecret).update(`${header}.${payload}`).digest('base64url');
    return `${header}.${payload}.${signature}`;
  }

  private b64(value: Record<string, unknown>): string {
    return Buffer.from(JSON.stringify(value)).toString('base64url');
  }
}
