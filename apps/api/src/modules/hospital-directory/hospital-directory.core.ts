// Decorator-free hospital directory core: the registration/verification state
// machine plus an in-memory read model with a write-through persistence hook.
// Kept free of NestJS decorators and TS parameter properties so it can be unit
// tested directly under Node's type-stripping test runner.

export type HospitalVerificationState =
  | 'submitted'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'suspended';

export interface HospitalDirectoryRecord {
  readonly id: string;
  readonly name: string;
  readonly address?: string;
  readonly services: ReadonlyArray<string>;
  readonly verificationStatus: HospitalVerificationState;
  readonly status: HospitalVerificationState;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface RegisterHospitalInput {
  readonly name?: string;
  readonly address?: string;
  readonly services?: ReadonlyArray<string>;
}

// A persisted row as returned by the durable store (Prisma). Dates may arrive as
// Date objects or ISO strings depending on the driver/double.
export interface HospitalRow {
  id: string;
  name: string;
  address: string | null;
  services: string[];
  verificationStatus: string;
  status: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export type HospitalPersistHook = (record: HospitalDirectoryRecord) => void;

export const DEFAULT_HOSPITAL_SERVICES: ReadonlyArray<string> = Object.freeze([
  'Caesarian Section',
  'Malaria Treatment',
  'Typhoid Treatment',
  'Ultrasound',
]);

export const HOSPITAL_ALLOWED_TRANSITIONS: Record<
  HospitalVerificationState,
  HospitalVerificationState[]
> = {
  submitted: ['in_review', 'rejected', 'suspended'],
  in_review: ['approved', 'rejected', 'suspended'],
  approved: ['suspended'],
  rejected: ['submitted'],
  suspended: ['in_review', 'rejected'],
};

export function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

export function rowToRecord(row: HospitalRow): HospitalDirectoryRecord {
  return Object.freeze({
    id: row.id,
    name: row.name,
    address: row.address ?? undefined,
    services: Object.freeze([...(row.services ?? [])]),
    verificationStatus: row.verificationStatus as HospitalVerificationState,
    status: row.status as HospitalVerificationState,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  });
}

export class HospitalDirectoryStore {
  private readonly hospitals: Map<string, HospitalDirectoryRecord>;
  private readonly persistHook: HospitalPersistHook | undefined;
  private readonly now: () => Date;

  constructor(options: { persist?: HospitalPersistHook; now?: () => Date } = {}) {
    this.hospitals = new Map<string, HospitalDirectoryRecord>();
    this.persistHook = options.persist;
    this.now = options.now ?? (() => new Date());
  }

  listHospitalServices(): ReadonlyArray<string> {
    return DEFAULT_HOSPITAL_SERVICES;
  }

  // Replace the in-memory read model with rows loaded from the durable store.
  hydrate(rows: ReadonlyArray<HospitalRow>): void {
    this.hospitals.clear();
    for (const row of rows) {
      const record = rowToRecord(row);
      this.hospitals.set(record.id, record);
    }
  }

  registerHospital(input: RegisterHospitalInput = {}): HospitalDirectoryRecord {
    const now = this.now().toISOString();
    const record: HospitalDirectoryRecord = Object.freeze({
      id: this.createId('hospital'),
      name: input.name || 'LifeNest Partner Hospital',
      address: input.address,
      services: Object.freeze([...(input.services || this.listHospitalServices())]),
      verificationStatus: 'submitted' as const,
      status: 'submitted' as const,
      createdAt: now,
      updatedAt: now,
    });

    this.hospitals.set(record.id, record);
    this.emitPersist(record);

    return this.cloneHospital(record);
  }

  beginHospitalReview(hospitalId: string): HospitalDirectoryRecord {
    return this.transitionVerification(hospitalId, 'in_review');
  }

  approveHospital(hospitalId: string): HospitalDirectoryRecord {
    return this.transitionVerification(hospitalId, 'approved');
  }

  rejectHospital(hospitalId: string): HospitalDirectoryRecord {
    return this.transitionVerification(hospitalId, 'rejected');
  }

  suspendHospital(hospitalId: string): HospitalDirectoryRecord {
    return this.transitionVerification(hospitalId, 'suspended');
  }

  listHospitals(
    status?: HospitalVerificationState,
  ): ReadonlyArray<HospitalDirectoryRecord> {
    const hospitals = status
      ? Array.from(this.hospitals.values()).filter(
          (hospital) => hospital.verificationStatus === status,
        )
      : Array.from(this.hospitals.values());

    return Object.freeze(hospitals.map((hospital) => this.cloneHospital(hospital)));
  }

  getHospital(hospitalId: string): HospitalDirectoryRecord | undefined {
    const hospital = this.hospitals.get(hospitalId);
    return hospital ? this.cloneHospital(hospital) : undefined;
  }

  transitionVerification(
    hospitalId: string,
    nextStatus: HospitalVerificationState,
  ): HospitalDirectoryRecord {
    const hospital = this.requireHospital(hospitalId);
    const allowed = HOSPITAL_ALLOWED_TRANSITIONS[hospital.verificationStatus];

    if (allowed.indexOf(nextStatus) < 0) {
      throw new Error(
        `Cannot move hospital verification from ${hospital.verificationStatus} to ${nextStatus}`,
      );
    }

    const updated: HospitalDirectoryRecord = Object.freeze({
      ...hospital,
      verificationStatus: nextStatus,
      status: nextStatus,
      updatedAt: this.now().toISOString(),
    });

    this.hospitals.set(hospitalId, updated);
    this.emitPersist(updated);

    return this.cloneHospital(updated);
  }

  private emitPersist(record: HospitalDirectoryRecord): void {
    if (this.persistHook) {
      this.persistHook(record);
    }
  }

  private requireHospital(hospitalId: string): HospitalDirectoryRecord {
    const hospital = this.hospitals.get(hospitalId);
    if (!hospital) {
      throw new Error('Hospital not found');
    }
    return hospital;
  }

  private cloneHospital(hospital: HospitalDirectoryRecord): HospitalDirectoryRecord {
    return Object.freeze({
      ...hospital,
      services: Object.freeze([...hospital.services]),
    });
  }

  private createId(prefix: string): string {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}
