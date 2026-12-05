# Health Vault encrypted persistence

Health Vault entries are encrypted by the API before being written to PostgreSQL. The table stores ciphertext, a key identifier, and an encryption format version. It does not store plaintext report metadata or saved explanation payloads.

## Configure the key

Generate a 32-byte key:

```sh
openssl rand -base64 32
```

Store the output as a secret named `LIFENEST_HEALTH_VAULT_KEY_V1` in the API deployment environment. Set `LIFENEST_HEALTH_VAULT_ACTIVE_KEY_ID=v1`. Never put the key in source control, a client app, logs, or a database row.

If the key is absent or malformed, Health Vault data operations return service unavailable. The service does not fall back to plaintext or volatile in-memory storage. Other LifeNest API modules can continue starting.

## Rotation

The active key identifier selects the key used for new writes. Existing entries retain their `dataKeyId`; keep each old versioned secret available while records encrypted with it remain. Add a new key such as `LIFENEST_HEALTH_VAULT_KEY_V2`, set the active ID to `v2`, and retain `V1` for decryption. A future re-encryption job can migrate old entries before retiring old keys.

## Data and access controls

- Each entry payload is encrypted with AES-256-GCM using a fresh 96-bit nonce and authentication tag.
- Entry queries are scoped to the authenticated owner ID.
- Reads and writes create audit events containing entry type and counts/IDs, not payload content.
- Deletion of saved reels, AI explanations, report metadata, and milestones is owner-scoped, soft-deleted, and audited. The mobile Health Vault exposes these deletion actions only when connected to the authenticated repository.
- Report file bodies and extracted report values are not stored by this feature; report entries are metadata only.
- No sharing endpoint is exposed. Sharing remains unavailable until a separate explicit-consent workflow is implemented; the consent label is not itself a sharing permission.

This is application-layer encryption using deployment-managed keys. It is not a claim of KMS-backed key custody, clinical compliance, or regulatory certification. Before production activation, configure secret management, backups, key rotation/recovery, retention and deletion operations, and integration tests against a disposable PostgreSQL database.
