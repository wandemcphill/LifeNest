import { Injectable, ServiceUnavailableException } from '@nestjs/common';

export const LIVEKIT_ROOM_PROVIDER = 'LIVEKIT_ROOM_PROVIDER';

export interface LiveKitServerCredentials {
  apiKey: string;
  apiSecret: string;
  serverUrl: string;
}

export interface LiveKitProviderResult {
  provider: 'livekit';
  status: 'sent' | 'disabled' | 'unavailable';
  action: 'room_end' | 'egress_start' | 'validate';
  egressId?: string;
  message?: string;
}

export interface LiveKitRoomProvider {
  validateCredentials(credentials: LiveKitServerCredentials): Promise<LiveKitProviderResult>;
  endRoom(
    credentials: LiveKitServerCredentials,
    input: { roomName: string; reason?: string },
  ): Promise<LiveKitProviderResult>;
  startRoomCompositeEgress(
    credentials: LiveKitServerCredentials,
    input: { roomName: string; output?: Record<string, unknown> },
  ): Promise<LiveKitProviderResult>;
}

@Injectable()
export class LiveKitSdkRoomProvider implements LiveKitRoomProvider {
  async validateCredentials(
    credentials: LiveKitServerCredentials,
  ): Promise<LiveKitProviderResult> {
    this.requireCredentialFields(credentials);
    return {
      provider: 'livekit',
      status: 'sent',
      action: 'validate',
    };
  }

  async endRoom(
    credentials: LiveKitServerCredentials,
    input: { roomName: string; reason?: string },
  ): Promise<LiveKitProviderResult> {
    this.requireCredentialFields(credentials);
    const sdk = this.loadSdk();
    const RoomServiceClient = sdk.RoomServiceClient;

    if (typeof RoomServiceClient !== 'function') {
      throw new ServiceUnavailableException(
        'LiveKit room service client is unavailable.',
      );
    }

    const client = new RoomServiceClient(
      credentials.serverUrl,
      credentials.apiKey,
      credentials.apiSecret,
    );

    if (typeof client.deleteRoom !== 'function') {
      throw new ServiceUnavailableException(
        'LiveKit room end is unavailable in this runtime.',
      );
    }

    await client.deleteRoom(input.roomName);
    return {
      provider: 'livekit',
      status: 'sent',
      action: 'room_end',
    };
  }

  async startRoomCompositeEgress(
    credentials: LiveKitServerCredentials,
    input: { roomName: string; output?: Record<string, unknown> },
  ): Promise<LiveKitProviderResult> {
    this.requireCredentialFields(credentials);
    const sdk = this.loadSdk();
    const EgressClient = sdk.EgressClient;

    if (typeof EgressClient !== 'function') {
      throw new ServiceUnavailableException(
        'LiveKit egress client is unavailable.',
      );
    }

    const client = new EgressClient(
      credentials.serverUrl,
      credentials.apiKey,
      credentials.apiSecret,
    );

    if (typeof client.startRoomCompositeEgress !== 'function') {
      throw new ServiceUnavailableException(
        'LiveKit room composite egress is unavailable in this runtime.',
      );
    }

    const egress = await client.startRoomCompositeEgress(
      input.roomName,
      input.output || {},
    );

    return {
      provider: 'livekit',
      status: 'sent',
      action: 'egress_start',
      egressId: egress?.egressId || egress?.id,
    };
  }

  private loadSdk() {
    try {
      const dynamicRequire = eval('require') as (name: string) => any;
      return dynamicRequire('livekit-server-sdk');
    } catch {
      throw new ServiceUnavailableException(
        'LiveKit server SDK is unavailable in this runtime.',
      );
    }
  }

  private requireCredentialFields(credentials: LiveKitServerCredentials) {
    if (!credentials.apiKey || !credentials.apiSecret || !credentials.serverUrl) {
      throw new ServiceUnavailableException(
        'Secure room media is not configured.',
      );
    }
  }
}
