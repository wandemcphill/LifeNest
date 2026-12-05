import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

export interface EncryptedHealthVaultPayload {
  readonly encryptedData: Buffer;
  readonly dataKeyId: string;
  readonly version: 1;
}

@Injectable()
export class HealthVaultEncryptionService {
  private readonly activeKeyId =
    process.env.LIFENEST_HEALTH_VAULT_ACTIVE_KEY_ID?.trim() || 'v1';

  get isConfigured(): boolean {
    try {
      this.keyFor(this.activeKeyId);
      return true;
    } catch {
      return false;
    }
  }

  encrypt(value: unknown): EncryptedHealthVaultPayload {
    const key = this.keyFor(this.activeKeyId);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const plaintext = Buffer.from(JSON.stringify(value), 'utf8');
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const encryptedData = Buffer.concat([
      Buffer.from('LNV1', 'ascii'),
      iv,
      authTag,
      ciphertext,
    ]);

    return {
      encryptedData,
      dataKeyId: this.activeKeyId,
      version: 1,
    };
  }

  decrypt<T>(
    encryptedData: Uint8Array,
    dataKeyId: string,
    version: number,
  ): T {
    if (version !== 1) {
      throw new ServiceUnavailableException(
        'This Health Vault record uses an unsupported encryption version.',
      );
    }

    const envelope = Buffer.from(encryptedData);
    if (
      envelope.length < 32 ||
      envelope.subarray(0, 4).toString('ascii') !== 'LNV1'
    ) {
      throw new ServiceUnavailableException(
        'This Health Vault record has an invalid encrypted payload.',
      );
    }

    const key = this.keyFor(dataKeyId);
    const iv = envelope.subarray(4, 16);
    const authTag = envelope.subarray(16, 32);
    const ciphertext = envelope.subarray(32);
    try {
      const decipher = createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(authTag);
      const plaintext = Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
      ]);
      return JSON.parse(plaintext.toString('utf8')) as T;
    } catch {
      throw new ServiceUnavailableException(
        'This Health Vault record could not be decrypted with the configured key.',
      );
    }
  }

  private keyFor(keyId: string): Buffer {
    if (!/^[a-zA-Z0-9_-]{1,24}$/.test(keyId)) {
      throw new ServiceUnavailableException(
        'The Health Vault encryption key identifier is invalid.',
      );
    }
    const envName = `LIFENEST_HEALTH_VAULT_KEY_${keyId.toUpperCase()}`;
    const knownKeys: Record<string, string | undefined> = {
      v1: process.env.LIFENEST_HEALTH_VAULT_KEY_V1,
    };
    const encoded = (knownKeys[keyId] ?? process.env[envName])?.trim();
    if (!encoded) {
      throw new ServiceUnavailableException(
        'Health Vault encryption is disabled because its server-side key is not configured.',
      );
    }
    const key = Buffer.from(encoded, 'base64');
    if (key.length !== 32) {
      throw new ServiceUnavailableException(
        `${envName} must contain a base64-encoded 32-byte key.`,
      );
    }
    return key;
  }
}
