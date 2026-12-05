import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { resolveMobileWebReleaseDefines } from './build-mobile-web-release.mjs';
import {
  protectedTransactionFailureDetail,
  protectedTransactionFailureKind,
  protectedTransactionFailureMessage,
  protectedTransactionSignInMessage,
  protectedTransactionUnavailableMessage,
} from '../apps/admin/src/modules/trust/protected-transaction-read-state.ts';
import { verificationRequestsFromPayload } from '../apps/admin/src/modules/verifications/verification-requests.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function source(relativePath) {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

test('protected transaction failures stay empty and name sign-in or unavailable', () => {
  assert.equal(protectedTransactionFailureKind({ status: 401, message: 'nope' }), 'sign-in');
  assert.equal(protectedTransactionFailureKind({ status: 403 }), 'sign-in');
  assert.equal(
    protectedTransactionFailureKind({ message: 'Protected transaction read failed: 500' }),
    'unavailable',
  );
  assert.equal(
    protectedTransactionFailureKind({ message: 'Request failed with status 401' }),
    'sign-in',
  );
  assert.equal(
    protectedTransactionFailureMessage('sign-in'),
    protectedTransactionSignInMessage,
  );
  assert.equal(
    protectedTransactionFailureMessage('unavailable'),
    protectedTransactionUnavailableMessage,
  );
  assert.match(protectedTransactionFailureDetail('unavailable'), /No substitute rows/);
  assert.match(protectedTransactionFailureDetail('sign-in'), /sign-in/i);

  const page = source('apps/admin/src/pages/protected-transactions/index.tsx');
  const monitor = source('apps/admin/src/modules/trust/protected-transaction-monitor.tsx');
  for (const file of [page, monitor]) {
    assert.equal(file.includes('defaultProtectedTransactionMonitorData'), false);
    assert.equal(file.includes('escrow_home_visit_1024'), false);
    assert.equal(file.includes('redacted fallback'), false);
    assert.equal(file.includes('emptyProtectedTransactionMonitorData'), true);
  }
  assert.match(page, /signInRequired: kind === 'sign-in'/);
  assert.match(monitor, /data: emptyProtectedTransactionMonitorData/);
});

test('verification requests drop missing ids and unused professional fixtures', () => {
  const records = verificationRequestsFromPayload({
    requests: [
      { id: 'ver-1', status: 'pending', subjectType: 'professional', subjectId: 'pro-1' },
      { status: 'pending', subjectType: 'pharmacy' },
      { id: '   ', status: 'pending' },
      { id: 'ver-2' },
    ],
  });

  assert.deepEqual(
    records.map((record) => record.id),
    ['ver-1', 'ver-2'],
  );
  assert.equal(records[1].status, 'unknown');
  assert.equal(
    records.some((record) => record.id.startsWith('verification-')),
    false,
  );

  const review = source('apps/admin/src/modules/verifications/verification-review.tsx');
  const normalizer = source('apps/admin/src/modules/verifications/verification-requests.ts');
  assert.equal(review.includes('pendingProfessionals'), false);
  assert.equal(review.includes('verification-${'), false);
  assert.equal(normalizer.includes('verification-${'), false);
  assert.equal(review.includes('Dr. Adaeze'), false);
});

test('release builds require a non-loopback admin console URL define', () => {
  assert.throws(
    () => resolveMobileWebReleaseDefines({}),
    /LIFENEST_ADMIN_CONSOLE_URL is required/,
  );
  assert.throws(
    () => resolveMobileWebReleaseDefines({ LIFENEST_ADMIN_CONSOLE_URL: 'http://localhost:3010' }),
    /loopback/,
  );
  assert.throws(
    () => resolveMobileWebReleaseDefines({ LIFENEST_ADMIN_CONSOLE_URL: 'http://127.0.0.1:3010' }),
    /loopback/,
  );

  const defines = resolveMobileWebReleaseDefines({
    LIFENEST_ADMIN_CONSOLE_URL: 'https://admin.example.test',
    LIFENEST_API_BASE_URL: 'https://api.example.test',
  });
  assert.deepEqual(defines, [
    '--dart-define=LIFENEST_ADMIN_CONSOLE_URL=https://admin.example.test',
    '--dart-define=LIFENEST_API_BASE_URL=https://api.example.test',
  ]);

  const links = source('apps/mobile/lib/features/admin/admin_console_links.dart');
  assert.equal(links.includes('localhost:3010'), false);
  assert.match(links, /defaultValue: ''/);
});
