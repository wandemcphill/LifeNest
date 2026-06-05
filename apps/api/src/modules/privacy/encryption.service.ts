import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

export interface EncryptedPayload {
  keyId: string;
  algorithm: 'aes-256-gcm';
  iv: string;
  tag: string;
  ciphertext: string;
}

@Injectable()
export class EncryptionService {
  private readonly keyId = process.env.ENCRYPTION_KEY_ID ?? 'local-v1';
  private readonly key = this.resolveKey();

  encryptJson(value: unknown): EncryptedPayload {
    return this.encryptString(JSON.stringify(value));
  }

  decryptJson<T = unknown>(payload: EncryptedPayload): T {
    return JSON.parse(this.decryptString(payload)) as T;
  }

  encryptString(value: string): EncryptedPayload {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();

    return {
      keyId: this.keyId,
      algorithm: 'aes-256-gcm',
      iv: iv.toString('base64url'),
      tag: tag.toString('base64url'),
      ciphertext: ciphertext.toString('base64url'),
    };
  }

  decryptString(payload: EncryptedPayload): string {
    if (payload.algorithm !== 'aes-256-gcm') {
      throw new Error(`Unsupported encryption algorithm: ${payload.algorithm}`);
    }

    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.key,
      Buffer.from(payload.iv, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(payload.tag, 'base64url'));

    return Buffer.concat([
      decipher.update(Buffer.from(payload.ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }

  private resolveKey(): Buffer {
    const raw = process.env.ENCRYPTION_KEY;
    if (!raw) {
      return createHash('sha256')
        .update('lifenest-local-encryption-key-change-before-production')
        .digest();
    }

    if (/^[a-f0-9]{64}$/i.test(raw)) {
      return Buffer.from(raw, 'hex');
    }

    const decoded = Buffer.from(raw, 'base64');
    if (decoded.length === 32) {
      return decoded;
    }

    return createHash('sha256').update(raw).digest();
  }
}
