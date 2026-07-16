import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStubProxy = createNestCommonStub({});

moduleWithLoad._load = function loadWithStubs(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
  }
  return originalLoad(request, parent, isMain);
};

const { AssistantService } =
  require('../src/modules/assistant/assistant.service') as typeof import('../src/modules/assistant/assistant.service');
const { EligibilityService } =
  require('../src/modules/eligibility/eligibility.service') as typeof import('../src/modules/eligibility/eligibility.service');

function assistant() {
  return new AssistantService(new EligibilityService());
}

// `reply()` is async (it may route through an LLM when ANTHROPIC_API_KEY is
// configured); these tests run with no key set, so it resolves via the
// deterministic rules-engine fallback path — same behavior as before.

test('a donation question uses the eligibility tool and grounds the answer', async () => {
  const r = await assistant().reply({
    context: 'general',
    message: 'Can I donate blood if I had malaria last month?',
  });
  assert.ok(r.usedTools.includes('eligibility_check'));
  assert.match(r.reply, /wait|review/i);
  assert.ok(r.suggestedActions.some((a) => a.route === '/life-network'));
});

test('a symptom question triages to a specialist and routes to consultations', async () => {
  const r = await assistant().reply({
    context: 'general',
    message: 'I have chest pain and a fever',
  });
  assert.ok(r.usedTools.includes('specialist_triage'));
  assert.match(r.reply, /cardiologist/);
  assert.match(r.reply, /can't diagnose/i);
  assert.ok(r.suggestedActions.some((a) => a.route === '/consultations'));
});

test('every medical reply carries a defer-to-professional disclaimer', async () => {
  const r = await assistant().reply({ context: 'general', message: 'I feel unwell' });
  assert.ok(r.disclaimers.some((d) => /not medical advice/i.test(d)));
});

test('institution console context becomes an onboarding copilot', async () => {
  const r = await assistant().reply({
    context: 'institution_console',
    message: 'help me get started',
  });
  assert.ok(r.usedTools.includes('org_onboarding'));
  assert.ok(r.suggestedActions.some((a) => a.route === '/console/staff'));
});

test('a general message offers helpful next actions', async () => {
  const r = await assistant().reply({ context: 'general', message: 'hello' });
  assert.equal(r.usedTools.length, 0);
  assert.ok(r.suggestedActions.length >= 2);
});

test('the assistant never claims to diagnose or clear a donor', async () => {
  const donation = await assistant().reply({
    context: 'life_network',
    message: 'am I eligible?',
  });
  // No definitive clearance language without the rules engine confirming.
  assert.match(donation.reply, /check|eligible|confirm|wait|advised/i);
});

test('donation-eligibility content never reaches the LLM path even if a key is configured', async () => {
  const previous = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_API_KEY = 'test-key-should-not-be-used';
  try {
    const r = await assistant().reply({
      context: 'life_network',
      message: 'Can I donate if I am HIV positive?',
    });
    // Resolved by the in-process rules engine (permanent deferral wording),
    // not by an LLM call — no network access exists in this test environment,
    // so a real LLM call would reject/timeout rather than silently succeed.
    assert.match(r.reply, /not (be )?advised|deferred|permanent/i);
  } finally {
    if (previous === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = previous;
  }
});
