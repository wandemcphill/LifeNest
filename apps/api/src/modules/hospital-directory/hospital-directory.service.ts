import { Injectable } from '@nestjs/common';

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

const HOSPITAL_ALLOWED_TRANSITIONS: Record<
  HospitalVerificationState,
  HospitalVerificationState[]
> = {
  submitted: ['in_review', 'rejected', 'suspended'],
  in_review: ['approved', 'rejected', 'suspended'],
  approved: ['suspended'],
  rejected: ['submitted'],
  suspended: ['in_review', 'rejected'],
};

@Injectable()
export class HospitalDirectoryService {
  private readonly hospitals = new Map<string, HospitalDirectoryRecord>();

  listHospitalServices() {
    return Object.freeze([
      'Caesarian Section',
      'Malaria Treatment',
      'Typhoid Treatment',
      'Ultrasound',
    ]);
  }

  registerHospital(input: RegisterHospitalInput = {}): HospitalDirectoryRecord {
    const now = new Date().toISOString();
    const hospital = Object.freeze({
      id: this.createId('hospital'),
      name: input.name || 'LifeNest Partner Hospital',
      address: input.address,
      services: Object.freeze([...(input.services || this.listHospitalServices())]),
      verificationStatus: 'submitted' as const,
      status: 'submitted' as const,
      createdAt: now,
      updatedAt: now,
    });

    this.hospitals.set(hospital.id, hospital);

    return this.cloneHospital(hospital);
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

  listHospitals(status?: HospitalVerificationState): ReadonlyArray<HospitalDirectoryRecord> {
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

    const updated = Object.freeze({
      ...hospital,
      verificationStatus: nextStatus,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });

    this.hospitals.set(hospitalId, updated);

    return this.cloneHospital(updated);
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
