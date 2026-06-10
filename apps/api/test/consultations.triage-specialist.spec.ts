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

const { ConsultationService } = require('../src/modules/consultations/consultation.service') as typeof import(
  '../src/modules/consultations/consultation.service'
);
const { ConsultationsController } = require('../src/modules/consultations/consultations.controller') as typeof import(
  '../src/modules/consultations/consultations.controller'
);

test('specialist triage preserves report interpretation escalation context from query state', () => {
  const service = new ConsultationService();
  const controller = new ConsultationsController(service);

  const result = controller.suggestSpecialist(
    {
      symptom: 'Review this child report with a professional',
    },
    {
      source: 'report_interpretation',
      reportId: 'vault/report 7',
    },
  );

  assert.equal(result.symptom, 'Review this child report with a professional');
  assert.equal(result.suggestedSpecialist, 'Pediatrician');
  assert.equal(result.escalation?.mode, 'professional_review');
  assert.equal(result.escalation?.source, 'report_interpretation');
  assert.equal(result.escalation?.reportId, 'vault/report 7');
  assert.match(result.escalation?.nonDiagnosticCopy ?? '', /professional review only/i);
  assert.match(result.escalation?.nonDiagnosticCopy ?? '', /does not diagnose/i);
  assert.doesNotMatch(
    result.escalation?.nonDiagnosticCopy ?? '',
    /\byou have\b|\bdiagnosed with\b|\bshould take\b/i,
  );
});

test('plain specialist triage keeps the legacy symptom-only response shape', () => {
  const service = new ConsultationService();

  const result = service.suggestSpecialist('pregnancy wellness question');

  assert.deepEqual(result, {
    symptom: 'pregnancy wellness question',
    suggestedSpecialist: 'Gynecologist',
  });
});
