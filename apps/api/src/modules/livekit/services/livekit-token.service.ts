import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHmac } from 'crypto';

export type LiveKitRoomRole =
  | 'creator'
  | 'speaker'
  | 'listener'
  | 'provider'
  | 'patient'
  | 'clinical_moderator';

type NormalizedRtcRole = 'provider' | 'patient' | 'clinical_moderator';

const DEFAULT_RTC_TOKEN_TTL_SECONDS = 10 * 60;
const MAX_RTC_TOKEN_TTL_SECONDS = 15 * 60;

@Injectable()
export class LiveKitTokenService {
  generateRtcToken(
    channelName: string,
    uid: string,
    role: LiveKitRoomRole = 'listener',
    options: { ttlSeconds?: number; roomId?: string; healthcareType?: string } = {},
  ) {
    const roomName = `${channelName || ''}`.trim();
    const participantIdentity = `${uid || ''}`.trim();

    if (!roomName) {
      throw new BadRequestException('channelName is required.');
    }

    if (!participantIdentity) {
      throw new BadRequestException('uid is required.');
    }

    const apiKey = `${process.env.LIVEKIT_API_KEY || ''}`.trim();
    const apiSecret = `${process.env.LIVEKIT_API_SECRET || ''}`.trim();
    const serverUrl = `${process.env.LIVEKIT_WS_URL || ''}`.trim();

    if (!apiKey || !apiSecret || !serverUrl) {
      throw new ServiceUnavailableException(
        'Secure room media is not configured.',
      );
    }

    const normalizedRole = this.normaliseRole(role);
    const ttlSeconds = this.ttlSeconds(options.ttlSeconds);
    const now = Math.floor(Date.now() / 1000);
    const expiresAt = now + ttlSeconds;
    const permissions = this.permissionsFor(normalizedRole, options.healthcareType);
    const token = this.signJwt(
      {
        iss: apiKey,
        sub: participantIdentity,
        name: participantIdentity,
        nbf: now - 5,
        exp: expiresAt,
        video: {
          roomJoin: true,
          room: roomName,
          canPublish: permissions.canPublishAudio || permissions.canPublishVideo,
          canPublishData: permissions.canPublishData,
          canSubscribe: permissions.canSubscribe,
          canUpdateOwnMetadata: false,
        },
        metadata: JSON.stringify({
          role: normalizedRole,
          roomId: options.roomId || roomName,
        }),
      },
      apiSecret,
    );

    return {
      provider: 'livekit',
      platform: 'LifeNest',
      serverUrl,
      roomName,
      channelName: roomName,
      participantIdentity,
      uid: participantIdentity,
      role: normalizedRole,
      token,
      expiresAt: new Date(expiresAt * 1000).toISOString(),
      expiresInSeconds: ttlSeconds,
      readiness: {
        configured: true,
        fakeToken: false,
        secureTransportRequired: true,
      },
      permissions,
    };
  }

  private normaliseRole(role: any): NormalizedRtcRole {
    const normalized = `${role || ''}`.trim().toLowerCase();
    if (normalized === 'provider' || normalized === 'creator') {
      return 'provider';
    }
    if (normalized === 'clinical_moderator' || normalized === 'speaker') {
      return 'clinical_moderator';
    }

    return 'patient';
  }

  private permissionsFor(role: NormalizedRtcRole, healthcareType?: string) {
    const consultationPatient =
      role === 'patient' && `${healthcareType || ''}`.trim().toLowerCase() === 'consultation';
    const canPublish =
      role === 'provider' || role === 'clinical_moderator' || consultationPatient;
    return {
      canPublishAudio: canPublish,
      canPublishVideo: canPublish,
      canSubscribe: true,
      canPublishData: canPublish,
      canRecord: false,
      canChat: false,
      canTip: false,
    };
  }

  private ttlSeconds(value?: number) {
    const configured = Number(
      value ?? process.env.LIFENEST_RTC_TOKEN_TTL_SECONDS,
    );
    if (!Number.isFinite(configured) || configured <= 0) {
      return DEFAULT_RTC_TOKEN_TTL_SECONDS;
    }

    return Math.min(Math.floor(configured), MAX_RTC_TOKEN_TTL_SECONDS);
  }

  private signJwt(payload: Record<string, unknown>, secret: string) {
    const header = this.base64UrlJson({ alg: 'HS256', typ: 'JWT' });
    const body = this.base64UrlJson(payload);
    const signature = createHmac('sha256', secret)
      .update(`${header}.${body}`)
      .digest('base64url');

    return `${header}.${body}.${signature}`;
  }

  private base64UrlJson(value: Record<string, unknown>) {
    return Buffer.from(JSON.stringify(value)).toString('base64url');
  }
}
