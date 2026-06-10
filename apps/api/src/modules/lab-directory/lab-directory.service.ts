
export type LabVerificationState =
  | 'submitted'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'suspended';

export interface LabDirectoryRecord {
  readonly id: string;
  readonly name: string;
  readonly address?: string;
  readonly tests: ReadonlyArray<string>;
  readonly verificationStatus: LabVerificationState;
  readonly status: LabVerificationState;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface RegisterLabInput {
  readonly name?: string;
  readonly address?: string;
  readonly tests?: ReadonlyArray<string>;
}

const LAB_ALLOWED_TRANSITIONS: Record<LabVerificationState, LabVerificationState[]> = {
  submitted: ['in_review', 'rejected', 'suspended'],
  in_review: ['approved', 'rejected', 'suspended'],
  approved: ['suspended'],
  rejected: ['submitted'],
  suspended: ['in_review', 'rejected'],
};

export class LabDirectoryService {
  private readonly labs = new Map<string, LabDirectoryRecord>();

  availableTests() {
    return Object.freeze([
      'Blood Test',
      'Pregnancy Scan',
      'MRI',
      'CT Scan',
    ]);
  }

  registerLab(input: RegisterLabInput = {}): LabDirectoryRecord {
    const now = new Date().toISOString();
    const lab = Object.freeze({
      id: this.createId('lab'),
      name: input.name || 'LifeNest Partner Lab',
      address: input.address,
      tests: Object.freeze([...(input.tests || this.availableTests())]),
      verificationStatus: 'submitted' as const,
      status: 'submitted' as const,
      createdAt: now,
      updatedAt: now,
    });

    this.labs.set(lab.id, lab);

    return this.cloneLab(lab);
  }

  beginLabReview(labId: string): LabDirectoryRecord {
    return this.transitionVerification(labId, 'in_review');
  }

  approveLab(labId: string): LabDirectoryRecord {
    return this.transitionVerification(labId, 'approved');
  }

  rejectLab(labId: string): LabDirectoryRecord {
    return this.transitionVerification(labId, 'rejected');
  }

  suspendLab(labId: string): LabDirectoryRecord {
    return this.transitionVerification(labId, 'suspended');
  }

  listLabs(status?: LabVerificationState): ReadonlyArray<LabDirectoryRecord> {
    const labs = status
      ? Array.from(this.labs.values()).filter((lab) => lab.verificationStatus === status)
      : Array.from(this.labs.values());

    return Object.freeze(labs.map((lab) => this.cloneLab(lab)));
  }

  getLab(labId: string): LabDirectoryRecord | undefined {
    const lab = this.labs.get(labId);
    return lab ? this.cloneLab(lab) : undefined;
  }

  requireApprovedLabForTests(
    labId: string,
    tests: ReadonlyArray<string> = [],
  ): LabDirectoryRecord {
    const lab = this.requireLab(labId);
    if (lab.verificationStatus !== 'approved') {
      throw new Error('Lab assignment requires an approved lab directory record');
    }

    const offeredTests = new Set(lab.tests.map((test) => test.toLowerCase()));
    const unsupported = tests.filter(
      (test) => !offeredTests.has(test.toLowerCase()),
    );
    if (unsupported.length > 0) {
      throw new Error('Approved lab does not support every ordered test');
    }

    return this.cloneLab(lab);
  }

  transitionVerification(labId: string, nextStatus: LabVerificationState): LabDirectoryRecord {
    const lab = this.requireLab(labId);
    const allowed = LAB_ALLOWED_TRANSITIONS[lab.verificationStatus];

    if (allowed.indexOf(nextStatus) < 0) {
      throw new Error(`Cannot move lab verification from ${lab.verificationStatus} to ${nextStatus}`);
    }

    const updated = Object.freeze({
      ...lab,
      verificationStatus: nextStatus,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });

    this.labs.set(labId, updated);

    return this.cloneLab(updated);
  }

  private requireLab(labId: string): LabDirectoryRecord {
    const lab = this.labs.get(labId);

    if (!lab) {
      throw new Error('Lab not found');
    }

    return lab;
  }

  private cloneLab(lab: LabDirectoryRecord): LabDirectoryRecord {
    return Object.freeze({
      ...lab,
      tests: Object.freeze([...lab.tests]),
    });
  }

  private createId(prefix: string): string {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}
