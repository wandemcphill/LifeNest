import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestBadRequestException extends Error {}
class TestForbiddenException extends Error {}
class TestNotFoundException extends Error {}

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

  Global: () => () => undefined,
  Inject: () => () => undefined,
  Module: () => () => undefined,
  BadRequestException: TestBadRequestException,
  Body: decoratorFactory,
  Controller: decoratorFactory,
  ForbiddenException: TestForbiddenException,
  Get: decoratorFactory,
  Injectable: decoratorFactory,
  Logger: TestLogger,
  NotFoundException: TestNotFoundException,
  Optional: decoratorFactory,
  Param: decoratorFactory,
  Post: decoratorFactory,
  Query: decoratorFactory,
  SetMetadata: decoratorFactory,
  createParamDecorator: () => decoratorFactory,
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

  return originalLoad(request, parent, isMain);
};

const { ConsultationService } = require('../src/modules/consultations/consultation.service') as typeof import(
  '../src/modules/consultations/consultation.service'
);
const { ConsultationsController } = require('../src/modules/consultations/consultations.controller') as typeof import(
  '../src/modules/consultations/consultations.controller'
);
const { MedicalController } = require('../src/modules/medical/medical.controller') as typeof import(
  '../src/modules/medical/medical.controller'
);
const { MedicalSearchService } = require('../src/modules/medical/medical-search.service') as typeof import(
  '../src/modules/medical/medical-search.service'
);
const { ModerationService } = require('../src/modules/moderation/moderation.service') as typeof import(
  '../src/modules/moderation/moderation.service'
);
const { ModerationController } = require('../src/modules/moderation/moderation.controller') as typeof import(
  '../src/modules/moderation/moderation.controller'
);
const { ProfessionalService } = require('../src/modules/professionals/professional.service') as typeof import(
  '../src/modules/professionals/professional.service'
);
const { SearchService } = require('../src/modules/search/search.service') as typeof import(
  '../src/modules/search/search.service'
);
const { VerificationService } = require('../src/modules/verification/verification.service') as typeof import(
  '../src/modules/verification/verification.service'
);
const { VerificationController } = require('../src/modules/verification/verification.controller') as typeof import(
  '../src/modules/verification/verification.controller'
);
const { OrganizationService } = require('../src/modules/organizations/organization.service') as typeof import(
  '../src/modules/organizations/organization.service'
);

type TestUser = {
  id: string;
  email: string;
  role: 'user' | 'moderator' | 'admin' | 'doctor';
  verified: boolean;
};

function testUser(id: string, role: TestUser['role'] = 'user'): TestUser {
  return {
    id,
    email: `${id}@example.test`,
    role,
    verified: true,
  };
}

function createMedicalController(professionals = new ProfessionalService()) {
  const hospitals = {
    listHospitals: () => [],
  };
  const labs = {
    listLabs: () => [],
  };
  const pharmacies = {
    listPharmacyVerifications: () => [],
    listDiscoveryEligiblePharmacyVerifications: () => [],
  };
  const medicalSearch = new MedicalSearchService(
    hospitals as any,
    labs as any,
    pharmacies as any,
    professionals,
    new SearchService(),
  );

  return {
    controller: new MedicalController(
      hospitals as any,
      labs as any,
      pharmacies as any,
      professionals,
      medicalSearch,
    ),
    professionals,
  };
}

function tomorrowAt(hour: number, minute = 0) {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return new Date(
    Date.UTC(
      tomorrow.getUTCFullYear(),
      tomorrow.getUTCMonth(),
      tomorrow.getUTCDate(),
      hour,
      minute,
    ),
  ).toISOString();
}

test('medical provider taxonomy and profile endpoints expose marketplace shape with public redaction', async () => {
  const { controller, professionals } = createMedicalController();

  const taxonomy = controller.providerTaxonomy();
  assert.ok(taxonomy.providerCategories.includes('visiting_nurse'));
  assert.ok(taxonomy.providerCategories.includes('doctor_on_call'));
  assert.ok(taxonomy.providerCategories.includes('traditional_wellness_practitioner'));
  assert.ok(taxonomy.credentialTypes.includes('professional_license'));
  assert.ok(taxonomy.deliveryTypes.includes('home_visit'));
  assert.ok(taxonomy.urgencyTypes.includes('emergency'));

  const professional = await professionals.onboardProfessional('visiting_nurse', {
    userId: 'provider-profile-owner',
    displayName: 'Nurse Ada Profile',
    licenseNumber: 'NMCN-SECRET-123456',
    providerCategories: ['visiting_nurse', 'elderly_caregiver'],
    patientGroups: ['elderly_care'],
    credentials: [
      {
        credentialType: 'professional_license',
        title: 'NMCN license',
        licenseNumberLast4: '3456',
        verificationStatus: 'approved',
        documentIds: ['credential-document-private'],
      },
    ],
    certifications: [
      {
        credentialType: 'care_training_certificate',
        title: 'Home care training',
        verificationStatus: 'approved',
        documentIds: ['certification-document-private'],
      },
    ],
    qualifications: [
      {
        title: 'BSc Nursing',
        institution: 'University of Lagos',
        yearAwarded: 2020,
      },
    ],
    evidence: {
      privateCredentialUrl: 'credential-document-private',
    },
  });
  professionals.beginVerificationReview(professional.id);
  professionals.approveProfessional(professional.id);

  const publicProfile = controller.getProfessionalProfile(
    professional.id,
    testUser('patient-profile-viewer') as any,
  ) as any;

  assert.equal(publicProfile.id, professional.id);
  assert.equal(publicProfile.displayName, 'Nurse Ada Profile');
  assert.deepEqual(publicProfile.marketplaceProfile.providerCategories, [
    'visiting_nurse',
    'elderly_caregiver',
  ]);
  assert.equal(publicProfile.marketplaceProfile.credentials[0].licenseNumberLast4, '3456');
  assert.deepEqual(publicProfile.marketplaceProfile.credentials[0].documentIds, []);
  assert.deepEqual(publicProfile.marketplaceProfile.certifications[0].documentIds, []);
  assert.ok(publicProfile.marketplaceProfile.trustBadges.some(
    (badge: any) => badge.type === 'credential_verified',
  ));
  assert.deepEqual(publicProfile.marketplaceProfile.trustBadges[0].sourceCredentialIds, []);
  assert.equal('userId' in publicProfile, false);
  assert.equal('licenseNumber' in publicProfile, false);
  assert.equal('evidence' in publicProfile, false);
  assert.equal('reviewNotes' in publicProfile, false);

  assert.throws(
    () =>
      controller.updateProfessionalProfile(
        professional.id,
        { homeVisits: true },
        testUser('not-the-provider') as any,
      ),
    TestForbiddenException,
  );

  const updated = controller.updateProfessionalProfile(
    professional.id,
    { homeVisits: true, serviceRadiusKm: 12 },
    testUser('provider-profile-owner') as any,
  ) as any;
  assert.equal(updated.marketplaceProfile.homeVisits, true);
  assert.equal(updated.marketplaceProfile.serviceRadiusKm, 12);
});

test('verification credential upload intent binds to current user and subject trust follows approval', async () => {
  const controller = new VerificationController(new VerificationService());
  const provider = testUser('provider-verification-owner');
  const intent = controller.createCredentialUploadIntent(
    {
      ownerId: 'spoofed-owner',
      subjectId: 'professional-verification-subject',
      subjectType: 'professional',
      credentialType: 'professional_license',
      sha256: 'license-sha256',
      mimeType: 'application/pdf',
      filename: 'license.pdf',
    },
    provider as any,
  ) as any;

  assert.equal(intent.document.ownerId, provider.id);
  assert.equal(intent.document.private, true);
  assert.equal(intent.document.subjectId, 'professional-verification-subject');
  assert.equal(intent.upload.signedUrl.visibility, 'private');
  assert.equal(intent.upload.signedUrl.conditions.privateRequiresOwnerAuth, true);
  assert.equal(intent.upload.signedUrl.conditions.requireSha256Checksum, true);

  const submission = controller.submitRequest(
    {
      subjectType: 'professional',
      subjectId: 'professional-verification-subject',
      credentialType: 'professional_license',
      documentIds: [intent.document.id],
      evidence: { reviewerOnly: 'private-note' },
      // Relative future expiry so the subject-trust assertion does not rot once
      // this calendar date elapses.
      expiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString(),
    },
    provider as any,
  ) as any;

  assert.equal(submission.submittedBy, provider.id);
  assert.equal('evidence' in submission, false);
  assert.equal('notes' in submission, false);
  controller.updateCredentialDocumentStatus(intent.document.id, {
    scanStatus: 'passed',
    moderationStatus: 'approved',
  });

  const inReview = controller.beginReview(submission.id, 'credential review started');
  const approved = await controller.approve(inReview.id, 'credential approved');
  const trust = controller.subjectTrust(
    'professional',
    'professional-verification-subject',
  ) as any;

  assert.equal(approved.status, 'approved');
  assert.equal(trust.verificationState, 'approved');
  assert.equal(trust.directoryEligible, true);
  assert.equal(trust.consultationEligible, true);
  assert.equal(trust.trustBadges[0].type, 'professional_license_verified');
  assert.equal(trust.trustBadges[0].sourceVerificationId, approved.id);
});

test('moderation healthcare marketplace endpoint creates credential review cases for unsafe claims', () => {
  const controller = new ModerationController(new ModerationService());

  const result = controller.healthcareMarketplace(
    'This home care provider uses a borrowed license and asks patients to avoid hospital care.',
  ) as any;

  assert.equal(result.allowed, false);
  assert.equal(result.humanReviewRequired, true);
  assert.equal(result.caseCreated, true);
  assert.equal(result.case.type, 'credential_review');
  assert.equal(result.case.source, 'credential_upload');
  assert.ok(result.signals.some((signal: any) => signal.code === 'fake_credential'));
});

test('moderation case action endpoint attributes admin actor and audit history', async () => {
  const controller = new ModerationController(new ModerationService());
  const result = controller.healthcareMarketplace(
    'This provider uses a borrowed license and tells patients to avoid hospitals.',
  ) as any;
  const actor = testUser('admin-action-1', 'admin');

  const actioned = await controller.applyCaseAction(
    result.case.id,
    {
      action: 'escalate',
      escalationStatus: 'medical_safety_review',
      note: 'Escalating to medical safety reviewer.',
    },
    actor,
  ) as any;

  assert.equal(actioned.status, 'medical_escalated');
  assert.equal(actioned.lastAction.action, 'escalate');
  assert.equal(actioned.lastAction.actorId, 'admin-action-1');
  assert.equal(actioned.history.at(-1).actorRole, 'admin');
  assert.equal(actioned.history.at(-1).note, 'Escalating to medical safety reviewer.');
  assert.ok(Date.parse(actioned.history.at(-1).at));
});

test('consultation hold endpoint is idempotent, blocks conflicts, and releases slots', async () => {
  const controller = new ConsultationsController(new ConsultationService());
  const scheduledFor = tomorrowAt(9);
  const firstHold = controller.createSlotHold({
    patientId: 'patient-hold-1',
    professionalId: 'professional-hold-1',
    scheduledFor,
    durationMinutes: 30,
    mode: 'video',
    deliveryType: 'remote',
    urgency: 'same_day',
    idempotencyKey: 'hold-key-1',
  }) as any;
  const repeatedHold = controller.createSlotHold({
    patientId: 'patient-hold-1',
    professionalId: 'professional-hold-1',
    scheduledFor,
    durationMinutes: 30,
    mode: 'video',
    deliveryType: 'remote',
    urgency: 'same_day',
    idempotencyKey: 'hold-key-1',
  }) as any;

  assert.equal(firstHold.status, 'held');
  assert.equal(repeatedHold.id, firstHold.id);
  assert.equal(controller.listSlotHolds('patient-hold-1')[0].id, firstHold.id);
  assert.throws(
    () =>
      controller.createSlotHold({
        patientId: 'patient-hold-2',
        professionalId: 'professional-hold-1',
        scheduledFor,
        durationMinutes: 30,
      }),
    /consultation_slot_held/i,
  );

  const released = controller.releaseSlotHold(firstHold.id, 'patient released hold') as any;
  assert.equal(released.status, 'released');

  const secondHold = controller.createSlotHold({
    patientId: 'patient-hold-2',
    professionalId: 'professional-hold-1',
    scheduledFor,
    durationMinutes: 30,
  }) as any;
  const booking = await controller.book({
    holdId: secondHold.id,
    patientId: 'patient-hold-2',
  }) as any;

  assert.notEqual(secondHold.id, firstHold.id);
  assert.equal(booking.holdId, secondHold.id);
  assert.equal(controller.listSlotHolds('patient-hold-2')[0].status, 'booked');

  const ownerBoundHold = controller.createSlotHold(
    {
      patientId: 'spoofed-patient',
      professionalId: 'professional-owner-bound',
      startsAt: tomorrowAt(15),
      durationMinutes: 30,
    },
    testUser('patient-owner') as any,
  );
  assert.equal(ownerBoundHold.patientId, 'patient-owner');
  assert.equal(controller.listSlotHolds('spoofed-patient', testUser('patient-owner') as any).length, 1);
  assert.equal(controller.listSlotHolds('patient-owner', testUser('other-patient') as any).length, 0);
  assert.throws(
    () =>
      controller.releaseSlotHold(
        ownerBoundHold.id,
        'wrong patient release attempt',
        testUser('other-patient') as any,
      ),
    TestForbiddenException,
  );
  assert.equal(
    controller.releaseSlotHold(
      ownerBoundHold.id,
      'owner released hold',
      testUser('patient-owner') as any,
    ).status,
    'released',
  );
});

test('legacy consultation routes are scoped to participants, providers, and admins', async () => {
  const controller = new ConsultationsController(new ConsultationService());
  const booking = await controller.book({
    patientId: 'patient-legacy-access',
    professionalId: 'provider-legacy-access',
    scheduledFor: tomorrowAt(10),
    durationMinutes: 30,
  }) as any;
  const patient = testUser('patient-legacy-access') as any;
  const provider = testUser('provider-legacy-access', 'doctor') as any;
  const stranger = testUser('patient-legacy-stranger') as any;
  const admin = testUser('admin-legacy-access', 'admin') as any;

  assert.equal((await controller.get(booking.id, patient) as any).id, booking.id);
  assert.equal((await controller.get(booking.id, provider) as any).id, booking.id);
  assert.equal(
    (await controller.get(booking.id, admin, { accessReason: 'clinical audit' }) as any).id,
    booking.id,
  );
  assert.equal((controller.list(undefined, undefined, provider) as any[]).length, 1);
  assert.equal((controller.list('patient-legacy-access', undefined, provider) as any[]).length, 1);

  await assert.rejects(() => controller.get(booking.id, stranger));
  await assert.rejects(async () => controller.list(undefined, undefined, undefined as any));
  await assert.rejects(() => controller.confirm(booking.id, {}, patient));

  assert.equal((await controller.confirm(booking.id, {}, provider) as any).status, 'confirmed');
  assert.equal((await controller.markPaid(booking.id, {}, patient) as any).paymentStatus, 'paid');
  assert.equal((await controller.start(booking.id, {}, provider) as any).status, 'live');
  assert.equal((await controller.complete(booking.id, {}, provider) as any).status, 'completed');
});

test('clinical continuity endpoints require consultation participants or admins', async () => {
  const controller = new ConsultationsController(new ConsultationService());
  const booking = await controller.book({
    patientId: 'patient-clinical-access',
    professionalId: 'provider-clinical-access',
    scheduledFor: tomorrowAt(11),
    durationMinutes: 30,
  }) as any;
  const patient = testUser('patient-clinical-access') as any;
  const provider = testUser('provider-clinical-access', 'doctor') as any;
  const stranger = testUser('patient-stranger') as any;
  const admin = testUser('clinical-admin', 'admin') as any;

  await controller.recordClinicalIntake(
    booking.id,
    {
      symptomSummary: 'Follow-up pain review',
      idempotencyKey: 'clinical-access-intake',
    },
    patient,
  );
  await assert.rejects(
    () =>
      controller.issuePrescription(
        booking.id,
        {
          items: [{ medicineName: 'Patient replay should fail' }],
          idempotencyKey: 'patient-rx-denied',
        },
        patient,
      ),
    TestForbiddenException,
  );
  const prescription = await controller.issuePrescription(
    booking.id,
    {
      items: [{ medicineName: 'Amoxicillin', dosage: '500mg' }],
      idempotencyKey: 'provider-rx-once',
    },
    provider,
  ) as any;
  const note = await controller.recordClinicalNote(
    booking.id,
    {
      content: 'Provider continuity note',
      idempotencyKey: 'provider-note-once',
    },
    provider,
  ) as any;
  const attachment = await controller.attachClinicalAttachment(
    booking.id,
    {
      attachmentKind: 'document',
      objectKey: 'clinical/clinical-access/document.pdf',
      idempotencyKey: 'patient-attachment-once',
    },
    patient,
  ) as any;

  assert.equal(prescription.prescribingProviderId, 'provider-clinical-access');
  assert.equal(note.actorId, 'provider-clinical-access');
  assert.equal(attachment.uploadedById, 'patient-clinical-access');
  const continuity = await controller.patientContinuity(
    'patient-clinical-access',
    'provider-clinical-access',
    patient,
  ) as any;
  assert.equal(
    continuity.clinicalIntakes.length,
    1,
  );
  assert.equal((await controller.listClinicalNotes(booking.id, provider) as any).length, 1);
  assert.equal((await controller.listClinicalAttachments(booking.id, patient) as any).length, 1);
  await assert.rejects(
    () =>
      controller.recordClinicalNote(
        booking.id,
        {
          content: 'Patient note attempt should fail',
          idempotencyKey: 'patient-note-denied',
        },
        patient,
      ),
    TestForbiddenException,
  );
  await assert.rejects(
    () =>
      controller.listClinicalTimeline(
        booking.id,
        stranger,
      ),
    TestForbiddenException,
  );
  assert.equal(
    (await controller.listPrescriptions(booking.id, admin, {
      accessReason: 'clinical quality review',
    }) as any).length,
    1,
  );
  await controller.cancelPrescription(prescription.id, 'revision needed', provider);
});

test('clinical governance blocks cross-provider leakage and quarantined attachment access', async () => {
  const consultations = new ConsultationService();
  const controller = new ConsultationsController(consultations);
  const booking = await controller.book({
    patientId: 'patient-governed-access',
    professionalId: 'provider-governed-access',
    scheduledFor: tomorrowAt(12),
    durationMinutes: 30,
  }) as any;
  const patient = testUser('patient-governed-access') as any;
  const provider = testUser('provider-governed-access', 'doctor') as any;
  const otherProvider = testUser('provider-other-governed', 'doctor') as any;
  const admin = testUser('clinical-governance-admin', 'admin') as any;

  const attachment = await controller.attachClinicalAttachment(
    booking.id,
    {
      objectKey: 'clinical/governed-access/document.pdf',
      idempotencyKey: 'governed-attachment',
    },
    patient,
  ) as any;

  await assert.rejects(
    () => controller.listClinicalAttachments(booking.id, otherProvider),
    TestForbiddenException,
  );
  await assert.rejects(
    () => controller.listClinicalAttachments(booking.id, undefined as any),
    TestForbiddenException,
  );
  await assert.rejects(
    () => controller.listClinicalAttachments(booking.id, admin),
    TestForbiddenException,
  );
  assert.equal(
    (await controller.listClinicalAttachments(booking.id, admin, {
      accessReason: 'privacy incident review',
    }) as any).length,
    1,
  );

  await controller.updateClinicalAttachmentGovernance(
    attachment.id,
    {
      moderationStatus: 'quarantined',
      malwareReviewStatus: 'quarantined',
      quarantineReason: 'malware review',
      legalHold: true,
      accessReason: 'unsafe attachment review',
      idempotencyKey: 'controller-quarantine',
    },
    admin,
  );

  assert.equal(
    (await controller.listClinicalAttachments(booking.id, patient) as any).length,
    0,
  );
  await assert.rejects(
    () =>
      controller.issueClinicalAttachmentAccess(
        attachment.id,
        {
          accessReason: 'patient download',
          idempotencyKey: 'blocked-download',
        },
        patient,
    ),
    TestForbiddenException,
  );
  assert.equal(
    consultations
      .listClinicalAccessLineage('patient-governed-access')
      .filter((event) => event.outcome === 'denied').length,
    4,
  );

  const emergency = await controller.grantEmergencyClinicalAccess(
    {
      actorId: 'provider-other-governed',
      actorRole: 'doctor',
      consultationId: booking.id,
      patientId: 'patient-governed-access',
      reason: 'emergency continuity review',
      accessReason: 'emergency continuity review',
      idempotencyKey: 'other-provider-break-glass',
    },
    admin,
  ) as any;

  assert.equal(emergency.reviewRequired, true);
  assert.equal(
    (await controller.listClinicalTimeline(
      booking.id,
      otherProvider,
      {
        emergencyOverride: true,
        accessReason: 'emergency continuity review',
      },
    ) as any).length > 0,
    true,
  );

  const deletion = await controller.requestPatientContinuityDeletion(
    'patient-governed-access',
    {
      reason: 'patient requested retention review',
      legalRetentionOverride: true,
      softDeleteEligible: false,
      idempotencyKey: 'delete-review',
    },
    patient,
  ) as any;

  assert.equal(deletion.status, 'pending_review');
  assert.equal(deletion.legalRetentionOverride, true);
});

test('a patient can file and list their own data-governance requests; strangers cannot', async () => {
  const consultations = new ConsultationService();
  const controller = new ConsultationsController(consultations);
  const patient = testUser('patient-governance-list') as any;
  const stranger = testUser('stranger-governance-list') as any;

  // Nothing filed yet.
  assert.deepEqual(
    await controller.listPatientContinuityGovernanceRequests(
      'patient-governance-list',
      patient,
    ),
    [],
  );

  const exportRequest = await controller.requestPatientContinuityExport(
    'patient-governance-list',
    { reason: 'personal records request', idempotencyKey: 'export-list-1' },
    patient,
  ) as any;
  assert.equal(exportRequest.requestType, 'export');

  const deletionRequest = await controller.requestPatientContinuityDeletion(
    'patient-governance-list',
    { reason: 'account closure', idempotencyKey: 'delete-list-1' },
    patient,
  ) as any;
  assert.equal(deletionRequest.requestType, 'delete');

  const listed = await controller.listPatientContinuityGovernanceRequests(
    'patient-governance-list',
    patient,
  ) as any;
  assert.equal(listed.length, 2);
  assert.deepEqual(
    listed.map((r: any) => r.requestType).sort(),
    ['delete', 'export'],
  );

  // A stranger with no relationship to this patient cannot see the requests.
  await assert.rejects(
    () =>
      controller.listPatientContinuityGovernanceRequests(
        'patient-governance-list',
        stranger,
      ),
    TestForbiddenException,
  );
  await assert.rejects(
    () =>
      controller.listPatientContinuityGovernanceRequests(
        'patient-governance-list',
        undefined as any,
      ),
    TestForbiddenException,
  );
});

test('medical search endpoint keeps provider facets filterable without leaking private credential data', async () => {
  const { controller, professionals } = createMedicalController();
  const professional = await professionals.onboardProfessional('visiting_nurse', {
    userId: 'provider-search-owner',
    displayName: 'Facet Safe Visiting Nurse',
    licenseNumber: 'NMCN-SECRET-SEARCH',
    providerCategories: ['visiting_nurse'],
    patientGroups: ['elderly_care'],
    equipment: [{ tool: 'wheelchairs', familiarity: 'certified' }],
    pricing: [{ unit: 'hourly', amount: 12000, currency: 'NGN' }],
    serviceOfferings: [
      {
        name: 'Home nursing visit',
        modes: ['video'],
        deliveryTypes: ['home_visit', 'remote'],
        urgencyTypes: ['same_day', 'emergency'],
      },
    ],
    homeVisits: true,
    remoteConsultations: true,
    emergencyAvailability: true,
    escrowPreference: 'preferred',
    languages: ['en'],
    credentials: [
      {
        credentialType: 'professional_license',
        title: 'NMCN license',
        verificationStatus: 'approved',
        documentIds: ['credential-document-search-private'],
      },
    ],
    evidence: {
      privateCredentialUrl: 'credential-document-search-private',
      reviewerOnlyNote: 'review-only-private',
    },
  });
  professionals.beginVerificationReview(professional.id, {
    note: 'review-only-private',
    evidence: { credentialDocumentId: 'credential-document-search-private' },
  });
  professionals.approveProfessional(professional.id);

  const response = controller.searchApprovedMedicalDocuments(
    '',
    undefined,
    undefined,
    undefined,
    'professional',
    'en',
    'visiting_nurse',
    'elderly_care',
    'video',
    'home_visit',
    'true',
    'true',
    'true',
    'true',
    '1000',
    '20000',
    'preferred',
    'credential_verified',
    'wheelchairs',
  ) as any;
  const [result] = response.search.results;

  assert.equal(response.search.filters.homeVisit, true);
  assert.equal(response.search.filters.remote, true);
  assert.equal(response.search.filters.priceMax, 20000);
  assert.equal(result.id, `medical:professional:${professional.id}`);
  assert.deepEqual(result.facets.providerCategories, ['visiting_nurse']);
  assert.deepEqual(result.facets.tools, ['wheelchairs']);
  assert.ok(result.facets.trustBadges.includes('credential_verified'));
  assert.equal(result.facets.priceRange.min, 12000);

  const serialized = JSON.stringify(result);
  assert.doesNotMatch(serialized, /NMCN-SECRET-SEARCH/);
  assert.doesNotMatch(serialized, /credential-document-search-private/);
  assert.doesNotMatch(serialized, /review-only-private/);
  assert.doesNotMatch(serialized, /\blicenseNumber\b|\bevidence\b|\breviewNotes\b/);
});

test('pharmacy organization members can view and dispense prescriptions sent to their pharmacy; outsiders cannot', async () => {
  const orgs = new OrganizationService();
  const consultations = new ConsultationService();
  const controller = new ConsultationsController(consultations, orgs);

  const owner = testUser('pharmacy-owner-1') as any;
  const staff = testUser('pharmacy-staff-1') as any;
  const stranger = testUser('unrelated-user-1') as any;
  const provider = testUser('provider-dispense-1', 'doctor') as any;
  const patient = testUser('patient-dispense-1') as any;

  const pharmacy = await orgs.createOrganization({
    name: 'Corner Pharmacy',
    kind: 'pharmacy',
    ownerUserId: owner.id,
  });
  // 'prescriptions' requires the professional plan tier + document_verified.
  await orgs.setPlanTier(pharmacy.id, 'professional');
  const submission = await orgs.requestVerification(pharmacy.id, {
    requestedTier: 'document_verified',
  });
  await orgs.reviewVerification(submission.id, { approve: true, reviewerId: 'platform-admin' });
  const invite = await orgs.inviteMember(pharmacy.id, { email: 'staff@corner-pharmacy.test', role: 'ops' });
  await orgs.acceptInvite(invite.id, staff.id);

  const booking = await controller.book({
    patientId: patient.id,
    professionalId: provider.id,
    scheduledFor: tomorrowAt(9),
    durationMinutes: 20,
  }) as any;
  const prescription = await controller.issuePrescription(
    booking.id,
    { items: [{ medicineName: 'Amoxicillin', dosage: '500mg' }], idempotencyKey: 'pharmacy-dispense-rx' },
    provider,
  ) as any;

  // A stranger cannot see the pharmacy's queue before anything is sent to it.
  assert.throws(
    () => controller.listPrescriptionsForPharmacy(pharmacy.id, stranger),
    TestForbiddenException,
  );

  await controller.sendPrescriptionToPharmacy(
    prescription.id,
    { pharmacyId: pharmacy.id, reason: 'nearest verified pharmacy', reviewerId: provider.id, reviewerRole: 'doctor' },
    provider,
  );

  // Owner sees it queued.
  const queue = await controller.listPrescriptionsForPharmacy(pharmacy.id, owner) as any;
  assert.equal(queue.length, 1);
  assert.equal(queue[0].id, prescription.id);
  assert.equal(queue[0].status, 'sent_to_pharmacy');

  // An unrelated user still cannot view or dispense it.
  assert.throws(
    () => controller.listPrescriptionsForPharmacy(pharmacy.id, stranger),
    TestForbiddenException,
  );
  await assert.rejects(
    () => controller.markPrescriptionDispensed(prescription.id, {}, stranger),
    TestForbiddenException,
  );

  // A pharmacy STAFF member (not the owner, not the prescriber) can dispense it.
  const dispensed = await controller.markPrescriptionDispensed(prescription.id, {}, staff) as any;
  assert.equal(dispensed.status, 'dispensed');
});

test('clinic organization members can route their clinicians prescriptions to a pharmacy from the Console; outsiders cannot', async () => {
  const orgs = new OrganizationService();
  const consultations = new ConsultationService();
  const controller = new ConsultationsController(consultations, orgs);

  const clinicOwner = testUser('clinic-owner-1') as any;
  const clinician = testUser('clinic-doctor-1', 'doctor') as any; // member + prescriber
  const coordinator = testUser('clinic-coordinator-1') as any; // member, not the prescriber
  const stranger = testUser('clinic-stranger-1') as any;
  const patient = testUser('clinic-patient-1') as any;

  // A verified clinic that runs consultations (telemedicine capability).
  const clinic = await orgs.createOrganization({
    name: 'Riverside Clinic',
    kind: 'clinic',
    ownerUserId: clinicOwner.id,
  });
  await orgs.setPlanTier(clinic.id, 'professional');
  const clinicVer = await orgs.requestVerification(clinic.id, { requestedTier: 'document_verified' });
  await orgs.reviewVerification(clinicVer.id, { approve: true, reviewerId: 'platform-admin' });
  const clinicianInvite = await orgs.inviteMember(clinic.id, { email: 'doctor@riverside.test', role: 'ops' });
  await orgs.acceptInvite(clinicianInvite.id, clinician.id);
  const coordinatorInvite = await orgs.inviteMember(clinic.id, { email: 'coord@riverside.test', role: 'ops' });
  await orgs.acceptInvite(coordinatorInvite.id, coordinator.id);

  // A verified pharmacy to receive the routed prescription.
  const pharmacy = await orgs.createOrganization({
    name: 'Riverside Pharmacy',
    kind: 'pharmacy',
    ownerUserId: testUser('rx-owner-1').id,
  });
  await orgs.setPlanTier(pharmacy.id, 'professional');
  const rxVer = await orgs.requestVerification(pharmacy.id, { requestedTier: 'document_verified' });
  await orgs.reviewVerification(rxVer.id, { approve: true, reviewerId: 'platform-admin' });

  const booking = await controller.book({
    patientId: patient.id,
    professionalId: clinician.id,
    scheduledFor: tomorrowAt(10),
    durationMinutes: 20,
  }) as any;
  const prescription = await controller.issuePrescription(
    booking.id,
    { items: [{ medicineName: 'Lisinopril', dosage: '10mg' }], idempotencyKey: 'clinic-route-rx' },
    clinician,
  ) as any;

  // The clinic's routing queue surfaces the prescription its clinician wrote.
  const clinicQueue = controller.listPrescriptionsForClinic(clinic.id, coordinator) as any;
  assert.equal(clinicQueue.length, 1);
  assert.equal(clinicQueue[0].id, prescription.id);

  // A stranger cannot view the clinic's routing queue.
  assert.throws(
    () => controller.listPrescriptionsForClinic(clinic.id, stranger),
    TestForbiddenException,
  );

  // A clinic COORDINATOR (member, not the prescriber) can route on the
  // clinic's behalf by naming the acting clinic org.
  const routed = await controller.sendPrescriptionToPharmacy(
    prescription.id,
    { pharmacyId: pharmacy.id, providerOrganizationId: clinic.id, reason: 'patient preferred pharmacy' },
    coordinator,
  ) as any;
  assert.equal(routed.status, 'sent_to_pharmacy');
  assert.equal(routed.pharmacyId, pharmacy.id);

  // It now appears in the pharmacy's dispensing queue — the loop is closed.
  const pharmacyQueue = controller.listPrescriptionsForPharmacy(pharmacy.id, testUser('rx-owner-1')) as any;
  assert.equal(pharmacyQueue.length, 1);
  assert.equal(pharmacyQueue[0].id, prescription.id);

  // A stranger with no clinic membership cannot route, even naming the clinic.
  const other = await controller.issuePrescription(
    booking.id,
    { items: [{ medicineName: 'Metformin', dosage: '500mg' }], idempotencyKey: 'clinic-route-rx-2' },
    clinician,
  ) as any;
  await assert.rejects(
    () => controller.sendPrescriptionToPharmacy(
      other.id,
      { pharmacyId: pharmacy.id, providerOrganizationId: clinic.id },
      stranger,
    ),
    TestForbiddenException,
  );
});

test('an operator can list emergency clinical access grants they issued; a non-operator cannot', async () => {
  const consultations = new ConsultationService();
  const controller = new ConsultationsController(consultations);
  const admin = testUser('emergency-grants-admin', 'admin') as any;
  const provider = testUser('emergency-grants-provider', 'doctor') as any;

  assert.deepEqual(
    await controller.listEmergencyClinicalAccess(admin, { accessReason: 'audit review' }),
    [],
  );

  await controller.grantEmergencyClinicalAccess(
    {
      actorId: provider.id,
      actorRole: 'doctor',
      patientId: 'patient-emergency-grants-list',
      reason: 'break-glass continuity review',
      accessReason: 'break-glass continuity review',
      idempotencyKey: 'emergency-grants-list-1',
    },
    admin,
  );

  const grants = await controller.listEmergencyClinicalAccess(
    admin,
    { accessReason: 'audit review', patientId: 'patient-emergency-grants-list' },
  ) as any;
  assert.equal(grants.length, 1);
  assert.equal(grants[0].patientId, 'patient-emergency-grants-list');

  await assert.rejects(
    () => controller.listEmergencyClinicalAccess(provider, { accessReason: 'not an operator' }),
    TestForbiddenException,
  );
});
