import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from "node:assert/strict";
import Module = require("node:module");
import test from "node:test";

class TestBadRequestException extends Error {}
class TestNotFoundException extends Error {}

const noopDecorator = () => undefined;
const decoratorFactory = () => noopDecorator;
const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(..._: unknown[]): void {} error(..._: unknown[]): void {} log(..._: unknown[]): void {} verbose(..._: unknown[]): void {} warn(..._: unknown[]): void {} },
  mixin: <T>(cls: T): T => cls,

  Global: () => () => undefined,
  Inject: () => () => undefined,
  Module: () => () => undefined,
  SetMetadata: () => () => undefined,
  BadRequestException: TestBadRequestException,
  Injectable: decoratorFactory,
  NotFoundException: TestNotFoundException,
  Optional: decoratorFactory,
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
  if (request === "@nestjs/common") {
    return nestCommonStubProxy;
  }

  return originalLoad(request, parent, isMain);
};

const { ConsultationService } =
  require("../src/modules/consultations/consultation.service") as typeof import("../src/modules/consultations/consultation.service");
const { HealthcareMarketplacePersistenceService } =
  require("../src/modules/healthcare-marketplace/healthcare-marketplace-persistence.service") as typeof import("../src/modules/healthcare-marketplace/healthcare-marketplace-persistence.service");
const { ModerationService } =
  require("../src/modules/moderation/moderation.service") as typeof import("../src/modules/moderation/moderation.service");
const { ProfessionalService } =
  require("../src/modules/professionals/professional.service") as typeof import("../src/modules/professionals/professional.service");
const { SearchService } =
  require("../src/modules/search/search.service") as typeof import("../src/modules/search/search.service");
const { VerificationService } =
  require("../src/modules/verification/verification.service") as typeof import("../src/modules/verification/verification.service");

test("professional marketplace profile adds safe search facets and badges", async () => {
  const professionals = new ProfessionalService();
  const professional = await professionals.onboardProfessional(
    "visiting_nurse",
    {
      displayName: "Nurse Ada Home Care",
      providerCategories: ["visiting_nurse", "elderly_caregiver"],
      patientGroups: ["elderly_care", "dementia_support"],
      equipment: [{ tool: "wheelchairs", familiarity: "certified" }],
      pricing: [{ unit: "hourly", amount: 12000, currency: "NGN" }],
      homeVisits: true,
      remoteConsultations: true,
      emergencyAvailability: true,
      credentials: [
        {
          credentialType: "professional_license",
          title: "NMCN license",
          verificationStatus: "approved",
        },
      ],
      languages: ["en", "yo"],
    },
  );

  professionals.beginVerificationReview(professional.id);
  professionals.approveProfessional(professional.id);

  const [document] = professionals.listProfessionalSearchDocuments(true);

  assert.equal(document.verified, true);
  assert.equal(document.moderationSafe, true);
  assert.deepEqual((document.facets as any).providerCategories, [
    "visiting_nurse",
    "elderly_caregiver",
  ]);
  assert.deepEqual((document.facets as any).tools, ["wheelchairs"]);
  assert.equal((document.facets as any).homeVisits, true);
  assert.equal((document.facets as any).remoteConsultations, true);
  assert.equal((document.facets as any).emergencyAvailability, true);
  assert.equal((document.facets as any).priceRange.min, 12000);
  assert.ok(
    (document.facets as any).trustBadges.includes("credential_verified"),
  );
});

test("healthcare marketplace persistence keeps profile qualifications and credential metadata", async () => {
  const professionals = new ProfessionalService();
  const professional = await professionals.onboardProfessional(
    "visiting_nurse",
    {
      userId: "provider-persist-owner",
      displayName: "Persistence Nurse",
      providerCategories: ["visiting_nurse"],
      qualifications: [
        {
          title: "BSc Nursing",
          institution: "University of Lagos",
          yearAwarded: 2020,
        },
      ],
      credentials: [
        {
          credentialType: "professional_license",
          title: "NMCN license",
          licenseNumberLast4: "3456",
          verificationStatus: "approved",
          documentIds: ["credential-private"],
        },
      ],
    },
  );
  const captured: {
    profile?: Record<string, unknown>;
    credentials?: ReadonlyArray<Record<string, unknown>>;
  } = {};
  const childDelegate = {
    deleteMany: async () => undefined,
    createMany: async () => undefined,
  };
  const tx = {
    professionalProfile: {
      upsert: async (args: any) => {
        captured.profile = args.update;
        return { id: professional.id };
      },
    },
    professionalEquipmentFamiliarity: childDelegate,
    professionalCredential: {
      deleteMany: async () => undefined,
      createMany: async (args: any) => {
        captured.credentials = args.data;
      },
    },
    providerTrustBadge: childDelegate,
    professionalWorkHistory: childDelegate,
    professionalServiceOffering: childDelegate,
  };
  const persistence = new HealthcareMarketplacePersistenceService({
    $transaction: async (callback: any) => callback(tx),
    professionalProfile: tx.professionalProfile,
  } as any);

  const result = await persistence.persistProfessionalProfile(professional);

  assert.equal(result.persisted, true);
  assert.deepEqual(
    (captured.profile?.qualifications as any[])[0].institution,
    "University of Lagos",
  );
  assert.equal(captured.credentials?.[0].licenseNumberLast4, "3456");
});

test("healthcare marketplace search facets filter provider discovery metadata", async () => {
  const professionals = new ProfessionalService();
  const professional = await professionals.onboardProfessional(
    "visiting_nurse",
    {
      displayName: "Facet Ready Visiting Nurse",
      providerCategories: ["visiting_nurse"],
      patientGroups: ["elderly_care"],
      equipment: [{ tool: "wheelchairs", familiarity: "certified" }],
      pricing: [{ unit: "hourly", amount: 12000, currency: "NGN" }],
      serviceOfferings: [
        {
          name: "Home nursing",
          deliveryTypes: ["home_visit", "remote"],
          urgencyTypes: ["same_day", "emergency"],
          modes: ["in_person", "video"],
        },
      ],
      homeVisits: true,
      remoteConsultations: true,
      emergencyAvailability: true,
      credentials: [
        {
          credentialType: "professional_license",
          title: "NMCN license",
          verificationStatus: "approved",
        },
      ],
      languages: ["en"],
    },
  );
  professionals.beginVerificationReview(professional.id);
  professionals.approveProfessional(professional.id);

  const search = new SearchService();
  const [document] = professionals.listProfessionalSearchDocuments(true);
  const indexedDocument = {
    ...document,
    approved: true as const,
    approvalStatus: "approved" as const,
  };
  const index = search.indexDocument(indexedDocument);

  assert.equal(index.indexed, true);
  assert.deepEqual(
    search
      .search("", {
        type: "professional",
        providerCategory: "visiting_nurse",
        specialization: "elderly_care",
        deliveryType: "home_visit",
        homeVisit: true,
        remote: true,
        emergency: true,
        sameDay: true,
        equipment: "wheelchairs",
        trustBadge: "credential_verified",
        priceMax: 13000,
      })
      .results.map((result) => result.id),
    [indexedDocument.id],
  );
  assert.deepEqual(
    search
      .search("", {
        type: "professional",
        providerCategory: "doctor_on_call",
      })
      .results.map((result) => result.id),
    [],
  );
});

test("healthcare marketplace ranking boosts trusted provider fit signals", () => {
  const search = new SearchService();
  const commonDocument = {
    type: "professional" as const,
    verified: true,
    rating: 4.6,
    moderationSafe: true,
    approved: true as const,
    approvalStatus: "approved" as const,
    tags: ["ranked-care"],
  };

  search.indexDocuments([
    {
      ...commonDocument,
      id: "trusted-fit-provider",
      title: "Ranked Care Trusted Nurse",
      facets: {
        trustBadges: ["credential_verified"],
        urgencyTypes: ["same_day", "emergency"],
        deliveryTypes: ["home_visit", "remote"],
        tools: ["wheelchairs"],
        equipment: ["wheelchairs:certified"],
        homeVisits: true,
        remoteConsultations: true,
        emergencyAvailability: true,
        availableNow: true,
        priceRange: { min: 12000, max: 12500, currency: "NGN" },
      },
    },
    {
      ...commonDocument,
      id: "basic-fit-provider",
      title: "Ranked Care Basic Nurse",
      facets: {
        urgencyTypes: ["same_day"],
        deliveryTypes: ["home_visit", "remote"],
        tools: ["wheelchairs"],
        homeVisits: true,
        remoteConsultations: true,
        emergencyAvailability: false,
        priceRange: { min: 12000, max: 18000, currency: "NGN" },
      },
    },
  ]);

  const [trusted, basic] = search.search("ranked-care", {
    type: "professional",
    sameDay: true,
    homeVisit: true,
    remote: true,
    equipment: "wheelchairs",
    priceMax: 13000,
    limit: 2,
  }).results;

  assert.equal(trusted.id, "trusted-fit-provider");
  assert.equal(basic.id, "basic-fit-provider");
  assert.ok(trusted.score > basic.score);
  assert.ok(trusted.score <= 1);
  assert.ok(trusted.rankReasons.includes("credential trust badge"));
  assert.ok(trusted.rankReasons.includes("active availability"));
  assert.ok(trusted.rankReasons.includes("same-day availability"));
  assert.ok(trusted.rankReasons.includes("emergency availability"));
  assert.ok(trusted.rankReasons.includes("equipment match"));
  assert.ok(trusted.rankReasons.includes("price fit"));
  assert.ok(trusted.rankReasons.includes("home visit fit"));
  assert.ok(trusted.rankReasons.includes("remote care fit"));
});

test("unsafe provider profile claims are excluded from moderation-safe search docs", async () => {
  const professionals = new ProfessionalService();
  const professional = await professionals.onboardProfessional(
    "traditional_wellness_practitioner",
    {
      displayName: "Unsafe Claims Profile",
      providerCategories: ["traditional_wellness_practitioner"],
      carePhilosophy: "Secret herb guaranteed cure for every disease.",
    },
  );

  professionals.beginVerificationReview(professional.id);
  professionals.approveProfessional(professional.id);

  const [document] = professionals.listProfessionalSearchDocuments(true);

  assert.equal(document.verified, true);
  assert.equal(document.moderationSafe, false);
  assert.ok(
    (document.facets as any).providerCategories.includes(
      "traditional_wellness_practitioner",
    ),
  );
});

test("slot holds block concurrent consultation booking until confirmed or released", async () => {
  const professionals = new ProfessionalService();
  const professional = await professionals.onboardProfessional(
    "doctor_on_call",
    {
      displayName: "Doctor On Call",
    },
  );
  professionals.beginVerificationReview(professional.id);
  professionals.approveProfessional(professional.id);

  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const slotDay = new Date(
    Date.UTC(
      tomorrow.getUTCFullYear(),
      tomorrow.getUTCMonth(),
      tomorrow.getUTCDate(),
    ),
  );
  professionals.publishAvailability(professional.id, {
    dayOfWeek: slotDay.getUTCDay(),
    startsAt: "09:00",
    endsAt: "11:00",
    modes: ["video"],
    deliveryTypes: ["remote"],
    urgencyTypes: ["same_day"],
    sameDay: true,
  });

  const [slot] = professionals.listAvailabilitySlots(professional.id, {
    from: slotDay.toISOString(),
    to: new Date(slotDay.getTime() + 24 * 60 * 60 * 1000).toISOString(),
    mode: "video",
    deliveryType: "remote",
    urgency: "same_day",
  });
  const consultations = new ConsultationService(professionals);
  const hold = consultations.createSlotHold({
    patientId: "patient-1",
    professionalId: professional.id,
    scheduledFor: slot.startsAt,
    mode: "video",
    deliveryType: "remote",
    urgency: "same_day",
    idempotencyKey: "hold-once",
  });

  assert.equal(hold.status, "held");
  assert.throws(
    () =>
      consultations.createSlotHold({
        patientId: "patient-2",
        professionalId: professional.id,
        scheduledFor: slot.startsAt,
      }),
    /slot is unavailable/i,
  );

  const booking = consultations.bookConsultation({ holdId: hold.id });

  assert.equal(booking.holdId, hold.id);
  assert.equal(booking.deliveryType, "remote");
  assert.equal(booking.urgency, "same_day");
  assert.equal(consultations.listSlotHolds("patient-1")[0].status, "booked");
});

test("credential upload intents remain private and approvals produce trust badges", async () => {
  const verification = new VerificationService();
  const intent = verification.createCredentialUploadIntent({
    ownerId: "provider-1",
    subjectId: "professional-1",
    subjectType: "professional",
    credentialType: "professional_license",
    sha256: "abc123",
    mimeType: "application/pdf",
    filename: "license.pdf",
  });

  assert.equal(intent.document.private, true);
  assert.equal(intent.upload.allowed, true);
  assert.equal(intent.upload.signedUrl.conditions.requireSha256Checksum, true);

  const request = verification.submitVerification({
    subjectType: "professional",
    subjectId: "professional-1",
    submittedBy: "provider-1",
    credentialType: "professional_license",
    documentIds: [intent.document.id],
    // Relative future expiry (within the listExpiring(90) window) so the test
    // does not rot once this calendar date elapses.
    expiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString(),
  });
  verification.updateCredentialDocumentStatus(intent.document.id, {
    scanStatus: "passed",
    moderationStatus: "approved",
  });
  const approved = await verification.approve(
    verification.beginReview(request.id).id,
  );
  const trust = verification.subjectTrust("professional", "professional-1");

  assert.equal(approved.status, "approved");
  assert.equal(approved.trustBadge?.type, "professional_license_verified");
  assert.equal(trust.directoryEligible, true);
  assert.equal(verification.listExpiring(90)[0].id, approved.id);
});

test("healthcare marketplace moderation catches fake credentials and unsafe wellness claims", () => {
  const moderation = new ModerationService();

  const credentialResult = moderation.assessHealthcareMarketplaceProfile(
    "This provider uses a borrowed license for home care.",
  );
  const wellnessResult = moderation.assessHealthcareMarketplaceProfile(
    "Secret herb works for every disease and avoids hospitals.",
  );

  assert.equal(credentialResult.allowed, false);
  assert.equal(credentialResult.case?.type, "credential_review");
  assert.ok(
    credentialResult.signals.some(
      (signal) => signal.code === "fake_credential",
    ),
  );
  assert.equal(wellnessResult.allowed, false);
  assert.equal(
    wellnessResult.reviewOutcome,
    "medical_misinformation_review_required",
  );
});
