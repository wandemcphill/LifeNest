import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EncryptionService } from './encryption.service';

@Injectable()
export class PhiRecordService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  async createRecord(input: {
    userId: string;
    recordType: string;
    data: unknown;
    expiresAt?: Date;
  }) {
    const encrypted = this.encryption.encryptJson(input.data);

    return this.prisma.sensitiveHealthRecord.create({
      data: {
        userId: input.userId,
        recordType: input.recordType as any,
        encryptedData: Buffer.from(JSON.stringify(encrypted), 'utf8'),
        dataKeyId: encrypted.keyId,
        expiresAt: input.expiresAt,
      },
    });
  }

  async readRecord<T = unknown>(recordId: string): Promise<T | undefined> {
    const record = await this.prisma.sensitiveHealthRecord.findUnique({
      where: { id: recordId },
    });
    if (!record) {
      return undefined;
    }

    return this.encryption.decryptJson<T>(
      JSON.parse(record.encryptedData.toString('utf8')),
    );
  }
}
