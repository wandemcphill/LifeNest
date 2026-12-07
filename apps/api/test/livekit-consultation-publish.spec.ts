import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const decoratorFactory = () => () => undefined;
const nestCommonStub = {
  BadRequestException: class BadRequestException extends Error {},
  Injectable: decoratorFactory,
  ServiceUnavailableException: class ServiceUnavailableException extends Error {},
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
moduleWithLoad._load = function loadWithNestCommonStub(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }
  return originalLoad(request, parent, isMain);
};

const { LiveKitTokenService } = require('../src/modules/livekit/services/livekit-token.service') as typeof import(
  '../src/modules/livekit/services/livekit-token.service'
);

function withLiveKitEnv(run: () => void) {
  const keys = ['LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET', 'LIVEKIT_WS_URL'] as const;
  const previous = new Map(keys.map((key) => [key, process.env[key]]));
  process.env.LIVEKIT_API_KEY = 'test-livekit-key';
  process.env.LIVEKIT_API_SECRET = 'test-livekit-secret';
  process.env.LIVEKIT_WS_URL = 'wss://livekit.lifenest.test';
  try {
    run();
  } finally {
    for (const key of keys) {
      const value = previous.get(key);
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

test('consultation patients can publish and support patients cannot', () => {
  withLiveKitEnv(() => {
    const service = new LiveKitTokenService();
    const consultation = service.generateRtcToken('healthcare-room-1', 'patient-1', 'patient', {
      healthcareType: 'consultation',
    });
    const support = service.generateRtcToken('healthcare-room-2', 'patient-2', 'patient', {
      healthcareType: 'support',
    });

    assert.equal(consultation.permissions.canPublishAudio, true);
    assert.equal(consultation.permissions.canPublishVideo, true);
    assert.equal(consultation.permissions.canRecord, false);
    assert.equal(support.permissions.canPublishAudio, false);
    assert.equal(support.permissions.canPublishVideo, false);
    assert.equal(support.permissions.canSubscribe, true);
  });
});
