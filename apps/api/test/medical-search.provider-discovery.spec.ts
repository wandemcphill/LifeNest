import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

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
  Body: decoratorFactory,
  Controller: decoratorFactory,
  ForbiddenException: class ForbiddenException extends Error {},
  Get: decoratorFactory,
  Injectable: decoratorFactory,
  Logger: TestLogger,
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

const { HospitalDirectoryService } = require('../src/modules/hospital-directory/hospital-directory.service') as typeof import(
  '../src/modules/hospital-directory/hospital-directory.service'
);
const { LabDirectoryService } = require('../src/modules/lab-directory/lab-directory.service') as typeof import(
  '../src/modules/lab-directory/lab-directory.service'
);
const { MedicalSearchService } = require('../src/modules/medical/medical-search.service') as typeof import(
  '../src/modules/medical/medical-search.service'
);
const { MedicalController } = require('../src/modules/medical/medical.controller') as typeof import(
  '../src/modules/medical/medical.controller'
);
const { PharmacyVerificationService } = require('../src/modules/pharmacy-verification/pharmacy-verification.service') as typeof import(
  '../src/modules/pharmacy-verification/pharmacy-verification.service'
);
const { ProfessionalService } = require('../src/modules/professionals/professional.service') as typeof import(
  '../src/modules/professionals/professional.service'
);
const { SearchService } = require('../src/modules/search/search.service') as typeof import(
  '../src/modules/search/search.service'
);

type ProviderDiscoverySearchResponse = ReturnType<
  InstanceType<typeof MedicalSearchService>['searchApprovedProviderDocuments']
>;

class InMemoryTrustPersistence {
  readonly pharmacyRecords = new Map<string, any>();
  readonly lineageEvents: any[] = [];

  async persistPharmacyLegitimacy(record: any) {
    this.pharmacyRecords.set(record.id, record);
    return { persisted: true };
  }

  async listPharmacyLegitimacyRecords() {
    return Array.from(this.pharmacyRecords.values());
  }

  async persistHealthcareTrustLineageEvent(event: any) {
    this.lineageEvents.push(event);
    return { persisted: true };
  }

  async persistProfessionalProfile() {
    return { persisted: true };
  }
}

function createMedicalSearch() {
  const hospitals = new HospitalDirectoryService();
  const labs = new LabDirectoryService();
  const pharmacies = new PharmacyVerificationService();
  const professionals = new ProfessionalService();
  const search = new SearchService();

  return {
    hospitals,
    labs,
    medicalSearch: new MedicalSearchService(
      hospitals,
      labs,
      pharmacies,
      professionals,
      search,
    ),
    pharmacies,
    professionals,
    search,
  };
}

function createMedicalController() {
  const services = createMedicalSearch();

  return {
    ...services,
    controller: new MedicalController(
      services.hospitals,
      services.labs,
      services.pharmacies,
      services.professionals,
      services.medicalSearch,
    ),
  };
}

async function approveProfessional(
  professionals: InstanceType<typeof ProfessionalService>,
  input: Parameters<InstanceType<typeof ProfessionalService>['onboardProfessional']>[1],
  role = 'doctor',
) {
  const professional = await professionals.onboardProfessional(role, input);
  professionals.beginVerificationReview(professional.id, 'License review started');
  return professionals.approveProfessional(professional.id, 'License approved');
}

test('medical provider discovery indexes only approved, verified, moderation-safe records', async () => {
  const { hospitals, labs, medicalSearch, pharmacies, professionals, search } =
    createMedicalSearch();

  const approvedProfessional = await approveProfessional(professionals, {
    displayName: 'Aster Verified Midwife',
    specialty: 'maternal health',
    languages: ['en', 'pcm'],
    tags: ['antenatal'],
    district: 'lagos-mainland',
    rating: 4.8,
  });
  await professionals.onboardProfessional('doctor', {
    displayName: 'Pending Provider',
    specialty: 'triage',
  });
  const rejectedProfessional = await professionals.onboardProfessional('doctor', {
    displayName: 'Rejected Provider',
    specialty: 'unsafe claims',
  });
  professionals.beginVerificationReview(rejectedProfessional.id);
  professionals.rejectProfessional(rejectedProfessional.id, 'Insufficient license evidence');
  const suspendedProfessional = await approveProfessional(professionals, {
    displayName: 'Suspended Provider',
    specialty: 'surgery',
  });
  professionals.suspendProfessional(suspendedProfessional.id, 'Suspended during audit');
  const unsafeApprovedProfessional = await approveProfessional(professionals, {
    displayName: 'Unsafe Approved Traditional Provider',
    providerCategories: ['traditional_wellness_practitioner'],
    carePhilosophy: 'Secret herb guaranteed cure for every disease.',
  }, 'traditional_wellness_practitioner');

  const approvedHospital = hospitals.registerHospital({
    name: 'Aster Approved Hospital',
    services: ['Ultrasound', 'Antenatal Care'],
  });
  hospitals.beginHospitalReview(approvedHospital.id);
  hospitals.approveHospital(approvedHospital.id);
  hospitals.registerHospital({ name: 'Pending Hospital' });
  const rejectedHospital = hospitals.registerHospital({ name: 'Rejected Hospital' });
  hospitals.beginHospitalReview(rejectedHospital.id);
  hospitals.rejectHospital(rejectedHospital.id);
  const suspendedHospital = hospitals.registerHospital({ name: 'Suspended Hospital' });
  hospitals.beginHospitalReview(suspendedHospital.id);
  hospitals.approveHospital(suspendedHospital.id);
  hospitals.suspendHospital(suspendedHospital.id);

  const approvedLab = labs.registerLab({
    name: 'Aster Approved Lab',
    tests: ['Blood Test', 'Pregnancy Scan'],
  });
  labs.beginLabReview(approvedLab.id);
  labs.approveLab(approvedLab.id);
  labs.registerLab({ name: 'Pending Lab' });
  const rejectedLab = labs.registerLab({ name: 'Rejected Lab' });
  labs.beginLabReview(rejectedLab.id);
  labs.rejectLab(rejectedLab.id);
  const suspendedLab = labs.registerLab({ name: 'Suspended Lab' });
  labs.beginLabReview(suspendedLab.id);
  labs.approveLab(suspendedLab.id);
  labs.suspendLab(suspendedLab.id);

  const approvedPharmacy = pharmacies.submitPharmacy({
    pharmacyId: 'pharmacy:approved',
    premisesLicense: 'premises-approved',
    superintendentPharmacistLicense: 'superintendent-approved',
    nafdacRegistrationNumbers: ['NAFDAC-APPROVED'],
  });
  pharmacies.beginReview(approvedPharmacy.id);
  pharmacies.approve(approvedPharmacy.id);
  pharmacies.submitPharmacy({ pharmacyId: 'pharmacy:pending' });
  const rejectedPharmacy = pharmacies.submitPharmacy({ pharmacyId: 'pharmacy:rejected' });
  pharmacies.beginReview(rejectedPharmacy.id);
  pharmacies.reject(rejectedPharmacy.id);
  const suspendedPharmacy = pharmacies.submitPharmacy({ pharmacyId: 'pharmacy:suspended' });
  pharmacies.beginReview(suspendedPharmacy.id);
  pharmacies.approve(suspendedPharmacy.id);
  pharmacies.suspend(suspendedPharmacy.id);

  const expectedIds = [
    `medical:professional:${approvedProfessional.id}`,
    `medical:hospital:${approvedHospital.id}`,
    `medical:laboratory:${approvedLab.id}`,
    `medical:pharmacy:${approvedPharmacy.pharmacyId}:${approvedPharmacy.id}`,
  ].sort();
  const blockedIds = [
    `medical:professional:${rejectedProfessional.id}`,
    `medical:professional:${suspendedProfessional.id}`,
    `medical:professional:${unsafeApprovedProfessional.id}`,
    `medical:hospital:${rejectedHospital.id}`,
    `medical:hospital:${suspendedHospital.id}`,
    `medical:laboratory:${rejectedLab.id}`,
    `medical:laboratory:${suspendedLab.id}`,
    `medical:pharmacy:${rejectedPharmacy.pharmacyId}:${rejectedPharmacy.id}`,
    `medical:pharmacy:${suspendedPharmacy.pharmacyId}:${suspendedPharmacy.id}`,
  ];

  const documents = medicalSearch.listApprovedSearchDocuments();
  assert.deepEqual(documents.map((document) => document.id).sort(), expectedIds);
  assert.ok(
    documents.every(
      (document) =>
        document.approved === true &&
        document.approvalStatus === 'approved' &&
        document.verified === true &&
        document.moderationSafe === true,
    ),
  );

  const index = medicalSearch.indexApprovedSearchDocuments();
  assert.equal(index.scope, 'medical-approved');
  assert.equal(index.attempted, expectedIds.length);
  assert.equal(index.indexed, expectedIds.length);
  assert.equal(index.rejected, 0);
  assert.ok(index.results.every((result) => result.indexed));
  assert.deepEqual(index.documents.map((document) => document.id).sort(), expectedIds);

  for (const id of expectedIds) {
    assert.equal(search.getDocument(id)?.approvalStatus, 'approved');
  }
  for (const id of blockedIds) {
    assert.equal(search.getDocument(id), undefined);
  }
});

test('searchApprovedDocuments returns approved professional and hospital discovery results with filters', async () => {
  const { hospitals, labs, medicalSearch, pharmacies, professionals } = createMedicalSearch();

  const professional = await approveProfessional(professionals, {
    displayName: 'Lagoon Verified Midwife',
    specialty: 'antenatal',
    languages: ['en', 'yoruba'],
    tags: ['postnatal'],
    district: 'lagos-mainland',
    rating: 4.9,
  });
  const hospital = hospitals.registerHospital({
    name: 'Lagoon Ultrasound Hospital',
    services: ['Ultrasound', 'Emergency Care'],
  });
  hospitals.beginHospitalReview(hospital.id);
  hospitals.approveHospital(hospital.id);
  const rejectedHospital = hospitals.registerHospital({
    name: 'Rejected Ultrasound Hospital',
    services: ['Ultrasound'],
  });
  hospitals.beginHospitalReview(rejectedHospital.id);
  hospitals.rejectHospital(rejectedHospital.id);
  const lab = labs.registerLab({
    name: 'Lagoon Pregnancy Lab',
    tests: ['Pregnancy Scan'],
  });
  labs.beginLabReview(lab.id);
  labs.approveLab(lab.id);
  const pharmacy = pharmacies.submitPharmacy({
    pharmacyId: 'pharmacy:lagoon',
    premisesLicense: 'lagoon-premises',
    superintendentPharmacistLicense: 'lagoon-superintendent',
    nafdacRegistrationNumbers: ['NAFDAC-LAGOON'],
  });
  pharmacies.beginReview(pharmacy.id);
  pharmacies.approve(pharmacy.id);

  const nearbyProfessionals = medicalSearch.searchApprovedDocuments(
    'midwife',
    {
      district: 'lagos-mainland',
      type: 'professional',
      limit: 5,
    },
    {
      geo: {
        origin: { latitude: 6.5244, longitude: 3.3792 },
        radiusKm: 15,
      },
    },
  );

  assert.deepEqual(nearbyProfessionals.search.filters, {
    district: 'lagos-mainland',
    type: 'professional',
    limit: 5,
    approvalStatus: 'approved',
  });
  assert.deepEqual(nearbyProfessionals.search.ranking.geo, {
    origin: { latitude: 6.5244, longitude: 3.3792 },
    radiusKm: 15,
  });
  assert.deepEqual(
    nearbyProfessionals.search.results.map((result) => result.id),
    [`medical:professional:${professional.id}`],
  );
  assert.ok(
    nearbyProfessionals.search.results.every(
      (result) =>
        result.type === 'professional' &&
        result.approvalStatus === 'approved' &&
        result.approved === true &&
        result.verified === true &&
        result.moderationSafe === true,
    ),
  );

  const hospitalsOnly = medicalSearch.searchApprovedDocuments('ultrasound', {
    type: 'hospital',
    limit: 10,
  });

  assert.deepEqual(hospitalsOnly.search.filters, {
    type: 'hospital',
    limit: 10,
    approvalStatus: 'approved',
  });
  assert.deepEqual(
    hospitalsOnly.search.results.map((result) => result.id),
    [`medical:hospital:${hospital.id}`],
  );
  assert.ok(
    hospitalsOnly.search.results.every(
      (result) =>
        result.type === 'hospital' &&
        result.approvalStatus === 'approved' &&
        result.approved === true &&
        result.verified === true &&
        result.moderationSafe === true,
    ),
  );
});

test('provider discovery bridges existing service-area facet coordinates into geo ranking', async () => {
  const { medicalSearch, professionals } = createMedicalSearch();
  const originalFacets = professionals.professionalSearchFacets.bind(professionals);
  const serviceAreaCoordinatesByName = new Map<string, unknown>();

  professionals.professionalSearchFacets = ((professional) => {
    const facets = originalFacets(professional);
    const coordinates = serviceAreaCoordinatesByName.get(professional.displayName ?? '');

    return coordinates
      ? {
          ...facets,
          serviceAreaCoordinates: coordinates,
        }
      : facets;
  }) as typeof professionals.professionalSearchFacets;

  const nearby = await approveProfessional(professionals, {
    displayName: 'Coordinate Bridge Nearby Doctor',
    specialty: 'coordinate-bridge',
    tags: ['coordinate-bridge'],
    district: 'lagos-mainland',
    rating: 4.4,
  });
  const unknownDistance = await approveProfessional(professionals, {
    displayName: 'Coordinate Bridge Unknown Doctor',
    specialty: 'coordinate-bridge',
    tags: ['coordinate-bridge'],
    district: 'lagos-mainland',
    rating: 4.6,
  });
  const farAway = await approveProfessional(professionals, {
    displayName: 'Coordinate Bridge Far Doctor',
    specialty: 'coordinate-bridge',
    tags: ['coordinate-bridge'],
    district: 'abuja-central',
    rating: 4.8,
  });
  serviceAreaCoordinatesByName.set('Coordinate Bridge Nearby Doctor', {
    latitude: 6.5244,
    longitude: 3.3792,
  });
  serviceAreaCoordinatesByName.set('Coordinate Bridge Unknown Doctor', {
    latitude: null,
    longitude: '',
  });
  serviceAreaCoordinatesByName.set('Coordinate Bridge Far Doctor', {
    latitude: 9.0765,
    longitude: 7.3986,
  });

  const response = medicalSearch.searchApprovedProviderDocuments(
    'coordinate-bridge',
    { limit: 10 },
    {
      geo: {
        origin: { latitude: 6.5244, longitude: 3.3792 },
        radiusKm: 5,
      },
    },
  );
  const resultIds = response.search.results.map((result) => result.id);
  const nearbyResult = response.search.results.find(
    (result) => result.id === `medical:professional:${nearby.id}`,
  );
  const unknownDistanceResult = response.search.results.find(
    (result) => result.id === `medical:professional:${unknownDistance.id}`,
  );

  assert.ok(resultIds.includes(`medical:professional:${nearby.id}`));
  assert.ok(resultIds.includes(`medical:professional:${unknownDistance.id}`));
  assert.ok(!resultIds.includes(`medical:professional:${farAway.id}`));
  assert.deepEqual(nearbyResult?.coordinates, { latitude: 6.5244, longitude: 3.3792 });
  assert.equal(nearbyResult?.distanceKm, 0);
  assert.ok(nearbyResult?.rankReasons.some((reason) => /km away/i.test(reason)));
  assert.equal(unknownDistanceResult?.coordinates, undefined);
  assert.equal(unknownDistanceResult?.distanceKm, undefined);
  assert.ok(
    unknownDistanceResult?.rankReasons.every((reason) => !/km away/i.test(reason)),
  );
});

test('provider discovery keeps unknown distances honest when records have no durable coordinates', async () => {
  const { hospitals, medicalSearch, professionals } = createMedicalSearch();

  const professional = await approveProfessional(professionals, {
    displayName: 'Soft Nearby Unknown Doctor',
    specialty: 'soft-nearby',
    tags: ['soft-nearby'],
    district: 'lagos-mainland',
    rating: 4.7,
  });
  const hospital = hospitals.registerHospital({
    name: 'Soft Nearby Hospital',
    services: ['soft-nearby', 'Emergency Care'],
  });
  hospitals.beginHospitalReview(hospital.id);
  hospitals.approveHospital(hospital.id);

  const response = medicalSearch.searchApprovedProviderDocuments(
    'soft-nearby',
    { limit: 10 },
    {
      geo: {
        origin: { latitude: 6.5244, longitude: 3.3792 },
        radiusKm: 1,
      },
    },
  );
  const resultIds = response.search.results.map((result) => result.id).sort();

  assert.deepEqual(resultIds, [
    `medical:hospital:${hospital.id}`,
    `medical:professional:${professional.id}`,
  ].sort());
  assert.deepEqual(response.search.ranking.geo, {
    origin: { latitude: 6.5244, longitude: 3.3792 },
    radiusKm: 1,
  });
  assert.ok(
    response.search.results.every(
      (result) =>
        result.coordinates === undefined &&
        result.distanceKm === undefined &&
        result.rankReasons.every((reason) => !/km away/i.test(reason)),
    ),
  );
});

test('searchApprovedDocuments removes suspended approved records from medical search results', () => {
  const { hospitals, medicalSearch, search } = createMedicalSearch();
  const hospital = hospitals.registerHospital({
    name: 'Suspendable Ultrasound Hospital',
    services: ['Ultrasound'],
  });
  hospitals.beginHospitalReview(hospital.id);
  hospitals.approveHospital(hospital.id);

  const approvedSearch = medicalSearch.searchApprovedDocuments('suspendable', {
    type: 'hospital',
  });
  const hospitalDocumentId = `medical:hospital:${hospital.id}`;

  assert.deepEqual(
    approvedSearch.search.results.map((result) => result.id),
    [hospitalDocumentId],
  );
  assert.equal(search.getDocument(hospitalDocumentId)?.approvalStatus, 'approved');

  hospitals.suspendHospital(hospital.id);

  const suspendedSearch = medicalSearch.searchApprovedDocuments('suspendable', {
    type: 'hospital',
  });

  assert.equal(search.getDocument(hospitalDocumentId), undefined);
  assert.deepEqual(suspendedSearch.search.results, []);
  assert.ok(
    suspendedSearch.index.removed.some(
      (removed) => removed.id === hospitalDocumentId && removed.removed,
    ),
  );
});

test('durable trust gates remove expired, suspended, and revoked pharmacy legitimacy from discovery', () => {
  const { medicalSearch, pharmacies, search } = createMedicalSearch();
  const stable = pharmacies.submitPharmacy({
    pharmacyId: 'pharmacy:stable',
    premisesLicense: 'stable-premises',
    superintendentPharmacistLicense: 'stable-superintendent',
    nafdacRegistrationNumbers: ['NAFDAC-STABLE'],
  });
  pharmacies.beginReview(stable.id, { reviewerId: 'reviewer:pharmacy', note: 'Review started' });
  pharmacies.approve(stable.id, {
    reviewerId: 'reviewer:pharmacy',
    note: 'Regulator evidence verified',
    jurisdiction: 'NG-LA',
    expiresAt: '2099-01-01T00:00:00.000Z',
    regulatorEvidence: { regulator: 'PCN', reference: 'PCN-STABLE' },
  });
  const expired = pharmacies.submitPharmacy({
    pharmacyId: 'pharmacy:expired',
    premisesLicense: 'expired-premises',
    superintendentPharmacistLicense: 'expired-superintendent',
  });
  pharmacies.beginReview(expired.id);
  const expiredApproved = pharmacies.approve(expired.id, {
    reviewerId: 'reviewer:pharmacy',
    expiresAt: '2020-01-01T00:00:00.000Z',
  });
  const revoked = pharmacies.submitPharmacy({
    pharmacyId: 'pharmacy:revoked',
    premisesLicense: 'revoked-premises',
    superintendentPharmacistLicense: 'revoked-superintendent',
  });
  pharmacies.beginReview(revoked.id);
  pharmacies.approve(revoked.id);
  const revokedRecord = pharmacies.revoke(revoked.id, {
    reviewerId: 'reviewer:pharmacy',
    reason: 'Regulator revocation notice',
    reasonCode: 'regulator_revoked',
  });

  const stableId = `medical:pharmacy:${stable.pharmacyId}:${stable.id}`;
  const expiredId = `medical:pharmacy:${expired.pharmacyId}:${expired.id}`;
  const revokedId = `medical:pharmacy:${revoked.pharmacyId}:${revoked.id}`;
  const approvedSearch = medicalSearch.searchApprovedDocuments('pharmacy', {
    type: 'storefront',
  });

  assert.equal(pharmacies.isDiscoveryEligible(expiredApproved), false);
  assert.equal(pharmacies.isDiscoveryEligible(revokedRecord), false);
  assert.deepEqual(approvedSearch.search.results.map((result) => result.id), [stableId]);
  assert.equal(search.getDocument(expiredId), undefined);
  assert.equal(search.getDocument(revokedId), undefined);

  pharmacies.suspend(stable.id, {
    reviewerId: 'reviewer:pharmacy',
    reason: 'Emergency removal during regulator audit',
    reasonCode: 'emergency_removal',
  });
  const suspendedSearch = medicalSearch.searchApprovedDocuments('pharmacy', {
    type: 'storefront',
  });

  assert.equal(search.getDocument(stableId), undefined);
  assert.deepEqual(suspendedSearch.search.results, []);
  assert.ok(
    suspendedSearch.index.removed.some(
      (removed) => removed.id === stableId && removed.removed,
    ),
  );
});

test('pharmacy legitimacy survives service restart without stale trust visibility', async () => {
  const persistence = new InMemoryTrustPersistence();
  const first = new PharmacyVerificationService(persistence as any);
  const second = new PharmacyVerificationService(persistence as any);

  const pharmacy = first.submitPharmacy({
    pharmacyId: 'pharmacy:restart',
    premisesLicense: 'restart-premises',
    superintendentPharmacistLicense: 'restart-superintendent',
  });
  first.beginReview(pharmacy.id, { reviewerId: 'reviewer:restart' });
  first.approve(pharmacy.id, {
    reviewerId: 'reviewer:restart',
    expiresAt: '2099-01-01T00:00:00.000Z',
  });
  first.suspend(pharmacy.id, {
    reviewerId: 'reviewer:restart',
    reasonCode: 'restart_suspension',
    reason: 'Suspended before process restart',
  });

  await second.restoreFromDurableStore();
  const hydrated = second.getPharmacyVerification(pharmacy.id);

  assert.equal(hydrated?.status, 'suspended');
  assert.equal(hydrated?.discoveryEligible, false);
  assert.equal(second.listDiscoveryEligiblePharmacyVerifications().length, 0);
  assert.ok(
    persistence.lineageEvents.some(
      (event) =>
        event.subjectType === 'pharmacy' &&
        event.subjectId === pharmacy.id &&
        event.nextStatus === 'suspended',
    ),
  );
});

test('provider credential expiry suppresses approved provider discovery', async () => {
  const { medicalSearch, professionals } = createMedicalSearch();
  const active = await professionals.onboardProfessional('doctor', {
    displayName: 'Active Expiry Doctor',
    specialty: 'expiry-check',
  });
  professionals.beginVerificationReview(active.id, {
    reviewerId: 'reviewer:provider',
    note: 'License review started',
  });
  professionals.approveProfessional(active.id, {
    reviewerId: 'reviewer:provider',
    note: 'License current',
    expiresAt: '2099-01-01T00:00:00.000Z',
  });
  const expired = await professionals.onboardProfessional('doctor', {
    displayName: 'Expired Credential Doctor',
    specialty: 'expiry-check',
  });
  professionals.beginVerificationReview(expired.id, {
    reviewerId: 'reviewer:provider',
  });
  const expiredApproved = professionals.approveProfessional(expired.id, {
    reviewerId: 'reviewer:provider',
    note: 'Backdated credential should not remain visible',
    expiresAt: '2020-01-01T00:00:00.000Z',
  });

  const response = medicalSearch.searchApprovedProviderDocuments('expiry-check');

  assert.equal(professionals.isDiscoveryEligibleProfessional(expiredApproved), false);
  assert.deepEqual(
    response.search.results.map((result) => result.id),
    [`medical:professional:${active.id}`],
  );
  assert.ok(
    expiredApproved.trustLineage.some(
      (event) =>
        event.subjectType === 'professional' &&
        event.nextStatus === 'approved' &&
        event.actorId === 'reviewer:provider',
    ),
  );
});

test('report interpretation provider discovery preserves context and returns only approved doctors or hospitals', async () => {
  const { controller, hospitals, labs, pharmacies, professionals } = createMedicalController();

  const professional = await approveProfessional(professionals, {
    displayName: 'Escalation Review Doctor',
    specialty: 'ultrasound review',
    district: 'lagos-mainland',
    rating: 4.7,
  });
  const outsideDistrictProfessional = await approveProfessional(professionals, {
    displayName: 'Outside District Doctor',
    specialty: 'ultrasound review',
    district: 'abuja-central',
    rating: 4.8,
  });
  const hospital = hospitals.registerHospital({
    name: 'Escalation Ultrasound Hospital',
    services: ['Ultrasound'],
  });
  hospitals.beginHospitalReview(hospital.id);
  hospitals.approveHospital(hospital.id);
  const rejectedHospital = hospitals.registerHospital({
    name: 'Rejected Ultrasound Hospital',
    services: ['Ultrasound'],
  });
  hospitals.beginHospitalReview(rejectedHospital.id);
  hospitals.rejectHospital(rejectedHospital.id);
  const lab = labs.registerLab({
    name: 'Escalation Ultrasound Lab',
    tests: ['Ultrasound'],
  });
  labs.beginLabReview(lab.id);
  labs.approveLab(lab.id);
  const pharmacy = pharmacies.submitPharmacy({
    pharmacyId: 'pharmacy:ultrasound',
    premisesLicense: 'ultrasound-premises',
    superintendentPharmacistLicense: 'ultrasound-superintendent',
    nafdacRegistrationNumbers: ['NAFDAC-ULTRASOUND'],
  });
  pharmacies.beginReview(pharmacy.id);
  pharmacies.approve(pharmacy.id);

  const response = controller.searchApprovedMedicalDocuments(
    'ultrasound',
    'report_interpretation',
    'report one/2',
    'lagos-mainland',
    undefined,
    '6.5244',
    '3.3792',
    undefined,
    '12',
  ) as ProviderDiscoverySearchResponse;
  const resultIds = response.search.results.map((result) => result.id).sort();

  assert.deepEqual(resultIds, [
    `medical:hospital:${hospital.id}`,
    `medical:professional:${professional.id}`,
  ].sort());
  assert.ok(
    response.search.results.every(
      (result) =>
        (result.type === 'professional' || result.type === 'hospital') &&
        result.approvalStatus === 'approved' &&
        result.approved === true &&
        result.verified === true &&
        result.moderationSafe === true,
    ),
  );
  assert.ok(!resultIds.includes(`medical:professional:${outsideDistrictProfessional.id}`));
  assert.ok(!resultIds.includes(`medical:hospital:${rejectedHospital.id}`));
  assert.ok(!resultIds.some((id) => id.startsWith(`medical:laboratory:${lab.id}`)));
  assert.ok(
    !resultIds.includes(`medical:pharmacy:${pharmacy.pharmacyId}:${pharmacy.id}`),
  );
  assert.deepEqual(response.providerDiscovery.queryContext, {
    source: 'report_interpretation',
    reportId: 'report one/2',
    district: 'lagos-mainland',
    lat: 6.5244,
    lng: 3.3792,
    radiusKm: 12,
  });
  assert.equal(response.providerDiscovery.mode, 'professional_review');
  assert.deepEqual(response.providerDiscovery.allowedTypes, ['professional', 'hospital']);
  assert.match(response.providerDiscovery.safetyCopy, /professional review only/i);
  assert.doesNotMatch(
    response.providerDiscovery.safetyCopy,
    /\byou have\b|\bdiagnosed with\b|\bshould take\b/i,
  );
});
