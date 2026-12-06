import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

export const CARE_CIRCLE_PERMISSIONS = ['appointments', 'care_coordination', 'care_plan'] as const;
export type CareCirclePermission = typeof CARE_CIRCLE_PERMISSIONS[number];
export type CareCircleTaskStatus = 'open' | 'in_progress' | 'completed' | 'cancelled';

@Injectable()
export class CareCircleService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  async invite(actorId: string, input: { patientId?: string; caregiverId?: string; caregiverEmail?: string; permissions: string[]; expiresAt?: string }) {
    const patientId = input.patientId || actorId;
    const caregiverEmail = input.caregiverEmail?.trim().toLowerCase();
    if ((!input.caregiverId && !caregiverEmail) || (input.caregiverId && caregiverEmail)) {
      throw new BadRequestException('Provide exactly one caregiver member id or email address.');
    }
    const permissions = [...new Set(input.permissions || [])];
    if (!permissions.length || permissions.some((p) => !CARE_CIRCLE_PERMISSIONS.includes(p as CareCirclePermission))) {
      throw new BadRequestException('Choose one or more supported care permissions.');
    }
    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : undefined;
    if (expiresAt && (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date())) {
      throw new BadRequestException('Invitation expiry must be a future date.');
    }
    const [patient, caregiver] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: patientId }, select: { id: true, isMinor: true, guardianId: true } }),
      this.prisma.user.findUnique({
        where: input.caregiverId ? { id: input.caregiverId } : { email: caregiverEmail },
        select: { id: true },
      }),
    ]);
    if (!patient || !caregiver) throw new NotFoundException('Patient or caregiver account was not found.');
    if (caregiver.id === patientId) {
      throw new BadRequestException('A patient cannot invite themselves as their own caregiver.');
    }
    if (patient.isMinor) {
      if (patient.guardianId !== actorId) {
        // Same response as a missing patient so strangers cannot probe dependent accounts.
        throw new NotFoundException('Patient or caregiver account was not found.');
      }
    } else if (patientId !== actorId) {
      throw new NotFoundException('Patient or caregiver account was not found.');
    }
    const existing = await this.prisma.caregiverAccessGrant.findUnique({
      where: { patientId_caregiverId: { patientId, caregiverId: caregiver.id } },
    });
    if (existing?.status === 'active' && (!existing.expiresAt || existing.expiresAt > new Date())) {
      throw new BadRequestException('This caregiver already has active access. Revoke it before creating a new invitation.');
    }
    const grant = await this.prisma.caregiverAccessGrant.upsert({
      where: { patientId_caregiverId: { patientId, caregiverId: caregiver.id } },
      create: { id: randomUUID(), patientId, caregiverId: caregiver.id, invitedById: actorId, permissions, expiresAt },
      update: { status: 'pending', permissions, invitedById: actorId, acceptedAt: null, revokedAt: null, expiresAt },
    });
    await this.audit.logDurable({ actorId, action: 'care_circle.invitation_created', entityType: 'caregiver_access_grant', entityId: grant.id, metadata: { caregiverId: caregiver.id, permissions } });
    return grant;
  }

  async accept(caregiverId: string, grantId: string) {
    const grant = await this.prisma.caregiverAccessGrant.findUnique({ where: { id: grantId } });
    // Unauthorized acceptors get the same NotFound as a missing id (no grant oracle).
    if (!grant || grant.caregiverId !== caregiverId) {
      throw new NotFoundException('Caregiver invitation was not found.');
    }
    if (grant.status !== 'pending' || (grant.expiresAt && grant.expiresAt <= new Date())) {
      throw new BadRequestException('This invitation is no longer available.');
    }
    const updated = await this.prisma.caregiverAccessGrant.update({
      where: { id: grantId }, data: { status: 'active', acceptedAt: new Date(), revokedAt: null },
    });
    await this.audit.logDurable({ actorId: caregiverId, action: 'care_circle.invitation_accepted', entityType: 'caregiver_access_grant', entityId: grantId, metadata: { patientId: grant.patientId, permissions: grant.permissions } });
    return updated;
  }

  async revoke(actorId: string, grantId: string) {
    const grant = await this.prisma.caregiverAccessGrant.findUnique({ where: { id: grantId } });
    if (
      !grant ||
      (grant.patientId !== actorId && grant.caregiverId !== actorId && grant.invitedById !== actorId)
    ) {
      throw new NotFoundException('Caregiver access was not found.');
    }
    if (grant.status === 'revoked') return grant;
    const updated = await this.prisma.caregiverAccessGrant.update({
      where: { id: grantId }, data: { status: 'revoked', revokedAt: new Date() },
    });
    await this.audit.logDurable({ actorId, action: 'care_circle.access_revoked', entityType: 'caregiver_access_grant', entityId: grantId, metadata: { patientId: grant.patientId, caregiverId: grant.caregiverId } });
    return updated;
  }

  async list(actorId: string) {
    return this.prisma.caregiverAccessGrant.findMany({
      where: { OR: [{ patientId: actorId }, { caregiverId: actorId }, { invitedById: actorId }] },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true, patientId: true, caregiverId: true, status: true, permissions: true,
        invitedById: true, acceptedAt: true, revokedAt: true, expiresAt: true, createdAt: true, updatedAt: true,
        patient: { select: { id: true, fullName: true, displayName: true } },
        caregiver: { select: { id: true, fullName: true, displayName: true } },
      },
    });
  }


  async listTasks(actorId: string, patientId = actorId) {
    await this.assertCanCoordinate(actorId, patientId);
    return this.prisma.careCircleTask.findMany({
      where: { patientId },
      orderBy: [{ status: 'asc' }, { dueAt: 'asc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        patientId: true,
        createdById: true,
        title: true,
        description: true,
        status: true,
        dueAt: true,
        completedAt: true,
        createdAt: true,
        updatedAt: true,
        creator: { select: { id: true, displayName: true, fullName: true } },
      },
    });
  }

  async createTask(actorId: string, input: {
    patientId?: string;
    title: string;
    description?: string;
    dueAt?: string;
  }) {
    const patientId = input.patientId || actorId;
    await this.assertCanCoordinate(actorId, patientId);
    const title = this.normalizeTaskText(input.title, 120, 'Task title', true)!;
    const description = this.normalizeTaskText(input.description, 500, 'Task description', false);
    const dueAt = this.parseTaskDate(input.dueAt);
    const task = await this.prisma.careCircleTask.create({
      data: {
        id: randomUUID(),
        patientId,
        createdById: actorId,
        title,
        ...(description ? { description } : {}),
        ...(dueAt ? { dueAt } : {}),
      },
      select: {
        id: true,
        patientId: true,
        createdById: true,
        title: true,
        description: true,
        status: true,
        dueAt: true,
        completedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    await this.audit.logDurable({
      actorId,
      action: 'care_circle.task_created',
      entityType: 'care_circle_task',
      entityId: task.id,
      metadata: { patientId, status: task.status },
    });
    return task;
  }

  async updateTaskStatus(actorId: string, taskId: string, status: string) {
    const allowed = ['open', 'in_progress', 'completed', 'cancelled'];
    if (!allowed.includes(status)) {
      throw new BadRequestException('Choose a valid care-task status.');
    }
    const existing = await this.prisma.careCircleTask.findUnique({ where: { id: taskId } });
    if (!existing) throw new NotFoundException('Care task was not found.');
    try {
      await this.assertCanCoordinate(actorId, existing.patientId);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw new NotFoundException('Care task was not found.');
      }
      throw error;
    }
    const normalizedStatus = status as CareCircleTaskStatus;
    const completedAt = normalizedStatus === 'completed' ? (existing.completedAt || new Date()) : null;
    const task = await this.prisma.careCircleTask.update({
      where: { id: taskId },
      data: { status: normalizedStatus, completedAt },
      select: {
        id: true,
        patientId: true,
        createdById: true,
        title: true,
        description: true,
        status: true,
        dueAt: true,
        completedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    await this.audit.logDurable({
      actorId,
      action: 'care_circle.task_status_updated',
      entityType: 'care_circle_task',
      entityId: task.id,
      metadata: { patientId: task.patientId, status },
    });
    return task;
  }

  private async assertCanCoordinate(actorId: string, patientId: string) {
    const patient = await this.prisma.user.findUnique({
      where: { id: patientId },
      select: { id: true, isMinor: true, guardianId: true },
    });
    if (!patient) throw new NotFoundException('Patient account was not found.');
    if (patientId === actorId || (patient.isMinor && patient.guardianId === actorId)) {
      return;
    }
    try {
      await this.assertPermission(patientId, actorId, 'care_coordination');
    } catch (error) {
      if (error instanceof ForbiddenException) {
        throw new NotFoundException('Patient account was not found.');
      }
      throw error;
    }
  }

  private normalizeTaskText(
    value: string | undefined,
    maxLength: number,
    label: string,
    required: boolean,
  ): string | undefined {
    const text = value?.trim() ?? '';
    if (required && !text) throw new BadRequestException(`${label} is required.`);
    if (text.length > maxLength) {
      throw new BadRequestException(`${label} must be ${maxLength} characters or fewer.`);
    }
    return text || undefined;
  }

  private parseTaskDate(value?: string): Date | undefined {
    if (!value?.trim()) return undefined;
    const parsed = new Date(value);
    if (!Number.isFinite(parsed.getTime())) {
      throw new BadRequestException('Task due date must be a valid date.');
    }
    return parsed;
  }

  async assertAppointmentPermission(patientId: string, actorId: string) {
    const patient = await this.prisma.user.findUnique({
      where: { id: patientId },
      select: { id: true, isMinor: true, guardianId: true },
    });
    if (!patient) throw new NotFoundException('Patient account was not found.');
    if (patientId === actorId || (patient.isMinor && patient.guardianId === actorId)) {
      return;
    }
    try {
      await this.assertPermission(patientId, actorId, 'appointments');
    } catch (error) {
      if (error instanceof ForbiddenException) {
        throw new NotFoundException('Patient account was not found.');
      }
      throw error;
    }
  }

  async listAppointmentPatients(actorId: string) {
    const [actor, dependents, grants] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: actorId },
        select: { id: true, fullName: true, displayName: true },
      }),
      this.prisma.user.findMany({
        where: { guardianId: actorId, isMinor: true },
        select: { id: true, fullName: true, displayName: true },
        orderBy: { fullName: 'asc' },
      }),
      this.prisma.caregiverAccessGrant.findMany({
        where: {
          caregiverId: actorId,
          status: 'active',
          permissions: { has: 'appointments' },
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        select: {
          patient: { select: { id: true, fullName: true, displayName: true } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
    ]);
    if (!actor) throw new NotFoundException('Your LifeNest account was not found.');

    const options = new Map<string, { id: string; displayName: string; relationship: string }>();
    options.set(actor.id, {
      id: actor.id,
      displayName: actor.displayName?.trim() || actor.fullName,
      relationship: 'self',
    });
    for (const dependent of dependents) {
      options.set(dependent.id, {
        id: dependent.id,
        displayName: dependent.displayName?.trim() || dependent.fullName,
        relationship: 'dependent',
      });
    }
    for (const grant of grants) {
      const patient = grant.patient;
      if (!options.has(patient.id)) {
        options.set(patient.id, {
          id: patient.id,
          displayName: patient.displayName?.trim() || patient.fullName,
          relationship: 'caregiver',
        });
      }
    }
    return [...options.values()];
  }

  async assertPermission(patientId: string, caregiverId: string, permission: CareCirclePermission) {
    const grant = await this.prisma.caregiverAccessGrant.findFirst({
      where: { patientId, caregiverId, status: 'active', permissions: { has: permission }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      select: { id: true },
    });
    if (!grant) throw new ForbiddenException('The patient has not granted this caregiver the required permission.');
    return grant;
  }
}
