import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

export interface CreateSupportEscalationInput {
  subject: string;
  category?: string;
  priority?: string;
  requesterId?: string;
  detail?: string;
}

@Injectable()
export class SupportEscalationService {
  constructor(private readonly prisma: PrismaService) {}

  list(status?: string) {
    return this.prisma.supportEscalation.findMany({
      where: status ? { status } : undefined,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 200,
    });
  }

  create(input: CreateSupportEscalationInput) {
    return this.prisma.supportEscalation.create({
      data: {
        subject: input.subject,
        category: input.category ?? 'general',
        priority: input.priority ?? 'normal',
        requesterId: input.requesterId ?? null,
        detail: input.detail ?? null,
        status: 'open',
      },
    });
  }

  async assign(id: string, staffId: string) {
    await this.requireEscalation(id);
    return this.prisma.supportEscalation.update({
      where: { id },
      data: { assignedTo: staffId, status: 'in_progress' },
    });
  }

  async resolve(id: string, resolutionNote?: string) {
    await this.requireEscalation(id);
    return this.prisma.supportEscalation.update({
      where: { id },
      data: {
        status: 'resolved',
        resolutionNote: resolutionNote ?? null,
        resolvedAt: new Date(),
      },
    });
  }

  private async requireEscalation(id: string) {
    const row = await this.prisma.supportEscalation.findUnique({ where: { id } });
    if (!row) {
      throw new NotFoundException('Support escalation not found');
    }
    return row;
  }
}
