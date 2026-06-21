import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ValidationPipe } from '@nestjs/common';
import {
  RefreshDeviceDto,
  RegisterDeviceDto,
  UnregisterDeviceDto,
} from '../src/modules/firebase/device-token.dto';

// Reproduces the production global pipe: whitelist strips any property that has
// no class-validator decorator. These tests fail if the DTO decorators are
// removed (the original bug: deviceToken/platform stripped -> "deviceToken is
// required" even when supplied).
const pipe = new ValidationPipe({ whitelist: true, transform: true });

function transform(metatype: unknown, value: unknown): Promise<unknown> {
  return pipe.transform(value, { type: 'body', metatype: metatype as never, data: '' });
}

test('RegisterDeviceDto keeps whitelisted fields (regression: stripped deviceToken)', async () => {
  const out = (await transform(RegisterDeviceDto, {
    deviceToken: 'fcm-token-abc',
    platform: 'android',
    appVersion: '1.2.3',
  })) as RegisterDeviceDto;

  assert.equal(out.deviceToken, 'fcm-token-abc');
  assert.equal(out.platform, 'android');
  assert.equal(out.appVersion, '1.2.3');
});

test('RegisterDeviceDto strips unknown fields but keeps valid ones', async () => {
  const out = (await transform(RegisterDeviceDto, {
    deviceToken: 't',
    platform: 'ios',
    injected: 'should-be-removed',
  })) as Record<string, unknown>;

  assert.equal(out.deviceToken, 't');
  assert.equal(out.injected, undefined);
});

test('RegisterDeviceDto rejects missing deviceToken', async () => {
  await assert.rejects(() => transform(RegisterDeviceDto, { platform: 'ios' }));
});

test('RegisterDeviceDto rejects an invalid platform', async () => {
  await assert.rejects(() => transform(RegisterDeviceDto, { deviceToken: 't', platform: 'desktop' }));
});

test('UnregisterDeviceDto keeps deviceToken and rejects when absent', async () => {
  const out = (await transform(UnregisterDeviceDto, { deviceToken: 't' })) as UnregisterDeviceDto;
  assert.equal(out.deviceToken, 't');
  await assert.rejects(() => transform(UnregisterDeviceDto, {}));
});

test('RefreshDeviceDto accepts token-only and rejects an invalid platform', async () => {
  const out = (await transform(RefreshDeviceDto, { deviceToken: 't' })) as RefreshDeviceDto;
  assert.equal(out.deviceToken, 't');
  await assert.rejects(() => transform(RefreshDeviceDto, { deviceToken: 't', platform: 'nope' }));
});
