import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HospitalDirectoryStore,
  type HospitalDirectoryRecord,
  type HospitalRow,
} from '../src/modules/hospital-directory/hospital-directory.core.ts';

// The decorator-free HospitalDirectoryStore is the single source of truth for
// the hospital registration/verification lifecycle. HospitalDirectoryService
// (the NestJS provider) is a thin wrapper that delegates every read/write to
// this store and supplies the Prisma write-through `persist` hook, so the
// behaviour proven here is exactly the behaviour exercised in production.

// A minimal in-memory stand-in for the durable Prisma table. The store calls
// `persist(record)` write-through on every mutation; we mirror that into a Map
// keyed by id to model the `HospitalDirectoryEntry` rows.
function makeDurableTable() {
  const rows = new Map<string, HospitalRow>();
  const persist = (record: HospitalDirectoryRecord) => {
    rows.set(record.id, {
      id: record.id,
      name: record.name,
      address: record.address ?? null,
      services: [...record.services],
      verificationStatus: record.verificationStatus,
      status: record.status,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  };
  return { rows, persist };
}

// ---- registration ----------------------------------------------------------

test('registration: new hospital starts submitted with default services', () => {
  const store = new HospitalDirectoryStore();
  const hospital = store.registerHospital({ name: 'St. Mary General' });

  assert.equal(hospital.name, 'St. Mary General');
  assert.equal(hospital.verificationStatus, 'submitted');
  assert.equal(hospital.status, 'submitted', 'status mirrors verificationStatus');
  assert.ok(hospital.services.length > 0, 'falls back to default services');
  assert.ok(hospital.id.startsWith('hospital_'));
  assert.equal(store.getHospital(hospital.id)?.id, hospital.id);
});

test('registration: caller-supplied services and address are preserved', () => {
  const store = new HospitalDirectoryStore();
  const hospital = store.registerHospital({
    name: 'Custom Clinic',
    address: '12 Marina Rd, Lagos',
    services: ['Dialysis', 'Cardiology'],
  });

  assert.equal(hospital.address, '12 Marina Rd, Lagos');
  assert.deepEqual([...hospital.services], ['Dialysis', 'Cardiology']);
});

// ---- approval --------------------------------------------------------------

test('approval: submitted → in_review → approved is allowed', () => {
  const store = new HospitalDirectoryStore();
  const hospital = store.registerHospital({ name: 'Approve Me' });

  const reviewing = store.beginHospitalReview(hospital.id);
  assert.equal(reviewing.verificationStatus, 'in_review');

  const approved = store.approveHospital(hospital.id);
  assert.equal(approved.verificationStatus, 'approved');
  assert.equal(approved.status, 'approved');
});

test('approval: cannot approve straight from submitted (review gate enforced)', () => {
  const store = new HospitalDirectoryStore();
  const hospital = store.registerHospital({ name: 'No Shortcut' });

  assert.throws(
    () => store.approveHospital(hospital.id),
    /Cannot move hospital verification from submitted to approved/,
  );
  // state is unchanged after the rejected transition
  assert.equal(store.getHospital(hospital.id)?.verificationStatus, 'submitted');
});

// ---- rejection -------------------------------------------------------------

test('rejection: submitted → rejected, and rejected → submitted re-application', () => {
  const store = new HospitalDirectoryStore();
  const hospital = store.registerHospital({ name: 'Reject Me' });

  const rejected = store.rejectHospital(hospital.id);
  assert.equal(rejected.verificationStatus, 'rejected');

  // a rejected hospital may re-apply (rejected → submitted)
  const resubmitted = store.transitionVerification(hospital.id, 'submitted');
  assert.equal(resubmitted.verificationStatus, 'submitted');
});

// ---- suspension ------------------------------------------------------------

test('suspension: approved → suspended, then suspended → in_review reinstatement', () => {
  const store = new HospitalDirectoryStore();
  const hospital = store.registerHospital({ name: 'Suspend Me' });
  store.beginHospitalReview(hospital.id);
  store.approveHospital(hospital.id);

  const suspended = store.suspendHospital(hospital.id);
  assert.equal(suspended.verificationStatus, 'suspended');

  const reinstating = store.beginHospitalReview(hospital.id);
  assert.equal(reinstating.verificationStatus, 'in_review');
});

test('transition: unknown hospital id throws', () => {
  const store = new HospitalDirectoryStore();
  assert.throws(() => store.approveHospital('does-not-exist'), /Hospital not found/);
});

// ---- list filtering --------------------------------------------------------

test('list filtering: status filter returns only matching entries; no filter returns all', () => {
  const store = new HospitalDirectoryStore();
  const a = store.registerHospital({ name: 'Alpha' }); // stays submitted
  const b = store.registerHospital({ name: 'Bravo' });
  const c = store.registerHospital({ name: 'Charlie' });

  // b → approved, c → rejected
  store.beginHospitalReview(b.id);
  store.approveHospital(b.id);
  store.rejectHospital(c.id);

  assert.equal(store.listHospitals().length, 3, 'unfiltered returns everything');

  const submitted = store.listHospitals('submitted');
  assert.deepEqual(submitted.map((h) => h.id), [a.id]);

  const approved = store.listHospitals('approved');
  assert.deepEqual(approved.map((h) => h.id), [b.id]);

  const rejected = store.listHospitals('rejected');
  assert.deepEqual(rejected.map((h) => h.id), [c.id]);

  assert.equal(store.listHospitals('suspended').length, 0);
});

// ---- durable persistence (write-through + hydrate) -------------------------

test('persistence: every mutation is written through to the durable store', () => {
  const { rows, persist } = makeDurableTable();
  const store = new HospitalDirectoryStore({ persist });

  const hospital = store.registerHospital({ name: 'Durable Hosp' });
  assert.equal(rows.get(hospital.id)?.verificationStatus, 'submitted');

  store.beginHospitalReview(hospital.id);
  assert.equal(rows.get(hospital.id)?.verificationStatus, 'in_review');

  store.approveHospital(hospital.id);
  assert.equal(rows.get(hospital.id)?.verificationStatus, 'approved');
});

test('persistence: state survives a restart by hydrating a fresh store from rows', () => {
  const { rows, persist } = makeDurableTable();
  const store = new HospitalDirectoryStore({ persist });

  const a = store.registerHospital({ name: 'Survivor A' });
  store.beginHospitalReview(a.id);
  store.approveHospital(a.id);
  const b = store.registerHospital({ name: 'Survivor B' }); // submitted

  // Simulate a process restart: a brand-new store hydrated from durable rows.
  const rebooted = new HospitalDirectoryStore();
  rebooted.hydrate([...rows.values()]);

  assert.equal(rebooted.getHospital(a.id)?.verificationStatus, 'approved');
  assert.equal(rebooted.getHospital(b.id)?.verificationStatus, 'submitted');
  assert.equal(rebooted.listHospitals('approved').length, 1);
  assert.equal(rebooted.listHospitals().length, 2);

  // The rehydrated state machine still enforces transitions correctly.
  const suspended = rebooted.suspendHospital(a.id);
  assert.equal(suspended.verificationStatus, 'suspended');
});

test('persistence: returned records are immutable snapshots (no shared mutation)', () => {
  const store = new HospitalDirectoryStore();
  const hospital = store.registerHospital({ name: 'Frozen' });

  assert.throws(() => {
    (hospital as { name: string }).name = 'mutated';
  }, TypeError);
  assert.ok(Object.isFrozen(hospital.services));
});
