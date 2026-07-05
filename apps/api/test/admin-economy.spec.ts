import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStub = createNestCommonStub();

moduleWithLoad._load = function loadWithStubs(request: string, parent: NodeModule | null, isMain: boolean) {
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }
  if (request.includes('operational-outbox.service')) {
    return { OperationalOutboxService: class OperationalOutboxService {} };
  }
  if (request === '../realtime' || request.endsWith('/realtime')) {
    return { RealtimeEventService: class RealtimeEventService {} };
  }
  if (request.includes('healthcare-pilot-operations.service')) {
    return { HealthcarePilotOperationsService: class HealthcarePilotOperationsService {} };
  }
  if (request.includes('common/prisma/prisma.service')) {
    return { PrismaService: class PrismaService {} };
  }
  if (request.includes('audit/audit.service')) {
    return { AuditService: class AuditService {} };
  }
  if (request.includes('notifications/notification.service')) {
    return { NotificationService: class NotificationService {} };
  }
  if (request.includes('consultations/consultation.service')) {
    return { ConsultationService: class ConsultationService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { AdminEconomyService } = require('../src/modules/admin-economy/admin-economy.service') as typeof import('../src/modules/admin-economy/admin-economy.service');
const { TipCommissionConfig } = require('../src/modules/tipping/tip-commission.config') as typeof import('../src/modules/tipping/tip-commission.config');
const { PostingFeeConfig } = require('../src/modules/posting-fees/posting-fee.config') as typeof import('../src/modules/posting-fees/posting-fee.config');
const { PostingFeeService } = require('../src/modules/posting-fees/posting-fee.service') as typeof import('../src/modules/posting-fees/posting-fee.service');
const { CoinConversionService } = require('../src/modules/coins/coin-conversion.service') as typeof import('../src/modules/coins/coin-conversion.service');
const { PaymentService } = require('../src/modules/payments/payment.service') as typeof import('../src/modules/payments/payment.service');
const { OrgCommerceCommissionConfig } = require('../src/modules/org-commerce/org-commerce-commission.config') as typeof import('../src/modules/org-commerce/org-commerce-commission.config');
const { CommissionPolicyService } = require('../src/modules/commission-policy/commission-policy.service') as typeof import('../src/modules/commission-policy/commission-policy.service');

function makeService() {
  const tip = new TipCommissionConfig(40);
  const conversions = new CoinConversionService(undefined as any, undefined as any, undefined as any);
  const postingFees = new PostingFeeService({} as any, new PostingFeeConfig({ PHOTO: 0, VIDEO: 0, FEATURED: 0 }));
  const payments = new PaymentService();
  const orgCommission = new OrgCommerceCommissionConfig(10);
  const commissionPolicy = new CommissionPolicyService();
  const auditLog: any[] = [];
  const audit = { log: (e: any) => auditLog.push(e) } as any;
  return {
    service: new AdminEconomyService(tip, conversions, postingFees, payments, orgCommission, commissionPolicy, audit),
    tip,
    payments,
    orgCommission,
    commissionPolicy,
    auditLog,
  };
}

test('aggregates all economy settings', () => {
  const { service } = makeService();
  const settings = service.getSettings();
  assert.equal(settings.tipCommissionPercent, 40);
  assert.equal(settings.orgCommerceCommissionPercent, 10);
  assert.equal(settings.providers.defaultProvider, 'paystack');
  assert.deepEqual(settings.postingFees, { PHOTO: 0, VIDEO: 0, FEATURED: 0 });
  assert.equal(typeof settings.coinConversionRate, 'number');
  // Commission policy map is surfaced; consultation defaults to the 40% pass-through.
  assert.deepEqual(settings.commissionPolicies.consultation, { kind: 'percent', pct: 40 });
});

test('re-prices a commission category through the panel', () => {
  const { service, commissionPolicy } = makeService();
  const updated = service.updateSettings({
    commissionPolicies: { consultation: { kind: 'percent', pct: 12 } },
  });
  assert.deepEqual(updated.commissionPolicies.consultation, { kind: 'percent', pct: 12 });
  assert.equal(commissionPolicy.resolve('consultation', 1000).platformAmount, 120);
});

test('a commission-policy change is change-logged with actor and from → to', () => {
  const { service, auditLog } = makeService();
  service.updateSettings(
    { commissionPolicies: { consultation: { kind: 'percent', pct: 12 } } },
    'admin-7',
  );
  const entry = auditLog.find((e) => e.action === 'economy.commission_policy.updated');
  assert.ok(entry, 'expected a commission-policy audit entry');
  assert.equal(entry.actorId, 'admin-7');
  assert.equal(entry.entityId, 'consultation');
  assert.deepEqual(entry.metadata.from, { kind: 'percent', pct: 40 });
  assert.deepEqual(entry.metadata.to, { kind: 'percent', pct: 12 });
});

test('updates tip commission, posting fees, and provider toggles together', () => {
  const { service, tip, payments } = makeService();
  const updated = service.updateSettings({
    tipCommissionPercent: 25,
    postingFees: { VIDEO: 500 },
    defaultProvider: 'korapay',
    autoFailover: true,
    paystackEnabled: false,
  });

  assert.equal(updated.tipCommissionPercent, 25);
  assert.equal(tip.getPercent(), 25);
  assert.equal(updated.postingFees.VIDEO, 500);
  assert.equal(updated.providers.defaultProvider, 'korapay');
  assert.equal(updated.providers.autoFailover, true);
  assert.equal(updated.providers.paystackEnabled, false);
  // delegated to the real provider registry
  assert.equal(payments.getProviderConfig().defaultProvider, 'korapay');
});

test('updates coin conversion rate and fee', () => {
  const { service } = makeService();
  const updated = service.updateSettings({ coinConversionRate: 0.5, coinConversionFeePercent: 15 });
  assert.equal(updated.coinConversionRate, 0.5);
  assert.equal(updated.coinConversionFeePercent, 15);
});

test('rejects invalid commission via the underlying config', () => {
  const { service } = makeService();
  assert.throws(() => service.updateSettings({ tipCommissionPercent: 150 }), /between 0 and 100/);
});

test('updates org-commerce commission and delegates to its config', () => {
  const { service, orgCommission } = makeService();
  const updated = service.updateSettings({ orgCommerceCommissionPercent: 15 });
  assert.equal(updated.orgCommerceCommissionPercent, 15);
  assert.equal(orgCommission.getPercent(), 15);
  assert.equal(orgCommission.getRate(), 0.15);
});

test('rejects invalid org-commerce commission via the underlying config', () => {
  const { service } = makeService();
  assert.throws(
    () => service.updateSettings({ orgCommerceCommissionPercent: -5 }),
    /between 0 and 100/,
  );
});
