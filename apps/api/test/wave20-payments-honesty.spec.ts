import assert from 'node:assert/strict';
import test from 'node:test';
import { ServiceUnavailableException } from '@nestjs/common';
import { PaymentService } from '../src/modules/payments/payment.service';
import { UserService } from '../src/modules/users/user.service';

test('payment intent stays unpaid when provider secrets are absent', async () => {
  const payments = new PaymentService();

  await assert.rejects(
    () =>
      payments.initializePaymentProviderBacked({
        amount: 1500,
        provider: 'paystack',
        purpose: 'wallet_topup',
        email: 'member@example.com',
        recipientType: 'customer',
        recipientId: 'acct-1',
      }),
    (error: unknown) => {
      assert.ok(error instanceof ServiceUnavailableException);
      const body = (error as ServiceUnavailableException).getResponse() as {
        paid?: boolean;
        walletCredited?: boolean;
        status?: string;
        reason?: string;
      };
      assert.equal(body.paid, false);
      assert.equal(body.walletCredited, false);
      assert.equal(body.status, 'unavailable');
      assert.equal(body.reason, 'provider_secret_missing');
      return true;
    },
  );

  const stored = payments.initializeTransaction({
    amount: 1500,
    provider: 'korapay',
    purpose: 'wallet_topup',
    recipientType: 'customer',
    recipientId: 'acct-1',
  });
  const refreshed = await payments.refreshPaymentStatus(stored.reference);
  assert.equal(refreshed.transaction?.status, 'initialized');
  assert.equal(refreshed.walletCredited, false);
  assert.equal(refreshed.providerCheck, 'unavailable');
  assert.equal(refreshed.reason, 'provider_secret_missing');
});

test('parent or guardian review is optional profile state', () => {
  const users = new UserService();
  const before = users.getProfile('member-1');
  assert.equal(before.onboarding.parentGuardianReviewRequested, false);
  assert.equal(before.onboarding.safetyConsentAccepted, false);

  const saved = users.updateProfile('member-1', {
    parentGuardianReviewRequested: true,
  });
  assert.equal(saved.onboarding.parentGuardianReviewRequested, true);
  assert.equal(saved.onboarding.safetyConsentAccepted, false);

  const cleared = users.updateProfile('member-1', {
    parentGuardianReviewRequested: false,
  });
  assert.equal(cleared.onboarding.parentGuardianReviewRequested, false);
});
