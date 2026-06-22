import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  HospitalDirectoryRecord,
  HospitalDirectoryStore,
  HospitalRow,
  RegisterHospitalInput,
  HospitalVerificationState,
} from './hospital-directory.core';

// Re-export the core's public types so existing importers (controllers,
// medical-search) keep importing them from the service module unchanged.
export type {
  HospitalVerificationState,
  HospitalDirectoryRecord,
  RegisterHospitalInput,
} from './hospital-directory.core';

/**
 * Hospital directory with durable Prisma persistence.
 *
 * Storage model: Prisma's `HospitalDirectoryEntry` table is the system of
 * record. The decorator-free {@link HospitalDirectoryStore} owns the
 * registration/verification state machine plus a synchronous in-memory read
 * model; this service wires it to Prisma. The read model is hydrated from the
 * table on boot and kept in lock-step on every mutation via the store's
 * write-through `persist` hook. The public read API stays synchronous so the
 * existing discovery / medical-search consumers (and their suites) continue to
 * work unchanged; durability comes from the underlying table, so the directory
 * now survives process restarts and redeploys.
 */
@Injectable()
export class HospitalDirectoryService implements OnModuleInit {
  private readonly logger = new Logger(HospitalDirectoryService.name);
  private readonly pendingWrites = new Set<Promise<unknown>>();
  private readonly store = new HospitalDirectoryStore({
    persist: (record) => this.persist(record),
  });

  constructor(@Optional() private readonly prisma?: PrismaService) {}

  async onModuleInit(): Promise<void> {
    await this.hydrateFromStore();
  }

  /** Reload the in-memory read model from the durable store. */
  async hydrateFromStore(): Promise<void> {
    if (!this.prisma) {
      return;
    }

    try {
      const rows: HospitalRow[] = await this.prisma.hospitalDirectoryEntry.findMany({
        orderBy: { createdAt: 'asc' },
      });
      this.store.hydrate(rows);
    } catch (error) {
      this.logger.error(
        `Failed to hydrate hospital directory from store: ${(error as Error).message}`,
      );
    }
  }

  /** Await all in-flight persistence writes (used in tests and on shutdown). */
  async flushPendingWrites(): Promise<void> {
    await Promise.allSettled(Array.from(this.pendingWrites));
  }

  listHospitalServices() {
    return this.store.listHospitalServices();
  }

  registerHospital(input: RegisterHospitalInput = {}): HospitalDirectoryRecord {
    return this.store.registerHospital(input);
  }

  beginHospitalReview(hospitalId: string): HospitalDirectoryRecord {
    return this.store.beginHospitalReview(hospitalId);
  }

  approveHospital(hospitalId: string): HospitalDirectoryRecord {
    return this.store.approveHospital(hospitalId);
  }

  rejectHospital(hospitalId: string): HospitalDirectoryRecord {
    return this.store.rejectHospital(hospitalId);
  }

  suspendHospital(hospitalId: string): HospitalDirectoryRecord {
    return this.store.suspendHospital(hospitalId);
  }

  listHospitals(
    status?: HospitalVerificationState,
  ): ReadonlyArray<HospitalDirectoryRecord> {
    return this.store.listHospitals(status);
  }

  getHospital(hospitalId: string): HospitalDirectoryRecord | undefined {
    return this.store.getHospital(hospitalId);
  }

  transitionVerification(
    hospitalId: string,
    nextStatus: HospitalVerificationState,
  ): HospitalDirectoryRecord {
    return this.store.transitionVerification(hospitalId, nextStatus);
  }

  // Write-through persistence to the durable store. Failures are logged and do
  // not break the in-memory read path; the promise is tracked so tests and
  // graceful shutdown can await completion via flushPendingWrites().
  private persist(record: HospitalDirectoryRecord): void {
    if (!this.prisma) {
      return;
    }

    const data = {
      name: record.name,
      address: record.address ?? null,
      services: [...record.services],
      verificationStatus: record.verificationStatus,
      status: record.status,
      createdAt: new Date(record.createdAt),
      updatedAt: new Date(record.updatedAt),
    };

    const write = Promise.resolve()
      .then(() =>
        this.prisma!.hospitalDirectoryEntry.upsert({
          where: { id: record.id },
          create: { id: record.id, ...data },
          update: {
            address: data.address,
            services: data.services,
            verificationStatus: data.verificationStatus,
            status: data.status,
            updatedAt: data.updatedAt,
          },
        }),
      )
      .catch((error: unknown) => {
        this.logger.error(
          `Failed to persist hospital ${record.id}: ${(error as Error).message}`,
        );
      })
      .finally(() => {
        this.pendingWrites.delete(write);
      });

    this.pendingWrites.add(write);
  }
}
