import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestBadRequestException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'BadRequestException';
  }
}

class TestNotFoundException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'NotFoundException';
  }
}

const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(..._: unknown[]): void {} error(..._: unknown[]): void {} log(..._: unknown[]): void {} verbose(..._: unknown[]): void {} warn(..._: unknown[]): void {} },
  mixin: <T>(cls: T): T => cls,

  Global: () => () => undefined,
  Inject: () => () => undefined,
  Module: () => () => undefined,
  SetMetadata: () => () => undefined,
  BadRequestException: TestBadRequestException,
  Injectable: () => () => undefined,
  NotFoundException: TestNotFoundException,
  Optional: () => () => undefined,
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

const { ReportInterpretationService } = require('../src/modules/ai/report-interpretation.service') as typeof import(
  '../src/modules/ai/report-interpretation.service'
);

test('report interpretation stays metadata-only and non-diagnostic', () => {
  const reports = new ReportInterpretationService();

  const result = reports.createInterpretation({
    reportId: 'lab-123',
    healthRecordId: 'record-123',
    sourceLabel: 'Routine lipid panel',
    sourceType: 'lab_result',
    consentScope: 'report_interpretation',
    observations: ['I have high cholesterol and should take medication'],
    questions: ['should I start treatment'],
  });

  assert.equal(result.reportId, 'lab-123');
  assert.equal(result.healthRecordId, 'record-123');
  assert.equal(result.sourceLabel, 'Routine lipid panel');
  assert.equal(result.sourceType, 'lab_result');
  assert.equal(result.confidenceDisclosure.context, 'report_interpretation');
  assert.equal(result.confidenceDisclosure.professionalEscalationAvailable, true);
  assert.ok(result.confidenceDisclosure.confidence <= 0.74);
  assert.notEqual(result.confidenceDisclosure.level, 'high');
  assert.match(result.confidenceDisclosure.nonDiagnosticCopy, /not a diagnosis/i);
  assert.match(result.summary, /does not diagnose, prescribe, or decide treatment/i);
  assert.ok(
    result.safetyNotes?.some((note) => /raw report text are not read/i.test(note)),
  );
  assert.ok(
    result.observations.some((observation) =>
      observation.includes('Lab report labels and values need context'),
    ),
  );
  assert.ok(
    result.observations.every((observation) => !/\bshould take\b/i.test(observation)),
  );
  assert.ok(
    result.suggestedQuestions.every((question) => question.endsWith('?')),
  );
  assert.ok(
    result.suggestedQuestions.some(
      (question) => question === 'should I start treatment?',
    ),
  );
  assert.ok(
    result.confidenceDisclosure.reasons?.includes('source_label_provided'),
  );
  assert.ok(
    result.confidenceDisclosure.reasons?.includes('user_questions_provided'),
  );
  assert.match(
    result.confidenceDisclosure.providerDiscoveryRoute ?? '',
    /^\/medical\/search-documents\/search\?source=report_interpretation&reportId=lab-123/,
  );
});

test('confidence disclosure copy remains non-diagnostic', () => {
  const reports = new ReportInterpretationService();

  const result = reports.createInterpretation({
    reportId: 'copy-report',
    sourceLabel: 'CBC metadata',
    sourceType: 'lab_result',
    observations: ['I have fatigue and want to discuss next steps'],
  });
  const copy = result.confidenceDisclosure.nonDiagnosticCopy;

  assert.match(copy, /not a diagnosis/i);
  assert.match(copy, /treatment plan/i);
  assert.match(copy, /urgent-care decision/i);
  assert.doesNotMatch(copy, /\byou have\b|\bdiagnosed with\b|\bshould take\b/i);
  assert.match(
    result.summary,
    /summarizes discussion points only and does not diagnose/i,
  );
  assert.ok(
    result.safetyNotes?.some((note) => /not a diagnosis/i.test(note)),
  );
});

test('confidence remains capped below diagnostic certainty', () => {
  const reports = new ReportInterpretationService();

  const result = reports.createInterpretation({
    reportId: 'confidence-cap-report',
    healthRecordId: 'confidence-cap-record',
    sourceLabel: 'Comprehensive imaging follow-up metadata',
    sourceType: 'imaging',
    consentScope: 'report_interpretation',
    observations: [
      'Follow-up note one',
      'Follow-up note two',
      'Follow-up note three',
      'Follow-up note four',
      'Follow-up note five',
      'Follow-up note six',
      'Follow-up note seven',
      'Follow-up note eight',
    ],
    questions: [
      'What should I ask about timing',
      'What should I ask about symptoms',
      'What should I ask about history',
      'What should I ask about monitoring',
      'What should I ask about follow up',
      'What should I ask about referrals',
      'What should I ask about records',
      'What should I ask about warning signs',
    ],
  });

  assert.equal(result.confidenceDisclosure.confidence, 0.74);
  assert.equal(result.confidenceDisclosure.level, 'moderate');
  assert.notEqual(result.confidenceDisclosure.level, 'high');
  assert.doesNotMatch(result.confidenceDisclosure.label, /^High/i);
});

test('report interpretation rejects raw report payload fields', () => {
  const reports = new ReportInterpretationService();

  assert.throws(
    () =>
      reports.createInterpretation({
        reportId: 'report-with-raw-fields',
        extractedText: 'Hemoglobin values and raw report copy.',
        metadata: {
          diagnosis: 'raw diagnosis copy',
        },
      }),
    (error: unknown) => {
      assert.ok(error instanceof TestBadRequestException);
      assert.match(String((error as Error).message), /metadata only/i);
      assert.match(String((error as Error).message), /extractedText/);
      assert.match(String((error as Error).message), /metadata\.diagnosis/);
      return true;
    },
  );
});

test('provider discovery route and hint stay professional-review oriented', () => {
  const reports = new ReportInterpretationService();

  const result = reports.createInterpretation({
    reportId: 'report one/2',
    sourceLabel: 'CBC metadata',
    sourceType: 'lab_result',
    metadata: {
      district: 'Lagos Mainland',
      latitude: '6.6018',
      longitude: 3.3515,
      radiusKm: '12.34567',
    },
  });
  const hint = result.confidenceDisclosure.providerDiscoveryHint ?? '';
  const route = result.confidenceDisclosure.providerDiscoveryRoute ?? '';

  assert.match(hint, /provider discovery/i);
  assert.match(hint, /approved nearby doctors or hospitals/i);
  assert.match(hint, /professional review/i);
  assert.match(hint, /does not diagnose/i);
  assert.match(route, /^\/medical\/search-documents\/search\?/);
  assert.match(route, /source=report_interpretation/);
  assert.match(route, /reportId=report%20one%2F2/);
  assert.match(route, /district=Lagos%20Mainland/);
  assert.match(route, /lat=6\.6018/);
  assert.match(route, /lng=3\.3515/);
  assert.match(route, /radiusKm=12\.3457/);
  assert.match(
    result.confidenceDisclosure.escalationRoute ?? '',
    /^\/consultations\/triage\/specialist\?/,
  );
  assert.ok(
    result.safetyNotes?.some((note) => /provider discovery/i.test(note)),
  );
});

test('urgent report language forces professional review guidance', () => {
  const reports = new ReportInterpretationService();

  const result = reports.createInterpretation({
    reportId: 'urgent-report',
    sourceLabel: 'Emergency symptom metadata',
    sourceType: 'other',
    observations: ['Chest pain and trouble breathing started suddenly'],
  });

  assert.equal(result.professionalReviewRequested, true);
  assert.ok(
    result.confidenceDisclosure.reasons?.includes('urgent_language_detected_escalate'),
  );
  assert.ok(
    result.safetyNotes?.some((note) => /local emergency services/i.test(note)),
  );
  assert.ok(
    result.safetyNotes?.some((note) => /qualified professional now/i.test(note)),
  );
  assert.match(result.confidenceDisclosure.nonDiagnosticCopy, /not a diagnosis/i);
  assert.match(
    result.confidenceDisclosure.escalationRoute ?? '',
    /source=report_interpretation/,
  );
});
