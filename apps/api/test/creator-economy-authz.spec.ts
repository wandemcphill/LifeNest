import assert from 'node:assert/strict';
import test from 'node:test';
import { CreatorEconomyController } from '../src/modules/creator-economy/creator-economy.controller';
import { CreatorEconomyService } from '../src/modules/creator-economy/creator-economy.service';
import { LIFENEST_QUEUE_PROCESSORS } from '../src/modules/redis/queue-processors';

const member = {
  id: 'user-1',
  email: 'ada@example.com',
  role: 'user' as const,
  verified: true,
};

test('creator economy mutations do not record unpaid tips or grant hosting', () => {
  const economy = new CreatorEconomyService();

  assert.throws(
    () => economy.recordTip({ creatorId: 'user-1', amount: 1500 }),
    /wallet settlement/,
  );
  assert.throws(
    () => economy.recordRoomRental({ creatorId: 'user-1', amount: 5000 }),
    /wallet settlement/,
  );
  assert.equal(economy.creatorMetrics('user-1').tips, 0);
  assert.equal(economy.creatorMetrics('user-1').roomRentals, 0);
  assert.equal(economy.canHostCreatorRoom('user-1').canHost, false);
  assert.equal(economy.canHostCreatorRoom('user-1').activeRoomRentals, 0);
});

test('creator economy routes require the signed-in account', () => {
  const controller = new CreatorEconomyController(new CreatorEconomyService());

  assert.throws(
    () => controller.recordTip(undefined, { creatorId: 'user-1', amount: 100 }),
    /Sign in is required/,
  );
  assert.throws(
    () => controller.recordTip(member, { creatorId: 'user-2', amount: 100 }),
    /signed-in account/,
  );
  assert.throws(
    () => controller.recordTip(member, { creatorId: 'user-1', amount: 100 }),
    /wallet settlement/,
  );
});

test('push delivery without a device token fails instead of reporting success', async () => {
  const result = await LIFENEST_QUEUE_PROCESSORS['push-notifications']({
    id: 'job-1',
    name: 'deliver-push-notification',
    data: {
      notificationId: 'note-1',
      userId: 'user-1',
      type: 'support_thread_update',
      dedupeKey: 'dedupe-1',
      sensitivePreviewPolicy: 'generic',
      targetRoute: '/notifications',
      requestedAt: '2026-12-07T00:00:00.000Z',
    },
  });

  assert.equal(result.status, 'failed');
  assert.equal(result.resultType, 'failed');
});
