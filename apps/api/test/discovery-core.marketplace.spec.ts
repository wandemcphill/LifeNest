import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const noopDecorator = () => undefined;
const decoratorFactory = () => noopDecorator;
const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(..._: unknown[]): void {} error(..._: unknown[]): void {} log(..._: unknown[]): void {} verbose(..._: unknown[]): void {} warn(..._: unknown[]): void {} },
  mixin: <T>(cls: T): T => cls,

  Global: () => () => undefined,
  Inject: () => () => undefined,
  Module: () => () => undefined,
  Body: decoratorFactory,
  Controller: decoratorFactory,
  Get: decoratorFactory,
  Injectable: decoratorFactory,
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

const { AnalyticsService } = require('../src/modules/analytics/analytics.service') as typeof import(
  '../src/modules/analytics/analytics.service'
);
const { AnalyticsController } = require('../src/modules/analytics/analytics.controller') as typeof import(
  '../src/modules/analytics/analytics.controller'
);
const { DiscoveryCoreController } = require('../src/modules/discovery/discovery-core.controller') as typeof import(
  '../src/modules/discovery/discovery-core.controller'
);
const { DiscoveryCoreService } = require('../src/modules/discovery/discovery-core.service') as typeof import(
  '../src/modules/discovery/discovery-core.service'
);
const { HospitalDirectoryService } = require('../src/modules/hospital-directory/hospital-directory.service') as typeof import(
  '../src/modules/hospital-directory/hospital-directory.service'
);
const { LabDirectoryService } = require('../src/modules/lab-directory/lab-directory.service') as typeof import(
  '../src/modules/lab-directory/lab-directory.service'
);
const { MedicalSearchService } = require('../src/modules/medical/medical-search.service') as typeof import(
  '../src/modules/medical/medical-search.service'
);
const { PharmacyVerificationService } = require('../src/modules/pharmacy-verification/pharmacy-verification.service') as typeof import(
  '../src/modules/pharmacy-verification/pharmacy-verification.service'
);
const { ProfessionalService } = require('../src/modules/professionals/professional.service') as typeof import(
  '../src/modules/professionals/professional.service'
);
const { ProtectedTransactionsService } = require('../src/modules/protected-transactions/protected-transactions.service') as typeof import(
  '../src/modules/protected-transactions/protected-transactions.service'
);
const { RecommendationService } = require('../src/modules/recommendations/recommendation.service') as typeof import(
  '../src/modules/recommendations/recommendation.service'
);
const { SearchService } = require('../src/modules/search/search.service') as typeof import(
  '../src/modules/search/search.service'
);
const { StorefrontService } = require('../src/modules/storefronts/storefront.service') as typeof import(
  '../src/modules/storefronts/storefront.service'
);

function createDiscoveryCore() {
  const analytics = new AnalyticsService();
  const hospitals = new HospitalDirectoryService();
  const labs = new LabDirectoryService();
  const pharmacies = new PharmacyVerificationService();
  const professionals = new ProfessionalService();
  const protectedTransactions = new ProtectedTransactionsService();
  const search = new SearchService();
  const storefronts = new StorefrontService();
  const medicalSearch = new MedicalSearchService(
    hospitals,
    labs,
    pharmacies,
    professionals,
    search,
  );
  const recommendations = new RecommendationService(analytics);
  const discovery = new DiscoveryCoreService(
    medicalSearch,
    pharmacies,
    professionals,
    recommendations,
    storefronts,
    analytics,
    protectedTransactions,
  );

  return {
    analytics,
    analyticsController: new AnalyticsController(analytics),
    controller: new DiscoveryCoreController(discovery),
    discovery,
    hospitals,
    labs,
    pharmacies,
    professionals,
    protectedTransactions,
    storefronts,
  };
}

function queryFromGet(path: string) {
  return Object.fromEntries(
    new URL(path, 'http://localhost').searchParams.entries(),
  );
}

function listSearchAnalytics(
  analyticsController: InstanceType<typeof AnalyticsController>,
  eventName?: string,
  district?: string,
) {
  return analyticsController.list(
    undefined,
    undefined,
    undefined,
    'search',
    undefined,
    undefined,
    eventName,
    district,
  );
}

function eventNames(events: ReadonlyArray<{ eventName: string }>) {
  return events.map((event) => event.eventName);
}

async function approveProfessional(
  professionals: InstanceType<typeof ProfessionalService>,
  input: Parameters<InstanceType<typeof ProfessionalService>['onboardProfessional']>[1],
) {
  const professional = await professionals.onboardProfessional('physiotherapist', input);
  professionals.beginVerificationReview(professional.id, 'License review started');
  return professionals.approveProfessional(professional.id, 'License approved');
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertNoSerializedLeak(value: unknown, forbiddenTokens: ReadonlyArray<string>) {
  const serialized = JSON.stringify(value);

  for (const token of forbiddenTokens) {
    assert.doesNotMatch(serialized, new RegExp(escapeRegExp(token), 'i'));
  }
}

function assertEscrowVisible(card: {
  trust: { escrowAvailable: boolean; badges: ReadonlyArray<{ id: string }> };
  commerce: { escrowAvailable: boolean };
  rankReasons: ReadonlyArray<string>;
}) {
  assert.equal(card.trust.escrowAvailable, true);
  assert.equal(card.commerce.escrowAvailable, true);
  assert.ok(card.trust.badges.some((badge) => badge.id === 'escrow_available'));
  assert.ok(card.rankReasons.includes('escrow available'));
}

test('DiscoveryCoreController coerces GET /api/discovery/marketplace advanced query strings and records analytics', async () => {
  const {
    analyticsController,
    controller,
    professionals,
    protectedTransactions,
  } = createDiscoveryCore();
  const approved = await approveProfessional(professionals, {
    displayName: 'Escrow Emergency Geriatric Nurse',
    specialty: 'nurse',
    languages: ['en', 'yoruba'],
    patientGroups: ['elderly_care'],
    homeVisits: true,
    remoteConsultations: true,
    emergencyAvailability: true,
    tags: [
      'emergency',
      'home_visit',
      'remote',
      'specialization:elderly_care',
      'qualification:licensed',
    ],
    district: 'ikeja',
    rating: 4.8,
  });
  await approveProfessional(professionals, {
    displayName: 'Routine Geriatric Nurse',
    specialty: 'nurse',
    languages: ['en', 'yoruba'],
    tags: ['specialization:geriatric_care', 'qualification:licensed'],
    district: 'ikeja',
    rating: 4.7,
  });
  protectedTransactions.upsertPolicy({
    scope: 'provider',
    scopeId: approved.id,
    mode: 'escrow_optional',
    metadata: { reason: 'controller query coercion coverage' },
  });

  const response = controller.marketplace(queryFromGet(
    '/api/discovery/marketplace?q=emergency+nurse&type=provider&district=ikeja&verifiedOnly=1&escrowAvailable=yes&protectedCheckout=true&emergencyProviders=true&homeVisits=yes&remoteConsultations=1&specializations=elderly_care&languages=en,yoruba&qualifications=licensed&lat=6.6018&lng=3.3515&radius=25&limit=1&offset=0',
  ));
  const searchEvents = listSearchAnalytics(analyticsController, undefined, 'ikeja');
  const searchedEvent = searchEvents.find(
    (event) => event.eventName === 'discovery_marketplace_searched',
  );
  const escrowEvent = searchEvents.find(
    (event) => event.eventName === 'discovery_escrow_filter_used',
  );
  const trustEvent = searchEvents.find(
    (event) => event.eventName === 'discovery_trust_filter_used',
  );
  const healthcareEvent = searchEvents.find(
    (event) => event.eventName === 'discovery_healthcare_behavior',
  );

  assert.equal(response.filters.latitude, 6.6018);
  assert.equal(response.filters.longitude, 3.3515);
  assert.equal(response.filters.radiusKm, 25);
  assert.equal(response.filters.limit, 1);
  assert.equal(response.filters.offset, 0);
  assert.equal(response.filters.verifiedOnly, true);
  assert.equal(response.filters.escrowAvailable, true);
  assert.equal(response.filters.protectedCheckout, true);
  assert.equal(response.filters.emergencyProviders, true);
  assert.equal(response.filters.homeVisits, true);
  assert.equal(response.filters.remoteConsultations, true);
  assert.deepEqual(response.filters.specializations, ['elderly_care']);
  assert.deepEqual(response.filters.languages, ['en', 'yoruba']);
  assert.deepEqual(response.filters.qualifications, ['licensed']);
  assert.deepEqual(response.results.map((result) => result.id), [
    `medical:professional:${approved.id}`,
  ]);
  assert.deepEqual(response.pagination, {
    limit: 1,
    offset: 0,
    total: 1,
    hasMore: false,
    nextOffset: undefined,
  });
  assert.equal(response.results[0]?.trust.verifiedProvider, true);
  assert.equal(response.results[0]?.trust.escrowAvailable, true);
  assert.equal(response.results[0]?.trust.protectedCheckoutAvailable, true);
  assert.equal(response.results[0]?.availability.emergencyAvailable, true);
  assert.equal(response.results[0]?.availability.homeVisits, true);
  assert.equal(response.results[0]?.availability.remoteConsultations, true);
  assert.ok(response.rails.some((rail) => rail.id === 'trusted_providers'));
  assert.deepEqual(eventNames(response.analytics.events), [
    'discovery_marketplace_searched',
    'discovery_escrow_filter_used',
    'discovery_trust_filter_used',
    'discovery_healthcare_behavior',
  ]);
  assert.ok(searchedEvent);
  assert.equal(searchedEvent.metadata.hasGeo, true);
  assert.equal(searchedEvent.metadata.queryIntent, 'healthcare');
  assert.equal(searchedEvent.metadata.resultCount, 1);
  assert.ok((searchedEvent.metadata.resultKinds as string[]).includes('healthcare_worker'));
  assert.ok(escrowEvent);
  assert.equal(escrowEvent.metadata.escrowAvailable, true);
  assert.ok(trustEvent);
  assert.equal(trustEvent.metadata.verifiedOnly, true);
  assert.ok(healthcareEvent);
  for (const filterName of [
    'type',
    'district',
    'geo',
    'escrowAvailability',
    'protectedCheckout',
    'verifiedOnly',
    'emergencyProviders',
    'homeVisits',
    'remoteConsultations',
    'specializations',
    'languages',
    'qualifications',
  ]) {
    assert.ok((searchedEvent.metadata.filterNames as string[]).includes(filterName));
  }
  assert.equal(
    analyticsController.pipeline('ikeja').eventCounts.discovery_marketplace_searched,
    1,
  );
});

test('DiscoveryCoreController honors aliases, false booleans, limit, and offset pagination', async () => {
  const { controller, storefronts } = createDiscoveryCore();
  const storefront = await storefronts.createStorefront({
    name: 'Alias Pharmacy',
    type: 'pharmacy',
    verified: true,
  });
  const product = await storefronts.addProduct({
    storefrontId: storefront.id,
    name: 'Alias Medication Pack',
    description: 'Query alias medication',
    price: 1500,
    stock: 3,
    approvedForSale: true,
  });
  await storefronts.addProduct({
    storefrontId: storefront.id,
    name: 'Alias Medication Refill',
    description: 'Query alias medication refill',
    price: 2200,
    stock: 4,
    approvedForSale: true,
  });

  const response = controller.marketplace(queryFromGet(
    '/api/discovery/marketplace?q=alias+medication&category=pharmacy&latitude=6.45&longitude=3.39&radiusKm=8&verifiedOnly=false&escrowAvailable=0&protectedCheckout=no&limit=1&offset=1',
  ));
  const ids = response.results.map((result) => result.id);

  assert.equal(response.filters.providerCategory, 'pharmacy');
  assert.equal(response.filters.latitude, 6.45);
  assert.equal(response.filters.longitude, 3.39);
  assert.equal(response.filters.radiusKm, 8);
  assert.equal(response.filters.verifiedOnly, false);
  assert.equal(response.filters.escrowAvailable, false);
  assert.equal(response.filters.protectedCheckout, false);
  assert.equal(response.filters.limit, 1);
  assert.equal(response.filters.offset, 1);
  assert.equal(response.results.length, 1);
  assert.equal(response.pagination.limit, 1);
  assert.equal(response.pagination.offset, 1);
  assert.equal(response.pagination.total, 3);
  assert.equal(response.pagination.hasMore, true);
  assert.equal(response.pagination.nextOffset, 2);
  assert.ok(
    [
      `storefront:${storefront.id}`,
      `storefront:${storefront.id}:product:${product.id}`,
    ].includes(ids[0]) || ids[0]?.startsWith(`storefront:${storefront.id}:product:`),
  );
});

test('DiscoveryCore does not mint pharmacy trust from storefront verification alone', async () => {
  const { discovery, pharmacies, storefronts } = createDiscoveryCore();
  const storefrontOnly = await storefronts.createStorefront({
    name: 'Storefront Only Pharmacy',
    type: 'pharmacy',
    verified: true,
  });
  const verifiedStorefront = await storefronts.createStorefront({
    name: 'Verification Backed Pharmacy',
    type: 'pharmacy',
    verified: true,
  });
  const verification = pharmacies.submitPharmacy({
    pharmacyId: verifiedStorefront.id,
    premisesLicense: 'premises-private',
    superintendentPharmacistLicense: 'superintendent-private',
  });
  pharmacies.beginReview(verification.id);
  pharmacies.approve(verification.id);

  const response = discovery.discoverMarketplace({
    q: 'pharmacy',
    limit: 20,
  });
  const storefrontOnlyCard = response.results.find(
    (card) => card.id === `storefront:${storefrontOnly.id}`,
  );
  const verifiedPharmacyCard = response.results.find(
    (card) => card.id === `storefront:${verifiedStorefront.id}`,
  );

  assert.equal(storefrontOnlyCard?.kind, 'storefront');
  assert.equal(storefrontOnlyCard?.trust.verifiedPharmacy, false);
  assert.ok(
    !storefrontOnlyCard?.trust.badges.some((badge) => badge.id === 'verified_pharmacy'),
  );
  assert.equal(verifiedPharmacyCard?.kind, 'pharmacy');
  assert.equal(verifiedPharmacyCard?.trust.verifiedPharmacy, true);
  assert.ok(
    verifiedPharmacyCard?.trust.badges.some((badge) => badge.id === 'verified_pharmacy'),
  );
});

test('DiscoveryCore suppresses stale pharmacy trust badges after legitimacy invalidation', async () => {
  const { discovery, pharmacies, storefronts } = createDiscoveryCore();
  const storefront = await storefronts.createStorefront({
    name: 'Suspension Safe Pharmacy',
    type: 'pharmacy',
    verified: true,
  });
  const verification = pharmacies.submitPharmacy({
    pharmacyId: storefront.id,
    premisesLicense: 'suspension-safe-premises',
    superintendentPharmacistLicense: 'suspension-safe-superintendent',
    nafdacRegistrationNumbers: ['NAFDAC-SAFE'],
  });
  pharmacies.beginReview(verification.id, {
    reviewerId: 'reviewer:discovery',
    note: 'Manual review started',
  });
  pharmacies.approve(verification.id, {
    reviewerId: 'reviewer:discovery',
    expiresAt: '2099-01-01T00:00:00.000Z',
  });

  const approved = discovery.discoverMarketplace({ q: 'suspension', limit: 20 });
  const approvedCard = approved.results.find(
    (card) => card.id === `storefront:${storefront.id}`,
  );

  assert.equal(approvedCard?.kind, 'pharmacy');
  assert.equal(approvedCard?.trust.verifiedPharmacy, true);

  pharmacies.suspend(verification.id, {
    reviewerId: 'reviewer:discovery',
    reason: 'Emergency provider removal',
    reasonCode: 'emergency_removal',
  });
  const suspended = discovery.discoverMarketplace({ q: 'suspension', limit: 20 });
  const suspendedCard = suspended.results.find(
    (card) => card.id === `storefront:${storefront.id}`,
  );

  assert.equal(suspendedCard?.kind, 'storefront');
  assert.equal(suspendedCard?.trust.verifiedPharmacy, false);
  assert.ok(
    !suspendedCard?.trust.badges.some((badge) => badge.id === 'verified_pharmacy'),
  );
  const verifiedPharmaciesRail = suspended.rails.find(
    (rail) => rail.id === 'verified_pharmacies',
  );
  assert.ok(
    !verifiedPharmaciesRail ||
      verifiedPharmaciesRail.items.every((card) => card.id !== `storefront:${storefront.id}`),
  );
});

test('DiscoveryCore returns approved trust-first provider cards with advanced filters', async () => {
  const { discovery, professionals } = createDiscoveryCore();
  const approved = await approveProfessional(professionals, {
    displayName: 'Lagos Verified Physiotherapist',
    specialty: 'physiotherapist',
    languages: ['en', 'yoruba'],
    patientGroups: ['elderly_care'],
    homeVisits: true,
    remoteConsultations: true,
    emergencyAvailability: true,
    tags: [
      'emergency',
      'home_visit',
      'remote',
      'night',
      'specialization:elderly_care',
      'qualification:licensed',
      'years:8',
      'completed_visits:42',
      'radius:12',
      'response_speed:fast',
    ],
    district: 'lagos-mainland',
    rating: 4.9,
  });
  const rejected = await professionals.onboardProfessional('physiotherapist', {
    displayName: 'Rejected Physiotherapist',
    specialty: 'physiotherapist',
    district: 'lagos-mainland',
  });
  professionals.beginVerificationReview(rejected.id);
  professionals.rejectProfessional(rejected.id, 'Rejected by review');

  const response = discovery.discoverMarketplace({
    q: 'verified physiotherapist nearby',
    type: 'provider',
    district: 'lagos-mainland',
    verifiedOnly: 'true',
    emergencyProviders: 'true',
    homeVisits: 'true',
    remoteConsultations: 'true',
    language: 'yoruba',
    specialization: 'elderly_care',
    qualification: 'licensed',
    dayNightAvailability: 'night',
    limit: '10',
  });
  const ids = response.results.map((result) => result.id);

  assert.ok(ids.includes(`medical:professional:${approved.id}`));
  assert.ok(!ids.includes(`medical:professional:${rejected.id}`));
  const provider = response.results.find((result) => result.id === `medical:professional:${approved.id}`);
  assert.equal(provider?.trust.verifiedProvider, true);
  assert.equal(provider?.trust.moderationSafe, true);
  assert.equal(provider?.availability.emergencyAvailable, true);
  assert.equal(provider?.availability.homeVisits, true);
  assert.equal(provider?.availability.remoteConsultations, true);
  assert.equal(provider?.healthcare.yearsExperience, 8);
  assert.equal(provider?.healthcare.completedVisits, 42);
  assert.equal(provider?.healthcare.serviceRadiusKm, 12);
  assert.ok(provider?.rankReasons.includes('high trust score'));
  assert.ok(response.rails.some((rail) => rail.id === 'trusted_providers'));
});

test('DiscoveryCore ranking favors stronger trust and availability signals for providers', async () => {
  const { discovery, professionals } = createDiscoveryCore();
  const rapid = await approveProfessional(professionals, {
    displayName: 'Rapid Trust Physiotherapist',
    specialty: 'physiotherapist',
    languages: ['en'],
    tags: [
      'ranked-care',
      'emergency',
      'available_now',
      'home_visit',
      'remote',
      'night',
      'qualification:licensed',
      'years:9',
      'completed_visits:80',
    ],
    district: 'ikeja',
    rating: 4.6,
  });
  const routine = await approveProfessional(professionals, {
    displayName: 'Routine Trust Physiotherapist',
    specialty: 'physiotherapist',
    languages: ['en'],
    tags: ['ranked-care', 'day', 'qualification:licensed'],
    district: 'ikeja',
    rating: 3.2,
  });

  const response = discovery.discoverMarketplace({
    q: 'ranked-care',
    type: 'provider',
    district: 'ikeja',
    limit: 10,
  });
  const ids = response.results.map((result) => result.id);
  const rapidCard = response.results.find((result) => result.id === `medical:professional:${rapid.id}`);
  const routineCard = response.results.find((result) => result.id === `medical:professional:${routine.id}`);

  assert.deepEqual(ids.slice(0, 2), [
    `medical:professional:${rapid.id}`,
    `medical:professional:${routine.id}`,
  ]);
  assert.ok(rapidCard && routineCard);
  assert.ok(rapidCard.score > routineCard.score);
  assert.equal(rapidCard.trust.verifiedProvider, true);
  assert.equal(rapidCard.availability.availableNow, true);
  assert.equal(rapidCard.availability.emergencyAvailable, true);
  assert.ok(rapidCard.rankReasons.includes('high trust score'));
  assert.ok(rapidCard.rankReasons.includes('emergency available'));
});

test('DiscoveryCore applies inclusive product price min and max boundaries', async () => {
  const { discovery, storefronts } = createDiscoveryCore();
  const storefront = await storefronts.createStorefront({
    name: 'Boundary Pharmacy',
    type: 'pharmacy',
    verified: true,
  });
  await storefronts.addProduct({
    storefrontId: storefront.id,
    name: 'Below Boundary Pack',
    price: 999,
    stock: 8,
    approvedForSale: true,
  });
  await storefronts.addProduct({
    storefrontId: storefront.id,
    name: 'Minimum Boundary Pack',
    price: 1000,
    stock: 8,
    approvedForSale: true,
  });
  await storefronts.addProduct({
    storefrontId: storefront.id,
    name: 'Maximum Boundary Pack',
    price: 2000,
    stock: 8,
    approvedForSale: true,
  });
  await storefronts.addProduct({
    storefrontId: storefront.id,
    name: 'Above Boundary Pack',
    price: 2001,
    stock: 8,
    approvedForSale: true,
  });

  const response = discovery.discoverMarketplace({
    type: 'product',
    minPrice: 1000,
    maxPrice: 2000,
    limit: 10,
  });
  const titles = response.results.map((result) => result.title).sort();
  const prices = response.results.map((result) => result.commerce.price).sort((left, right) => (left ?? 0) - (right ?? 0));

  assert.deepEqual(titles, ['Maximum Boundary Pack', 'Minimum Boundary Pack']);
  assert.deepEqual(prices, [1000, 2000]);
  assert.ok(response.results.every((result) => result.trust.protectedCheckoutAvailable));
});

test('DiscoveryCore keeps zero-price filters inclusive and tie ranking deterministic', async () => {
  const { discovery, storefronts } = createDiscoveryCore();
  await storefronts.createStorefront({
    name: 'Tieboundary Alpha Store',
    type: 'general',
    verified: true,
  });
  await storefronts.createStorefront({
    name: 'Tieboundary Bravo Store',
    type: 'general',
    verified: true,
  });
  const zeroStore = await storefronts.createStorefront({
    name: 'Neutral Zero Boundary Store',
    type: 'general',
    verified: true,
  });
  await storefronts.addProduct({
    storefrontId: zeroStore.id,
    name: 'Zeroboundary Free Pack',
    description: 'Zeroboundary free product',
    price: 0,
    stock: 3,
    approvedForSale: true,
  });
  await storefronts.addProduct({
    storefrontId: zeroStore.id,
    name: 'Zeroboundary Paid Pack',
    description: 'Zeroboundary paid product',
    price: 1,
    stock: 3,
    approvedForSale: true,
  });

  const tieResponse = discovery.discoverMarketplace({
    q: 'tieboundary',
    type: 'storefront',
    limit: 10,
  });
  const tieCards = tieResponse.results.filter((card) => card.kind === 'storefront');
  const zeroResponse = discovery.discoverMarketplace({
    q: 'zeroboundary',
    type: 'product',
    minPrice: 0,
    maxPrice: 0,
    limit: 10,
  });
  const cappedLimitResponse = discovery.discoverMarketplace({
    q: 'tieboundary',
    limit: 100,
  });

  assert.deepEqual(tieCards.map((card) => card.title), [
    'Tieboundary Alpha Store',
    'Tieboundary Bravo Store',
  ]);
  assert.equal(tieCards[0]?.score, tieCards[1]?.score);
  assert.deepEqual(zeroResponse.results.map((card) => card.title), ['Zeroboundary Free Pack']);
  assert.deepEqual(zeroResponse.results.map((card) => card.commerce.price), [0]);
  assert.equal(cappedLimitResponse.filters.limit, 30);
});

test('DiscoveryCore combines day/night, solo/team, language, specialization, and qualification filters', async () => {
  const { discovery, professionals } = createDiscoveryCore();
  const daySolo = await approveProfessional(professionals, {
    displayName: 'Day Solo Geriatric Nurse',
    specialty: 'nurse',
    languages: ['igbo'],
    patientGroups: ['elderly_care'],
    tags: [
      'facet-care',
      'day',
      'solo',
      'specialization:elderly_care',
      'qualification:licensed',
    ],
    district: 'aba',
    rating: 4.7,
  });
  const roundClockSolo = await approveProfessional(professionals, {
    displayName: 'Round Clock Solo Geriatric Nurse',
    specialty: 'nurse',
    languages: ['igbo'],
    patientGroups: ['elderly_care'],
    tags: [
      'facet-care',
      '24_7',
      'solo',
      'specialization:elderly_care',
      'qualification:licensed',
    ],
    district: 'aba',
    rating: 4.5,
  });
  const nightTeam = await approveProfessional(professionals, {
    displayName: 'Night Team Geriatric Nurse',
    specialty: 'nurse',
    languages: ['igbo'],
    patientGroups: ['elderly_care'],
    tags: [
      'facet-care',
      'night',
      'team',
      'specialization:elderly_care',
      'qualification:licensed',
    ],
    district: 'aba',
    rating: 4.9,
  });
  const wrongLanguage = await approveProfessional(professionals, {
    displayName: 'Hausa Solo Geriatric Nurse',
    specialty: 'nurse',
    languages: ['hausa'],
    patientGroups: ['elderly_care'],
    tags: [
      'facet-care',
      'day',
      'solo',
      'specialization:elderly_care',
      'qualification:licensed',
    ],
    district: 'aba',
    rating: 4.9,
  });
  const wrongSpecialization = await approveProfessional(professionals, {
    displayName: 'Pediatric Solo Nurse',
    specialty: 'nurse',
    languages: ['igbo'],
    patientGroups: ['autism_support'],
    tags: [
      'facet-care',
      'day',
      'solo',
      'specialization:autism_support',
      'qualification:licensed',
    ],
    district: 'aba',
    rating: 4.9,
  });
  const wrongQualification = await approveProfessional(professionals, {
    displayName: 'Trainee Solo Geriatric Nurse',
    specialty: 'nurse',
    languages: ['igbo'],
    patientGroups: ['elderly_care'],
    tags: [
      'facet-care',
      'day',
      'solo',
      'specialization:elderly_care',
      'qualification:trainee',
    ],
    district: 'aba',
    rating: 4.9,
  });

  const response = discovery.discoverMarketplace({
    q: 'facet-care',
    type: 'provider',
    district: 'aba',
    language: ['igbo'],
    specialization: ['elderly_care'],
    qualification: ['licensed'],
    dayNightAvailability: 'day',
    soloTeamPreference: 'solo',
    limit: 10,
  });
  const ids = response.results.map((result) => result.id);
  const daySoloCard = response.results.find((result) => result.id === `medical:professional:${daySolo.id}`);
  const roundClockCard = response.results.find((result) => result.id === `medical:professional:${roundClockSolo.id}`);

  assert.deepEqual(new Set(ids), new Set([
    `medical:professional:${daySolo.id}`,
    `medical:professional:${roundClockSolo.id}`,
  ]));
  assert.ok(!ids.includes(`medical:professional:${nightTeam.id}`));
  assert.ok(!ids.includes(`medical:professional:${wrongLanguage.id}`));
  assert.ok(!ids.includes(`medical:professional:${wrongSpecialization.id}`));
  assert.ok(!ids.includes(`medical:professional:${wrongQualification.id}`));
  assert.equal(daySoloCard?.availability.dayNight, 'day');
  assert.equal(daySoloCard?.availability.teamPreference, 'solo');
  assert.equal(roundClockCard?.availability.dayNight, 'day_night');
  assert.equal(roundClockCard?.availability.teamPreference, 'solo');
});

test('DiscoveryCore applies availability filters at card level', async () => {
  const { discovery, professionals } = createDiscoveryCore();
  const tonight = await approveProfessional(professionals, {
    displayName: 'Availabilityfilter Night Caregiver',
    specialty: 'caregiver',
    languages: ['en'],
    patientGroups: ['dementia'],
    tags: ['availabilityfilter', 'tonight', 'night', 'home_visit'],
    district: 'ikeja',
    rating: 4.8,
  });
  const daytime = await approveProfessional(professionals, {
    displayName: 'Availabilityfilter Day Nurse',
    specialty: 'nurse',
    languages: ['en'],
    patientGroups: ['general'],
    tags: ['availabilityfilter', 'day', 'available_now'],
    district: 'ikeja',
    rating: 4.9,
  });

  const response = discovery.discoverMarketplace({
    q: 'availabilityfilter',
    type: 'provider',
    availability: 'tonight',
    limit: 10,
  });
  const ids = response.results.map((result) => result.id);

  assert.ok(ids.includes(`medical:professional:${tonight.id}`));
  assert.ok(!ids.includes(`medical:professional:${daytime.id}`));
  assert.equal(response.filters.availability, 'tonight');
});

test('DiscoveryCore covers healthcare worker, wellness provider, pharmacy, storefront, service, and product result types', async () => {
  const { discovery, hospitals, pharmacies, professionals, storefronts } = createDiscoveryCore();
  const worker = await approveProfessional(professionals, {
    displayName: 'Kindmatrixworker Home Nurse',
    specialty: 'nurse',
    languages: ['en'],
    tags: ['kindmatrix', 'kindmatrixworker', 'nurse', 'home_visit'],
    district: 'kindmatrix',
    rating: 4.6,
  });
  const wellness = await professionals.onboardProfessional('nutritionist', {
    displayName: 'Kindmatrixwellness Nutrition Coach',
    specialty: 'nutrition',
    languages: ['en'],
    tags: ['kindmatrix', 'kindmatrixwellness', 'wellness', 'nutrition'],
    district: 'kindmatrix',
    rating: 4.5,
  });
  professionals.beginVerificationReview(wellness.id, 'Wellness credential review');
  professionals.approveProfessional(wellness.id, 'Wellness credential approved');
  const pharmacy = pharmacies.submitPharmacy({
    pharmacyId: 'kindmatrixpharmacy',
    premisesLicense: 'kindmatrix-premises-private',
    superintendentPharmacistLicense: 'kindmatrix-superintendent-private',
    nafdacRegistrationNumbers: ['kindmatrix-nafdac-private'],
  });
  pharmacies.beginReview(pharmacy.id);
  pharmacies.approve(pharmacy.id);
  const hospital = hospitals.registerHospital({
    name: 'Kindmatrixservice Hospital',
    services: ['kindmatrix', 'kindmatrixservice', 'urgent care'],
  });
  hospitals.beginHospitalReview(hospital.id);
  hospitals.approveHospital(hospital.id);
  const storefront = await storefronts.createStorefront({
    name: 'Kindmatrixstore General Store',
    type: 'general',
    verified: true,
  });
  const productStore = await storefronts.createStorefront({
    name: 'Neutral Matrix Product Store',
    type: 'general',
    verified: true,
  });
  const product = await storefronts.addProduct({
    storefrontId: productStore.id,
    name: 'Kindmatrixproduct Recovery Kit',
    description: 'Kindmatrix product discovery card',
    price: 1800,
    stock: 6,
    approvedForSale: true,
  });

  const response = discovery.discoverMarketplace({
    q: 'kindmatrix',
    limit: 20,
  });
  const ids = response.results.map((result) => result.id);
  const filteredKind = (q: string, type: string) =>
    discovery.discoverMarketplace({ q, type, limit: 10 }).results.map((card) => card.kind);

  assert.ok(ids.includes(`medical:professional:${worker.id}`));
  assert.ok(ids.includes(`medical:professional:${wellness.id}`));
  assert.ok(ids.includes(`medical:pharmacy:${pharmacy.pharmacyId}:${pharmacy.id}`));
  assert.ok(ids.includes(`medical:hospital:${hospital.id}`));
  assert.ok(ids.includes(`storefront:${storefront.id}`));
  assert.ok(ids.includes(`storefront:${productStore.id}:product:${product.id}`));
  assert.equal(
    response.results.find((card) => card.id === `medical:professional:${worker.id}`)?.kind,
    'healthcare_worker',
  );
  assert.equal(
    response.results.find((card) => card.id === `medical:professional:${wellness.id}`)?.kind,
    'wellness_provider',
  );
  assert.equal(
    response.results.find((card) => card.id === `medical:pharmacy:${pharmacy.pharmacyId}:${pharmacy.id}`)?.kind,
    'pharmacy',
  );
  assert.equal(
    response.results.find((card) => card.id === `medical:hospital:${hospital.id}`)?.kind,
    'healthcare_service',
  );
  assert.equal(
    response.results.find((card) => card.id === `storefront:${storefront.id}`)?.kind,
    'storefront',
  );
  assert.equal(
    response.results.find((card) => card.id === `storefront:${productStore.id}:product:${product.id}`)?.kind,
    'product',
  );
  assert.deepEqual(filteredKind('kindmatrixworker', 'healthcare_worker'), ['healthcare_worker']);
  assert.deepEqual(filteredKind('kindmatrixwellness', 'wellness_provider'), ['wellness_provider']);
  assert.deepEqual(filteredKind('kindmatrixpharmacy', 'pharmacy'), ['pharmacy']);
  assert.deepEqual(filteredKind('kindmatrixstore', 'storefront'), ['storefront']);
  assert.deepEqual(filteredKind('kindmatrixservice', 'hospital'), ['healthcare_service']);
  assert.deepEqual(filteredKind('kindmatrixservice', 'service'), ['healthcare_service']);
  assert.deepEqual(filteredKind('kindmatrixproduct', 'product'), ['product']);
  assert.ok(response.rails.some((rail) => rail.id === 'trusted_providers'));
  assert.ok(response.rails.some((rail) => rail.id === 'verified_pharmacies'));
  assert.ok(response.rails.some((rail) => rail.id === 'storefronts'));
  assert.ok(response.rails.some((rail) => rail.id === 'products'));
});

test('DiscoveryCore surfaces verified pharmacies and products without leaking raw pharmacy evidence', async () => {
  const { discovery, pharmacies, storefronts } = createDiscoveryCore();
  const pharmacy = pharmacies.submitPharmacy({
    pharmacyId: 'lagos-thyroid-pharmacy',
    premisesLicense: 'premises-redacted-123',
    superintendentPharmacistLicense: 'superintendent-redacted-456',
    nafdacRegistrationNumbers: ['NAFDAC-REDACTED-789'],
  });
  pharmacies.beginReview(pharmacy.id);
  pharmacies.approve(pharmacy.id);
  const storefront = await storefronts.createStorefront({
    name: 'Lagos Thyroid Pharmacy',
    type: 'pharmacy',
    verified: true,
  });
  await storefronts.addProduct({
    storefrontId: storefront.id,
    name: 'Thyroid Medication Pack',
    description: 'Medication availability card',
    price: 3200,
    stock: 8,
    approvedForSale: true,
    requiresNafdacVerification: true,
  });
  await storefronts.addProduct({
    storefrontId: storefront.id,
    name: 'Unapproved Thyroid Product',
    description: 'Should not appear',
    price: 1200,
    stock: 4,
    approvalStatus: 'pending',
  });

  const response = discovery.discoverMarketplace({
    q: 'thyroid medication pharmacy in Lagos',
    verifiedOnly: true,
    protectedCheckout: true,
    maxPrice: 4000,
    limit: 20,
  });
  const allText = JSON.stringify(response.results);

  assert.ok(response.results.some((card) => card.kind === 'pharmacy'));
  assert.ok(response.results.some((card) => card.kind === 'product' && card.title === 'Thyroid Medication Pack'));
  assert.ok(!response.results.some((card) => card.title === 'Unapproved Thyroid Product'));
  assert.doesNotMatch(allText, /premises-redacted-123|superintendent-redacted-456|NAFDAC-REDACTED-789/);
  assert.ok(
    response.results
      .filter((card) => card.kind === 'pharmacy' || card.kind === 'product')
      .every((card) => card.trust.protectedCheckoutAvailable),
  );
  assert.ok(
    response.results
      .filter((card) => card.kind === 'pharmacy' || card.kind === 'product')
      .every((card) => !card.trust.escrowAvailable && !card.commerce.escrowAvailable),
  );
  assert.ok(
    response.results
      .filter((card) => card.kind === 'pharmacy' || card.kind === 'product')
      .every((card) => !card.trust.badges.some((badge) => badge.id === 'escrow_available')),
  );
});

test('DiscoveryCore does not leak credential, license, moderation, or private escrow metadata', async () => {
  const {
    analytics,
    discovery,
    pharmacies,
    professionals,
    protectedTransactions,
    storefronts,
  } = createDiscoveryCore();
  const forbidden = [
    'PRO-LICENSE-PRIVATE-123456',
    'PRIVATE-CREDENTIAL-DOC-001',
    'PRIVATE-CREDENTIAL-EVIDENCE-001',
    'PRIVATE-MODERATION-NOTE-001',
    'PRIVATE-MODERATION-CASE-001',
    'PRIVATE-APPROVAL-EVIDENCE-001',
    'PRIVATE-UNSAFE-EVIDENCE-001',
    'PRIVATE-UNSAFE-MODERATION-NOTE',
    'PRIVATE-UNSAFE-REJECTION',
    'fake_credential_signal',
    'credential_review',
    'PRIVATE-PREMISES-LICENSE-001',
    'PRIVATE-SUPERINTENDENT-LICENSE-001',
    'PRIVATE-NAFDAC-LICENSE-001',
    'PRIVATE-ESCROW-POLICY-001',
    'PRIVATE-ESCROW-CHECKOUT-001',
    'PRIVATE-ESCROW-RELEASE-PIN',
  ];
  const professional = await professionals.onboardProfessional('nurse', {
    displayName: 'Leakguard Home Nurse',
    specialty: 'nurse',
    languages: ['en'],
    tags: ['leakguard', 'nurse', 'qualification:licensed'],
    district: 'leakguard',
    rating: 4.4,
    licenseNumber: 'PRO-LICENSE-PRIVATE-123456',
    credentials: [
      {
        credentialType: 'professional_license',
        title: 'Leakguard professional credential',
        issuingBody: 'Leakguard licensing board',
        licenseNumberLast4: '3456',
        documentIds: ['PRIVATE-CREDENTIAL-DOC-001'],
        verificationStatus: 'approved',
      },
    ],
    evidence: { documentUpload: 'PRIVATE-CREDENTIAL-EVIDENCE-001' },
  });
  professionals.beginVerificationReview(professional.id, {
    note: 'PRIVATE-MODERATION-NOTE-001',
    evidence: { moderationCaseId: 'PRIVATE-MODERATION-CASE-001' },
  });
  const approved = professionals.approveProfessional(professional.id, {
    note: 'Approved after private credential review',
    evidence: { reviewerPacket: 'PRIVATE-APPROVAL-EVIDENCE-001' },
  });
  const unsafe = await professionals.onboardProfessional('nurse', {
    displayName: 'Leakguard Unsafe Nurse',
    specialty: 'nurse',
    tags: ['leakguard', 'unlicensed nurse'],
    evidence: { moderationPacket: 'PRIVATE-UNSAFE-EVIDENCE-001' },
  });
  professionals.beginVerificationReview(unsafe.id, 'PRIVATE-UNSAFE-MODERATION-NOTE');
  professionals.rejectProfessional(unsafe.id, { reason: 'PRIVATE-UNSAFE-REJECTION' });
  const pharmacy = pharmacies.submitPharmacy({
    pharmacyId: 'leakguard-pharmacy',
    premisesLicense: 'PRIVATE-PREMISES-LICENSE-001',
    superintendentPharmacistLicense: 'PRIVATE-SUPERINTENDENT-LICENSE-001',
    nafdacRegistrationNumbers: ['PRIVATE-NAFDAC-LICENSE-001'],
  });
  pharmacies.beginReview(pharmacy.id);
  pharmacies.approve(pharmacy.id);
  const storefront = await storefronts.createStorefront({
    name: 'Leakguard Product Store',
    type: 'general',
    verified: true,
  });
  const product = await storefronts.addProduct({
    storefrontId: storefront.id,
    name: 'Leakguard Protected Kit',
    description: 'Leakguard product discovery',
    price: 2500,
    stock: 4,
    approvedForSale: true,
  });
  protectedTransactions.upsertPolicy({
    scope: 'product',
    scopeId: product.id,
    mode: 'escrow_optional',
    metadata: { internalPolicy: 'PRIVATE-ESCROW-POLICY-001' },
  });
  await protectedTransactions.checkout({
    amount: 2500,
    buyerId: 'buyer:leakguard',
    recipientId: storefront.id,
    recipientType: 'store',
    entityType: 'product',
    entityId: product.id,
    requestedMode: 'escrow_optional',
    protectionPreference: 'escrow',
    metadata: {
      internalEscrowMemo: 'PRIVATE-ESCROW-CHECKOUT-001',
      releasePin: 'PRIVATE-ESCROW-RELEASE-PIN',
    },
  });

  const response = discovery.discoverMarketplace({
    q: 'leakguard',
    limit: 20,
  });
  const events = analytics.listEvents({ entityType: 'search' });
  const ids = response.results.map((card) => card.id);
  const protectedProduct = response.results.find(
    (card) => card.id === `storefront:${storefront.id}:product:${product.id}`,
  );

  assert.ok(ids.includes(`medical:professional:${approved.id}`));
  assert.ok(ids.includes(`medical:pharmacy:${pharmacy.pharmacyId}:${pharmacy.id}`));
  assert.ok(!ids.includes(`medical:professional:${unsafe.id}`));
  assert.ok(protectedProduct);
  assertEscrowVisible(protectedProduct);
  assertNoSerializedLeak({ response, events }, forbidden);
});

test('DiscoveryCore keeps escrow visibility honest and emits safe analytics events', () => {
  const { analytics, discovery } = createDiscoveryCore();

  const response = discovery.discoverMarketplace({
    q: 'escrow-enabled pharmacy',
    escrowAvailable: true,
    verifiedOnly: true,
  });
  const events = analytics.listEvents({ entityType: 'search' });

  assert.deepEqual(response.results, []);
  assert.ok(response.analytics.events.some((event) => event.eventName === 'discovery_escrow_filter_used'));
  assert.ok(events.some((event) => event.eventName === 'discovery_marketplace_searched'));
  assert.ok(events.some((event) => event.eventName === 'discovery_trust_filter_used'));
  assert.ok(events.some((event) => event.eventName === 'discovery_healthcare_behavior'));
  assert.ok(
    events.every((event) => !Object.prototype.hasOwnProperty.call(event.metadata, 'query')),
  );
});

test('DiscoveryCore exposes escrow only when backed by protected transaction policy', async () => {
  const { discovery, protectedTransactions, storefronts } = createDiscoveryCore();
  const storefront = await storefronts.createStorefront({
    name: 'Protected Thyroid Pharmacy',
    type: 'pharmacy',
    verified: true,
  });
  const product = await storefronts.addProduct({
    storefrontId: storefront.id,
    name: 'Escrow Thyroid Medication Pack',
    description: 'Medication availability card',
    price: 4500,
    stock: 5,
    approvedForSale: true,
  });

  let response = discovery.discoverMarketplace({
    q: 'escrow thyroid medication',
    escrowAvailable: true,
    limit: 10,
  });
  assert.deepEqual(response.results, []);

  protectedTransactions.upsertPolicy({
    scope: 'product',
    scopeId: product.id,
    mode: 'escrow_optional',
    metadata: { reason: 'product escrow launch' },
  });
  response = discovery.discoverMarketplace({
    q: 'escrow thyroid medication',
    escrowAvailable: true,
    limit: 10,
  });
  const escrowProduct = response.results.find((card) => card.id.endsWith(`product:${product.id}`));

  assert.equal(escrowProduct?.trust.escrowAvailable, true);
  assert.equal(escrowProduct?.commerce.escrowAvailable, true);
  assert.ok(escrowProduct?.trust.badges.some((badge) => badge.id === 'escrow_available'));
});

test('DiscoveryCore exposes escrow across provider, pharmacy, storefront, and product policy scopes', async () => {
  const {
    discovery,
    pharmacies,
    professionals,
    protectedTransactions,
    storefronts,
  } = createDiscoveryCore();
  const provider = await approveProfessional(professionals, {
    displayName: 'Escrowpolicy Provider Nurse',
    specialty: 'nurse',
    tags: ['escrowpolicy', 'nurse'],
    district: 'escrowpolicy',
    rating: 4.7,
  });
  const pharmacy = pharmacies.submitPharmacy({
    pharmacyId: 'escrowpolicy-pharmacy',
    premisesLicense: 'escrowpolicy-premises',
    superintendentPharmacistLicense: 'escrowpolicy-superintendent',
    nafdacRegistrationNumbers: ['NAFDAC-ESCROWPOLICY'],
  });
  pharmacies.beginReview(pharmacy.id);
  pharmacies.approve(pharmacy.id);
  const storefront = await storefronts.createStorefront({
    name: 'Escrowpolicy General Store',
    type: 'general',
    verified: true,
  });
  const productStore = await storefronts.createStorefront({
    name: 'Neutral Policy Store',
    type: 'general',
    verified: true,
  });
  const product = await storefronts.addProduct({
    storefrontId: productStore.id,
    name: 'Escrowpolicy Product Kit',
    description: 'Escrowpolicy product discovery',
    price: 3600,
    stock: 6,
    approvedForSale: true,
  });
  const providerCardId = `medical:professional:${provider.id}`;
  const pharmacyCardId = `medical:pharmacy:${pharmacy.pharmacyId}:${pharmacy.id}`;
  const storefrontCardId = `storefront:${storefront.id}`;
  const productCardId = `storefront:${productStore.id}:product:${product.id}`;

  let response = discovery.discoverMarketplace({
    q: 'escrowpolicy',
    escrowAvailable: true,
    limit: 20,
  });
  assert.deepEqual(response.results, []);

  protectedTransactions.upsertPolicy({
    scope: 'provider',
    scopeId: provider.id,
    mode: 'escrow_required',
    metadata: { internalPolicy: 'PRIVATE-PROVIDER-POLICY' },
  });
  protectedTransactions.upsertPolicy({
    scope: 'category',
    scopeId: 'pharmacy',
    mode: 'escrow_optional',
    metadata: { internalPolicy: 'PRIVATE-PHARMACY-POLICY' },
  });
  protectedTransactions.upsertPolicy({
    scope: 'provider',
    scopeId: storefront.id,
    mode: 'escrow_optional',
    metadata: { internalPolicy: 'PRIVATE-STOREFRONT-POLICY' },
  });
  protectedTransactions.upsertPolicy({
    scope: 'product',
    scopeId: product.id,
    mode: 'escrow_required',
    metadata: { internalPolicy: 'PRIVATE-PRODUCT-POLICY' },
  });

  response = discovery.discoverMarketplace({
    q: 'escrowpolicy',
    escrowAvailable: true,
    limit: 20,
  });
  const byId = new Map(response.results.map((card) => [card.id, card]));

  assert.deepEqual(new Set(response.results.map((card) => card.id)), new Set([
    providerCardId,
    pharmacyCardId,
    storefrontCardId,
    productCardId,
  ]));
  assert.equal(byId.get(providerCardId)?.kind, 'healthcare_worker');
  assert.equal(byId.get(pharmacyCardId)?.kind, 'pharmacy');
  assert.equal(byId.get(storefrontCardId)?.kind, 'storefront');
  assert.equal(byId.get(productCardId)?.kind, 'product');
  for (const cardId of [providerCardId, pharmacyCardId, storefrontCardId, productCardId]) {
    const card = byId.get(cardId);
    assert.ok(card);
    assertEscrowVisible(card);
    assert.equal(card.trust.protectedCheckoutAvailable, true);
  }
  assertNoSerializedLeak(response, [
    'PRIVATE-PROVIDER-POLICY',
    'PRIVATE-PHARMACY-POLICY',
    'PRIVATE-STOREFRONT-POLICY',
    'PRIVATE-PRODUCT-POLICY',
  ]);
});

test('DiscoveryCore honors card-level protected transaction signals without policy scopes', async () => {
  const {
    discovery,
    pharmacies,
    professionals,
    protectedTransactions,
    storefronts,
  } = createDiscoveryCore();
  const forbidden = [
    'PRIVATE-SIGNAL-PROVIDER',
    'PRIVATE-SIGNAL-PHARMACY',
    'PRIVATE-SIGNAL-STOREFRONT',
    'PRIVATE-SIGNAL-PRODUCT',
  ];
  const provider = await approveProfessional(professionals, {
    displayName: 'Signalsescrow Provider Nurse',
    specialty: 'nurse',
    tags: ['signalsescrow', 'nurse'],
    district: 'signalsescrow',
    rating: 4.8,
  });
  const pharmacy = pharmacies.submitPharmacy({
    pharmacyId: 'signalsescrow-pharmacy',
    premisesLicense: 'signalsescrow-premises',
    superintendentPharmacistLicense: 'signalsescrow-superintendent',
    nafdacRegistrationNumbers: ['NAFDAC-SIGNALSESCROW'],
  });
  pharmacies.beginReview(pharmacy.id);
  pharmacies.approve(pharmacy.id);
  const storefront = await storefronts.createStorefront({
    name: 'Signalsescrow General Store',
    type: 'general',
    verified: true,
  });
  const productStore = await storefronts.createStorefront({
    name: 'Neutral Signal Store',
    type: 'general',
    verified: true,
  });
  const product = await storefronts.addProduct({
    storefrontId: productStore.id,
    name: 'Signalsescrow Product Kit',
    description: 'Signalsescrow product discovery',
    price: 4100,
    stock: 5,
    approvedForSale: true,
  });
  const providerCardId = `medical:professional:${provider.id}`;
  const pharmacyCardId = `medical:pharmacy:${pharmacy.pharmacyId}:${pharmacy.id}`;
  const storefrontCardId = `storefront:${storefront.id}`;
  const productCardId = `storefront:${productStore.id}:product:${product.id}`;

  assert.deepEqual(
    discovery.discoverMarketplace({
      q: 'signalsescrow',
      escrowAvailable: true,
      limit: 20,
    }).results,
    [],
  );

  await protectedTransactions.checkout({
    amount: 5000,
    buyerId: 'buyer:signal-provider',
    recipientId: provider.id,
    recipientType: 'professional',
    entityType: 'provider_service',
    entityId: provider.id,
    purpose: 'consultation',
    requestedMode: 'escrow_optional',
    protectionPreference: 'escrow',
    metadata: { internalSignal: 'PRIVATE-SIGNAL-PROVIDER' },
  });
  await protectedTransactions.checkout({
    amount: 3000,
    buyerId: 'buyer:signal-pharmacy',
    recipientId: 'platform:pharmacy',
    recipientType: 'platform',
    entityType: 'platform',
    entityId: pharmacyCardId,
    requestedMode: 'escrow_optional',
    protectionPreference: 'escrow',
    metadata: { internalSignal: 'PRIVATE-SIGNAL-PHARMACY' },
  });
  await protectedTransactions.checkout({
    amount: 2200,
    buyerId: 'buyer:signal-storefront',
    recipientId: storefront.id,
    recipientType: 'store',
    entityType: 'storefront_order',
    entityId: storefront.id,
    requestedMode: 'escrow_optional',
    protectionPreference: 'escrow',
    metadata: { internalSignal: 'PRIVATE-SIGNAL-STOREFRONT' },
  });
  await protectedTransactions.checkout({
    amount: 4100,
    buyerId: 'buyer:signal-product',
    recipientId: productStore.id,
    recipientType: 'store',
    entityType: 'product',
    entityId: product.id,
    requestedMode: 'escrow_optional',
    protectionPreference: 'escrow',
    metadata: { internalSignal: 'PRIVATE-SIGNAL-PRODUCT' },
  });

  assert.ok(
    protectedTransactions
      .signalsFor('provider_service', provider.id)
      .some((signal) => signal.active && signal.signal === 'escrow_available'),
  );
  assert.ok(
    protectedTransactions
      .signalsFor('platform', pharmacyCardId)
      .some((signal) => signal.active && signal.signal === 'escrow_available'),
  );
  assert.ok(
    protectedTransactions
      .signalsFor('storefront_order', storefront.id)
      .some((signal) => signal.active && signal.signal === 'escrow_available'),
  );
  assert.ok(
    protectedTransactions
      .signalsFor('product', product.id)
      .some((signal) => signal.active && signal.signal === 'escrow_available'),
  );

  const response = discovery.discoverMarketplace({
    q: 'signalsescrow',
    escrowAvailable: true,
    limit: 20,
  });
  const byId = new Map(response.results.map((card) => [card.id, card]));

  assert.deepEqual(new Set(response.results.map((card) => card.id)), new Set([
    providerCardId,
    pharmacyCardId,
    storefrontCardId,
    productCardId,
  ]));
  for (const cardId of [providerCardId, pharmacyCardId, storefrontCardId, productCardId]) {
    const card = byId.get(cardId);
    assert.ok(card);
    assertEscrowVisible(card);
  }
  assertNoSerializedLeak(response, forbidden);
});

test('DiscoveryCore keeps nearby healthcare and recommendation rails compatible with geo-aware discovery metadata', async () => {
  const { analytics, discovery, professionals } = createDiscoveryCore();

  const provider = await approveProfessional(professionals, {
    displayName: 'MedSphere Soft Nearby Doctor',
    specialty: 'doctor',
    tags: ['doctor', 'nearby'],
    district: 'medsphere',
    rating: 4.7,
  });

  const response = discovery.discoverMarketplace({
    q: 'doctor nearby',
    district: 'medsphere',
    lat: 6.5244,
    lng: 3.3792,
    radiusKm: 15,
    limit: 12,
  });
  const searchedEvent = analytics
    .listEvents({ entityType: 'search', eventName: 'discovery_marketplace_searched' })
    .at(-1);
  const providerCard = response.results.find(
    (card) => card.id === `medical:professional:${provider.id}`,
  );
  const nearbyHealthcareRail = response.rails.find(
    (rail) => rail.id === 'nearby_healthcare',
  );

  assert.equal(response.filters.latitude, 6.5244);
  assert.equal(response.filters.longitude, 3.3792);
  assert.equal(response.filters.radiusKm, 15);
  assert.equal(providerCard?.distanceKm, undefined);
  assert.ok(providerCard?.rankReasons.every((reason) => !/km away/i.test(reason)));
  assert.ok(
    nearbyHealthcareRail?.items.some(
      (item) => item.id === `medical:professional:${provider.id}`,
    ),
  );
  assert.ok(response.rails.some((rail) => rail.id === 'recommended_rooms'));
  assert.ok(response.rails.some((rail) => rail.id === 'recommended_replays'));
  assert.ok(response.results.some((card) => card.source === 'recommendations'));
  assert.equal(searchedEvent?.metadata.hasGeo, true);
  assert.ok(
    (searchedEvent?.metadata.filterNames as string[]).includes('geo'),
  );
  assert.ok(
    (searchedEvent?.metadata.resultKinds as string[]).some((kind) =>
      ['room', 'replay'].includes(kind),
    ),
  );
});

test('DiscoveryCore.getTopicDetail matches a real category/providerCategory before falling back to free text', async () => {
  const { discovery, storefronts } = createDiscoveryCore();
  const pharmacy = await storefronts.createStorefront({
    name: 'Lagos Central Pharmacy',
    type: 'pharmacy',
    verified: true,
  });
  await storefronts.addProduct({
    storefrontId: pharmacy.id,
    name: 'Everyday Medication Pack',
    description: 'Category-matched medication',
    price: 1200,
    stock: 5,
    approvedForSale: true,
  });

  const structured = discovery.getTopicDetail('pharmacy');
  assert.equal(structured.topicId, 'pharmacy');
  assert.equal(structured.title, 'Pharmacy');
  assert.ok(
    structured.relatedCards.some((card) =>
      card.id.startsWith(`storefront:${pharmacy.id}`),
    ),
    'a topicId matching a real providerCategory should return those cards structurally, not via free text',
  );

  const fallback = discovery.getTopicDetail('unknown-topic-xyz');
  assert.equal(fallback.title, 'Unknown Topic Xyz');
  assert.equal(fallback.description, 'Marketplace results related to Unknown Topic Xyz.');
  assert.ok(
    !fallback.relatedCards.some((card) => card.id.startsWith(`storefront:${pharmacy.id}`)),
    'a topicId with no structural match and no keyword overlap should not surface the unrelated pharmacy card',
  );
});
