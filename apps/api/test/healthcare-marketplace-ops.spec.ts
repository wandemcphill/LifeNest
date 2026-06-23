import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';
import { createTestNotificationService } from './helpers/notification-test-repository';

class TestBadRequestException extends Error {}
class TestServiceUnavailableException extends Error {}

const noopDecorator = () => undefined;
const decoratorFactory = () => noopDecorator;
class TestLogger {
  debug() {}
  error() {}
  log() {}
  verbose() {}
  warn() {}
}
const nestCommonStub = {
  mixin: <T>(cls: T): T => cls,

  Inject: () => () => undefined,
  BadRequestException: TestBadRequestException,
  Global: decoratorFactory,
  Injectable: decoratorFactory,
  Logger: TestLogger,
  Module: decoratorFactory,
  Optional: decoratorFactory,
  ServiceUnavailableException: TestServiceUnavailableException,
  SetMetadata: decoratorFactory,
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;

const nestCommonStubProxy = createNestCommonStub(nestCommonStub);

moduleWithLoad._load = function loadWithNestCommonStub(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
  }
  if (request === '@nestjs/core') {
    return { Reflector: class TestReflector {} };
  }

  return originalLoad(request, parent, isMain);
};

const { ConsultationService } =
  require('../src/modules/consultations/consultation.service') as typeof import('../src/modules/consultations/consultation.service');
const { HealthcareMarketplaceOpsService } =
  require('../src/modules/healthcare-marketplace-ops/healthcare-marketplace-ops.service') as typeof import('../src/modules/healthcare-marketplace-ops/healthcare-marketplace-ops.service');
const { HealthcareOperationalGovernanceService } =
  require('../src/modules/healthcare-marketplace-ops/healthcare-operational-governance.service') as typeof import('../src/modules/healthcare-marketplace-ops/healthcare-operational-governance.service');
const { HealthcarePilotOperationsService } =
  require('../src/modules/healthcare-marketplace-ops/healthcare-pilot-operations.service') as typeof import('../src/modules/healthcare-marketplace-ops/healthcare-pilot-operations.service');
const { HealthcarePilotFreezeGuard } =
  require('../src/modules/healthcare-marketplace-ops/healthcare-pilot-freeze.guard') as typeof import('../src/modules/healthcare-marketplace-ops/healthcare-pilot-freeze.guard');
const { NotificationService } =
  require('../src/modules/notifications/notification.service') as typeof import('../src/modules/notifications/notification.service');
const { ProfessionalService } =
  require('../src/modules/professionals/professional.service') as typeof import('../src/modules/professionals/professional.service');
const { VerificationService } =
  require('../src/modules/verification/verification.service') as typeof import('../src/modules/verification/verification.service');

class MemoryGovernancePersistence {
  readonly accessEvents = new Map<string, any>();
  readonly reviews = new Map<string, any>();
  readonly suspensions = new Map<string, any>();
  readonly escalations = new Map<string, any>();
  readonly incidents = new Map<string, any>();
  readonly discoveryPolicies = new Map<string, any>();
  readonly pilotConfigurations = new Map<string, any>();
  readonly pilotFreezes = new Map<string, any>();
  readonly pilotOnboardings = new Map<string, any>();
  readonly pilotMonitoringSnapshots = new Map<string, any>();
  readonly pilotReviewQueue = new Map<string, any>();

  async persistHealthcareReviewerAccessEvent(event: any) {
    this.accessEvents.set(event.id, this.clone(event));
    return { persisted: true };
  }

  async listHealthcareReviewerAccessEvents() {
    return Array.from(this.accessEvents.values()).map((event) => this.clone(event));
  }

  async persistHealthcareOperationalReview(review: any) {
    this.reviews.set(review.id, this.clone(review));
    return { persisted: true };
  }

  async listHealthcareOperationalReviews() {
    return Array.from(this.reviews.values()).map((review) => this.clone(review));
  }

  async persistHealthcareOperationalSuspension(suspension: any) {
    this.suspensions.set(suspension.id, this.clone(suspension));
    return { persisted: true };
  }

  async listHealthcareOperationalSuspensions() {
    return Array.from(this.suspensions.values()).map((suspension) =>
      this.clone(suspension),
    );
  }

  async persistHealthcareOperationalEscalation(escalation: any) {
    this.escalations.set(escalation.id, this.clone(escalation));
    return { persisted: true };
  }

  async listHealthcareOperationalEscalations() {
    return Array.from(this.escalations.values()).map((escalation) =>
      this.clone(escalation),
    );
  }

  async persistHealthcareOperationalIncident(incident: any) {
    this.incidents.set(incident.id, this.clone(incident));
    return { persisted: true };
  }

  async listHealthcareOperationalIncidents() {
    return Array.from(this.incidents.values()).map((incident) =>
      this.clone(incident),
    );
  }

  async persistHealthcareDiscoveryGovernance(policy: any) {
    this.discoveryPolicies.set(`${policy.subjectType}:${policy.subjectId}`, this.clone(policy));
    return { persisted: true };
  }

  async listHealthcareDiscoveryGovernance() {
    return Array.from(this.discoveryPolicies.values()).map((policy) =>
      this.clone(policy),
    );
  }

  async persistHealthcarePilotConfiguration(config: any) {
    this.pilotConfigurations.set(config.key, this.clone(config));
    return { persisted: true };
  }

  async listHealthcarePilotConfigurations() {
    return Array.from(this.pilotConfigurations.values()).map((config) =>
      this.clone(config),
    );
  }

  async persistHealthcarePilotFreezeControl(freeze: any) {
    this.pilotFreezes.set(freeze.id, this.clone(freeze));
    return { persisted: true };
  }

  async listHealthcarePilotFreezeControls() {
    return Array.from(this.pilotFreezes.values()).map((freeze) =>
      this.clone(freeze),
    );
  }

  async persistHealthcarePilotProviderOnboarding(onboarding: any) {
    this.pilotOnboardings.set(onboarding.id, this.clone(onboarding));
    return { persisted: true };
  }

  async listHealthcarePilotProviderOnboarding() {
    return Array.from(this.pilotOnboardings.values()).map((onboarding) =>
      this.clone(onboarding),
    );
  }

  async persistHealthcarePilotMonitoringSnapshot(snapshot: any) {
    this.pilotMonitoringSnapshots.set(snapshot.id, this.clone(snapshot));
    return { persisted: true };
  }

  async listHealthcarePilotMonitoringSnapshots() {
    return Array.from(this.pilotMonitoringSnapshots.values()).map((snapshot) =>
      this.clone(snapshot),
    );
  }

  async persistHealthcarePilotReviewQueueItem(item: any) {
    this.pilotReviewQueue.set(item.id, this.clone(item));
    return { persisted: true };
  }

  async listHealthcarePilotReviewQueueItems() {
    return Array.from(this.pilotReviewQueue.values()).map((item) =>
      this.clone(item),
    );
  }

  private clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value));
  }
}

class MemoryAudit {
  readonly events: any[] = [];

  log(event: any) {
    this.events.push(event);
    return event;
  }
}

test('credential expiry reminders enqueue generic renewal notifications once', async () => {
  const verification = new VerificationService();
  const consultations = new ConsultationService();
  const professionals = new ProfessionalService();
  const notifications = createTestNotificationService(NotificationService);
  const ops = new HealthcareMarketplaceOpsService(
    verification,
    consultations,
    professionals,
    notifications,
  );
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000).toISOString();
  const submitted = verification.submitVerification({
    subjectType: 'professional',
    subjectId: 'professional-reminder',
    submittedBy: 'provider-reminder-user',
    credentialType: 'professional_license',
    expiresAt,
  });

  await verification.approve(verification.beginReview(submitted.id).id);

  const first = ops.runCredentialExpiryReminderJob({
    now,
    withinDays: 30,
  });
  const second = ops.runCredentialExpiryReminderJob({
    now,
    withinDays: 30,
  });
  const providerNotifications = await notifications.listNotifications('provider-reminder-user');

  assert.equal(first.affected, 1);
  assert.equal(first.items[0].status, 'enqueued');
  assert.equal(first.items[0].daysUntilExpiry, 10);
  assert.equal(second.affected, 0);
  assert.equal(second.items[0].status, 'skipped_duplicate');
  assert.equal(providerNotifications.length, 1);
  assert.equal(providerNotifications[0].title, 'Verification renewal needed');
  assert.equal(
    providerNotifications[0].metadata?.jobName,
    'healthcare-credential-expiry-reminders',
  );
});

test('badge revocation on expiry expires verifications and clears trust badges', async () => {
  const verification = new VerificationService();
  const ops = new HealthcareMarketplaceOpsService(
    verification,
    new ConsultationService(),
    new ProfessionalService(),
    createTestNotificationService(NotificationService),
  );
  const now = new Date();
  const submitted = verification.submitVerification({
    subjectType: 'professional',
    subjectId: 'professional-expired',
    submittedBy: 'provider-expired-user',
    credentialType: 'professional_license',
    expiresAt: new Date(now.getTime() - 1000).toISOString(),
  });
  const approved = await verification.approve(verification.beginReview(submitted.id).id);

  assert.equal(approved.trustBadge?.type, 'professional_license_verified');

  const result = ops.runBadgeRevocationOnExpiryJob({ now });
  const updated = verification.getVerification(approved.id);
  const trust = verification.subjectTrust('professional', 'professional-expired');

  assert.equal(result.affected, 1);
  assert.equal(result.items[0].status, 'expired');
  assert.equal(updated?.status, 'expired');
  assert.equal(updated?.trustBadge, undefined);
  assert.equal(trust.directoryEligible, false);
});

test('stale slot hold release uses the consultation hold release API', () => {
  const consultations = new ConsultationService();
  const ops = new HealthcareMarketplaceOpsService(
    new VerificationService(),
    consultations,
    new ProfessionalService(),
    createTestNotificationService(NotificationService),
  );
  const hold = consultations.createSlotHold({
    patientId: 'patient-stale-hold',
    professionalId: 'professional-stale-hold',
    scheduledFor: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    expiresInMinutes: 1,
  });
  const now = new Date(new Date(hold.expiresAt).getTime() + 1000);

  const result = ops.runStaleSlotHoldReleaseJob({ now });
  const [released] = consultations.listSlotHolds('patient-stale-hold');

  assert.equal(result.affected, 1);
  assert.equal(result.items[0].status, 'released');
  assert.equal(result.items[0].holdId, hold.id);
  assert.equal(released.status, 'released');
});

test('availability cleanup removes expired windows and preserves active schedule', async () => {
  const professionals = new ProfessionalService();
  const ops = new HealthcareMarketplaceOpsService(
    new VerificationService(),
    new ConsultationService(professionals),
    professionals,
    createTestNotificationService(NotificationService),
  );
  const now = new Date();
  const professional = await professionals.onboardProfessional('doctor_on_call', {
    displayName: 'Cleanup Doctor',
  });
  const expired = professionals.publishAvailability(professional.id, {
    dayOfWeek: now.getUTCDay(),
    startsAt: '09:00',
    endsAt: '10:00',
    effectiveUntil: new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(),
  }).availabilitySchedule[0];
  const active = professionals.publishAvailability(professional.id, {
    dayOfWeek: now.getUTCDay(),
    startsAt: '10:00',
    endsAt: '11:00',
    effectiveUntil: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
  }).availabilitySchedule[1];

  const result = ops.runAvailabilityCleanupJob({ now });
  const remaining = professionals.listAvailabilitySchedule(professional.id);

  assert.equal(result.affected, 1);
  assert.equal(result.items[0].status, 'removed');
  assert.equal(result.items[0].windowId, expired.id);
  assert.deepEqual(
    remaining.map((window) => window.id),
    [active.id],
  );
});

test('healthcare reviewer access denials persist durable lineage', async () => {
  const persistence = new MemoryGovernancePersistence();
  const audit = new MemoryAudit();
  const governance = new HealthcareOperationalGovernanceService(
    persistence as any,
    audit as any,
  );

  assert.throws(
    () =>
      governance.requireReviewerAccess({
        actorId: 'reviewer-no-reason',
        actorRole: 'trust_operator',
        action: 'healthcare_review.provider_trust',
        subjectType: 'provider',
        subjectId: 'provider-denied',
        source: 'test',
        idempotencyKey: 'denied-once',
      }),
    /operational reason/i,
  );
  await governance.flushGovernancePersistence();

  const [event] = await persistence.listHealthcareReviewerAccessEvents();
  assert.equal(event.outcome, 'denied');
  assert.equal(event.actorId, 'reviewer-no-reason');
  assert.equal(event.subjectId, 'provider-denied');
  assert.equal(audit.events[0].action, 'healthcare.reviewer_access.denied');
});

test('operational reviews and escalations preserve reviewer evidence lineage after restart', async () => {
  const persistence = new MemoryGovernancePersistence();
  const governance = new HealthcareOperationalGovernanceService(persistence as any);
  const escalation = governance.createEscalation({
    escalationType: 'clinical_harm_report',
    severity: 'critical',
    subjectType: 'provider',
    subjectId: 'provider-harm-review',
    actorId: 'clinical-safety-reviewer',
    actorRole: 'clinical_safety',
    reason: 'Patient harm report requires urgent review',
    evidence: { reportId: 'harm-report-1' },
    linkedEntities: {
      consultationId: 'consultation-harm-1',
      moderationCaseId: 'moderation-harm-1',
    },
    assignedTo: 'senior-clinical-reviewer',
    idempotencyKey: 'harm-escalation-once',
  });
  const review = governance.recordOperationalReview({
    subjectType: 'provider',
    subjectId: 'provider-harm-review',
    reviewerId: 'senior-clinical-reviewer',
    reviewerRole: 'clinical_safety',
    reviewType: 'clinical_safety_review',
    decision: 'emergency_trust_freeze',
    reason: 'Evidence supports immediate trust freeze',
    evidenceReviewed: { reportId: 'harm-report-1', screenshots: 2 },
    previousStatus: 'approved',
    nextStatus: 'suspended',
    escalationId: escalation.id,
    overrideLineage: { overrideReason: 'clinical safety emergency' },
    idempotencyKey: 'clinical-review-once',
  });
  const replay = governance.recordOperationalReview({
    subjectType: 'provider',
    subjectId: 'provider-harm-review',
    reviewerId: 'senior-clinical-reviewer',
    reviewType: 'clinical_safety_review',
    decision: 'different',
    reason: 'replay should not mutate',
    idempotencyKey: 'clinical-review-once',
  });
  await governance.flushGovernancePersistence();

  const restarted = new HealthcareOperationalGovernanceService(persistence as any);
  await restarted.hydrateDurableState();

  assert.equal(escalation.status, 'assigned');
  assert.equal(review.id, replay.id);
  assert.equal(review.escalationId, escalation.id);
  assert.equal((review.evidenceReviewed as any).screenshots, 2);
  assert.equal(restarted.listOperationalReviews().length, 1);
  assert.equal(restarted.listEscalations()[0].severity, 'critical');
});

test('emergency suspension gates discovery and reinstatement restores visibility', async () => {
  const persistence = new MemoryGovernancePersistence();
  const governance = new HealthcareOperationalGovernanceService(persistence as any);

  const suspension = governance.createSuspension({
    subjectType: 'pharmacy',
    subjectId: 'pharmacy-legitimacy-risk',
    suspensionType: 'emergency_trust_freeze',
    actorId: 'trust-operator',
    actorRole: 'trust_safety',
    reason: 'Regulator evidence mismatch',
    evidence: { regulatorTicket: 'NAFDAC-123' },
    idempotencyKey: 'pharmacy-freeze-once',
  });
  await governance.flushGovernancePersistence();

  assert.equal(suspension.status, 'active');
  assert.equal(suspension.discoveryState, 'emergency_hidden');
  assert.equal(governance.isDiscoveryVisible('pharmacy', 'pharmacy-legitimacy-risk'), false);
  assert.equal(
    governance.getDiscoverySafetyState('pharmacy', 'pharmacy-legitimacy-risk').visibilityState,
    'emergency_hidden',
  );

  const appeal = governance.reviewSuspensionAppeal(suspension.id, {
    actorId: 'trust-appeals-reviewer',
    actorRole: 'trust_safety',
    reason: 'Fresh regulator evidence is valid',
    accepted: true,
    evidence: { appealId: 'appeal-1' },
    idempotencyKey: 'pharmacy-appeal-once',
  });
  const reinstated = governance.reinstateSuspension(suspension.id, {
    actorId: 'trust-appeals-reviewer',
    actorRole: 'trust_safety',
    reason: 'Reinstatement approved after evidence review',
    idempotencyKey: 'pharmacy-reinstate-once',
  });

  assert.equal(appeal.appealState, 'accepted');
  assert.equal(reinstated.status, 'reinstated');
  assert.equal(governance.isDiscoveryVisible('pharmacy', 'pharmacy-legitimacy-risk'), true);
  assert.ok(((reinstated.lineage as any).events || []).length >= 3);
});

test('operational incidents retain linked moderation, consultation, payment, and postmortem lineage', async () => {
  const persistence = new MemoryGovernancePersistence();
  const governance = new HealthcareOperationalGovernanceService(persistence as any);
  const incident = governance.createIncident({
    incidentType: 'privacy_breach',
    severity: 'high',
    title: 'Clinical attachment exposed to unauthorized reviewer',
    description: 'Access lineage indicates denied reviewer attempted read.',
    actorId: 'incident-commander',
    actorRole: 'trust_safety',
    assignedTo: 'privacy-lead',
    linkedEntities: {
      attachmentId: 'clinical-attachment-incident',
    },
    moderationCaseId: 'moderation-privacy-1',
    consultationId: 'consultation-privacy-1',
    pharmacyId: 'pharmacy-privacy-1',
    providerId: 'provider-privacy-1',
    paymentReference: 'payment-privacy-1',
    escrowReference: 'escrow-privacy-1',
    idempotencyKey: 'privacy-incident-once',
  });
  const closed = governance.closeIncident(incident.id, {
    actorId: 'incident-commander',
    actorRole: 'trust_safety',
    reason: 'Containment complete and reviewer access policy updated',
    postmortem: {
      rootCause: 'reviewer access attempted without operational reason',
      followUp: 'require durable denied access lineage',
    },
    idempotencyKey: 'privacy-incident-close-once',
  });
  await governance.flushGovernancePersistence();

  assert.equal(incident.status, 'assigned');
  assert.equal(closed.status, 'closed');
  assert.equal(closed.moderationCaseId, 'moderation-privacy-1');
  assert.equal(closed.consultationId, 'consultation-privacy-1');
  assert.equal(closed.paymentReference, 'payment-privacy-1');
  assert.equal((closed.postmortem as any).rootCause, 'reviewer access attempted without operational reason');
  assert.ok(closed.closedAt);
  assert.equal((await persistence.listHealthcareOperationalIncidents()).length, 1);
});

test('controlled pilot configuration and freeze controls hydrate and fail closed', async () => {
  const persistence = new MemoryGovernancePersistence();
  const audit = new MemoryAudit();
  const pilot = new HealthcarePilotOperationsService(
    persistence as any,
    audit as any,
  );

  const config = pilot.configurePilot({
    pilotEnabled: true,
    allowedRegions: ['Lagos'],
    providerCap: 25,
    consultationCap: 100,
    escrowPaymentCapCents: 25000000,
    pharmacyRestrictions: { allowDispensing: false },
    allowedSpecialties: ['general_practice', 'pharmacy'],
    actorId: 'pilot-ops-lead',
    actorRole: 'operations',
    reason: 'controlled pilot launch boundary',
    idempotencyKey: 'pilot-config-once',
  });
  const freeze = pilot.activateFreeze({
    controlType: 'disable_consultations',
    actorId: 'pilot-ops-lead',
    actorRole: 'operations',
    reason: 'clinical supervisor unavailable',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    reviewDueAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    idempotencyKey: 'consultation-freeze-once',
  });
  const replay = pilot.activateFreeze({
    controlType: 'disable_discovery',
    actorId: 'pilot-ops-lead',
    reason: 'replay should not create new freeze',
    idempotencyKey: 'consultation-freeze-once',
  });
  await pilot.flushPilotPersistence();

  const restarted = new HealthcarePilotOperationsService(persistence as any);
  await restarted.hydrateDurableState();

  assert.equal(config.pilotEnabled, true);
  assert.equal(config.allowedRegions[0], 'Lagos');
  assert.equal(freeze.id, replay.id);
  assert.equal(restarted.isFrozen('disable_consultations'), true);
  assert.throws(
    () => restarted.assertNotFrozen('disable_consultations'),
    /Pilot freeze active/,
  );
  assert.equal(audit.events[0].action, 'healthcare_pilot.configured');
});

test('controlled pilot freeze guard blocks decorated operational endpoints', () => {
  const persistence = new MemoryGovernancePersistence();
  const pilot = new HealthcarePilotOperationsService(persistence as any);
  const reflector = {
    getAllAndOverride: () => ['disable_consultations'],
  };
  const guard = new HealthcarePilotFreezeGuard(reflector as any, pilot);
  const context = {
    getHandler: () => function bookConsultation() {},
    getClass: () => class ConsultationsController {},
  };

  assert.equal(guard.canActivate(context as any), true);

  pilot.activateFreeze({
    controlType: 'disable_consultations',
    actorId: 'pilot-ops-lead',
    reason: 'clinical supervisor unavailable',
  });

  assert.throws(
    () => guard.canActivate(context as any),
    /Pilot operational freeze is active for disable_consultations/,
  );
});

test('controlled pilot onboarding is invite-only, manually reviewed, and staged', async () => {
  const persistence = new MemoryGovernancePersistence();
  const pilot = new HealthcarePilotOperationsService(persistence as any);
  pilot.configurePilot({
    pilotEnabled: true,
    allowedRegions: ['Lagos'],
    providerCap: 2,
    actorId: 'pilot-ops',
    reason: 'pilot setup',
  });

  const invited = pilot.inviteProvider({
    providerId: 'provider-pilot-1',
    inviteCode: 'PILOT-001',
    invitedBy: 'pilot-ops',
    allowedRegions: ['Lagos'],
    allowedSpecialties: ['general_practice'],
    operationalNotes: { source: 'clinical director nomination' },
    idempotencyKey: 'provider-pilot-invite-once',
  });
  const reviewed = pilot.transitionProviderOnboarding(invited.id, {
    reviewerId: 'manual-reviewer',
    reviewerRole: 'clinical_ops',
    reason: 'Credentials manually verified for pilot',
    status: 'approved',
    activationStage: 'manual_approval_complete',
    probationVisibility: 'restricted_discovery',
    discoveryRollout: { region: 'Lagos', visibilityPercent: 10 },
    idempotencyKey: 'provider-pilot-review-once',
  });
  const active = pilot.transitionProviderOnboarding(invited.id, {
    reviewerId: 'manual-reviewer',
    reason: 'Move to supervised active stage',
    status: 'staged_activation',
    activationStage: 'probation',
    probationVisibility: 'probation_visible',
    idempotencyKey: 'provider-pilot-stage-once',
  });

  assert.equal(invited.status, 'invited');
  assert.equal(reviewed.status, 'approved');
  assert.equal(reviewed.probationVisibility, 'restricted_discovery');
  assert.equal(active.activationStage, 'probation');
  assert.equal((active.lineage as any).events.length, 3);
});

test('controlled pilot monitoring combines governance risks with infra counters', async () => {
  const persistence = new MemoryGovernancePersistence();
  const governance = new HealthcareOperationalGovernanceService(persistence as any);
  const pilot = new HealthcarePilotOperationsService(
    persistence as any,
    undefined,
    governance,
  );
  governance.createIncident({
    incidentType: 'payment_incident',
    severity: 'high',
    title: 'Settlement mismatch',
    actorId: 'ops-monitor',
    idempotencyKey: 'pilot-monitor-incident',
  });
  governance.createSuspension({
    subjectType: 'provider',
    subjectId: 'provider-monitor',
    actorId: 'ops-monitor',
    reason: 'trust escalation',
    idempotencyKey: 'pilot-monitor-suspension',
  });

  const snapshot = pilot.recordMonitoringSnapshot({
    staleReleasePendingEscrow: 1,
    webhookFailures: 2,
    dlqBacklog: 1,
    reconciliationMismatches: 1,
    metadata: { source: 'pilot_sweep' },
  });
  await pilot.flushPilotPersistence();

  assert.equal(snapshot.status, 'amber');
  assert.equal(snapshot.unresolvedIncidents, 1);
  assert.equal(snapshot.suspendedProviders, 1);
  assert.equal(snapshot.webhookFailures, 2);
  assert.equal((await persistence.listHealthcarePilotMonitoringSnapshots()).length, 1);
});

test('pilot operational review queues persist assignment and resolution lineage', async () => {
  const persistence = new MemoryGovernancePersistence();
  const pilot = new HealthcarePilotOperationsService(persistence as any);
  const item = pilot.enqueueReview({
    queueType: 'payout_review',
    subjectType: 'payout',
    subjectId: 'payout-pilot-1',
    priority: 'critical',
    reason: 'Payout held by pilot freeze',
    actorId: 'pilot-worker',
    actorRole: 'worker',
    assignedTo: 'finance-reviewer',
    evidence: { freeze: 'freeze_payouts' },
    dueAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    idempotencyKey: 'pilot-payout-review-once',
  });
  const inReview = pilot.transitionReviewQueueItem(item.id, {
    actorId: 'finance-reviewer',
    reason: 'Reviewer claimed payout review',
    status: 'in_review',
    idempotencyKey: 'pilot-payout-review-claim-once',
  });
  const resolved = pilot.transitionReviewQueueItem(item.id, {
    actorId: 'finance-reviewer',
    reason: 'Payout reviewed and remains frozen',
    status: 'resolved',
    idempotencyKey: 'pilot-payout-review-resolve-once',
  });

  assert.equal(item.status, 'assigned');
  assert.equal(inReview.status, 'in_review');
  assert.equal(resolved.status, 'resolved');
  assert.equal((resolved.lineage as any).events.length, 3);
  assert.equal(pilot.listReviewQueueItems().length, 1);
});
