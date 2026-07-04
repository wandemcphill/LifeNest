import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../common/prisma/prisma.service';

export type InventoryMovementKind =
  | 'restock'
  | 'sale'
  | 'dispense'
  | 'adjustment'
  | 'expiry'
  | 'transfer';

interface InventoryItemRecord {
  id: string;
  organizationId: string;
  branchId?: string;
  name: string;
  sku?: string;
  unitPriceNgn: number;
  prescriptionRequired: boolean;
  lowStockThreshold: number;
  expiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryMovement {
  id: string;
  itemId: string;
  organizationId: string;
  kind: InventoryMovementKind;
  quantityDelta: number;
  reference: string;
  balanceAfter: number;
  actorId?: string;
  createdAt: string;
}

export interface InventoryItemView extends InventoryItemRecord {
  onHand: number;
  lowStock: boolean;
}

export interface InventoryAlert {
  itemId: string;
  organizationId: string;
  kind: 'low_stock' | 'expiring' | 'expired';
  itemName: string;
  onHand: number;
  threshold?: number;
  expiresAt?: string;
}

const EXPIRING_WINDOW_DAYS = 30;

/**
 * Inventory modelled as an append-only MOVEMENT LEDGER, not a mutable count.
 * `onHand` is the sum of movement deltas, so concurrent/offline stock edits
 * merge naturally (same philosophy as the wallet ledger). Movements are
 * idempotent per (itemId, reference) for offline-safe replay.
 * In-memory authoritative + best-effort Prisma persistence.
 */
@Injectable()
export class InventoryService {
  private readonly items = new Map<string, InventoryItemRecord>();
  private readonly movements = new Map<string, InventoryMovement[]>();

  constructor(@Optional() private readonly prisma?: PrismaService) {}

  createItem(input: {
    organizationId: string;
    branchId?: string;
    name: string;
    sku?: string;
    unitPriceNgn: number;
    prescriptionRequired?: boolean;
    lowStockThreshold?: number;
    expiresAt?: string;
    initialStock?: number;
  }): InventoryItemView {
    const name = (input.name || '').trim();
    if (!name) {
      throw new BadRequestException('Item name is required.');
    }
    if (!input.organizationId) {
      throw new BadRequestException('An organization is required.');
    }
    const now = new Date().toISOString();
    const item: InventoryItemRecord = {
      id: randomUUID(),
      organizationId: input.organizationId,
      branchId: input.branchId,
      name,
      sku: input.sku,
      unitPriceNgn: Math.max(0, Math.round(input.unitPriceNgn || 0)),
      prescriptionRequired: Boolean(input.prescriptionRequired),
      lowStockThreshold: Math.max(0, input.lowStockThreshold ?? 5),
      expiresAt: input.expiresAt,
      createdAt: now,
      updatedAt: now,
    };
    this.items.set(item.id, item);
    this.movements.set(item.id, []);
    void this.persistItem(item);

    if (input.initialStock && input.initialStock > 0) {
      this.recordMovement(item.id, {
        kind: 'restock',
        quantityDelta: input.initialStock,
        reference: `init:${item.id}`,
      });
    }
    return this.view(item.id);
  }

  recordMovement(
    itemId: string,
    input: {
      kind: InventoryMovementKind;
      quantityDelta: number;
      reference: string;
      actorId?: string;
    },
  ): InventoryMovement {
    const item = this.requireItem(itemId);
    if (!input.reference) {
      throw new BadRequestException('A movement reference (idempotency key) is required.');
    }
    if (!Number.isFinite(input.quantityDelta) || input.quantityDelta === 0) {
      throw new BadRequestException('quantityDelta must be a non-zero number.');
    }

    const list = this.movements.get(itemId) ?? [];
    const existing = list.find((m) => m.reference === input.reference);
    if (existing) {
      return existing; // idempotent replay
    }

    const onHand = this.onHand(itemId);
    const balanceAfter = onHand + input.quantityDelta;
    if (balanceAfter < 0) {
      throw new BadRequestException(
        `Not enough stock: ${onHand} on hand, movement of ${input.quantityDelta} would go negative.`,
      );
    }

    const movement: InventoryMovement = {
      id: randomUUID(),
      itemId,
      organizationId: item.organizationId,
      kind: input.kind,
      quantityDelta: input.quantityDelta,
      reference: input.reference,
      balanceAfter,
      actorId: input.actorId,
      createdAt: new Date().toISOString(),
    };
    this.movements.set(itemId, [...list, movement]);
    item.updatedAt = movement.createdAt;
    void this.persistMovement(movement);
    return movement;
  }

  listItems(organizationId: string): InventoryItemView[] {
    return [...this.items.values()]
      .filter((i) => i.organizationId === organizationId)
      .map((i) => this.view(i.id));
  }

  getAlerts(organizationId: string): InventoryAlert[] {
    const alerts: InventoryAlert[] = [];
    const now = Date.now();
    for (const item of this.items.values()) {
      if (item.organizationId !== organizationId) continue;
      const onHand = this.onHand(item.id);
      if (onHand <= item.lowStockThreshold) {
        alerts.push({
          itemId: item.id,
          organizationId,
          kind: 'low_stock',
          itemName: item.name,
          onHand,
          threshold: item.lowStockThreshold,
        });
      }
      if (item.expiresAt) {
        const exp = new Date(item.expiresAt).getTime();
        if (exp <= now) {
          alerts.push({
            itemId: item.id,
            organizationId,
            kind: 'expired',
            itemName: item.name,
            onHand,
            expiresAt: item.expiresAt,
          });
        } else if (exp - now <= EXPIRING_WINDOW_DAYS * 24 * 60 * 60 * 1000) {
          alerts.push({
            itemId: item.id,
            organizationId,
            kind: 'expiring',
            itemName: item.name,
            onHand,
            expiresAt: item.expiresAt,
          });
        }
      }
    }
    return alerts;
  }

  onHand(itemId: string): number {
    return (this.movements.get(itemId) ?? []).reduce(
      (sum, m) => sum + m.quantityDelta,
      0,
    );
  }

  private view(itemId: string): InventoryItemView {
    const item = this.requireItem(itemId);
    const onHand = this.onHand(itemId);
    return { ...item, onHand, lowStock: onHand <= item.lowStockThreshold };
  }

  private requireItem(itemId: string): InventoryItemRecord {
    const item = this.items.get(itemId);
    if (!item) {
      throw new NotFoundException('Inventory item not found.');
    }
    return item;
  }

  private async persistItem(item: InventoryItemRecord): Promise<void> {
    const db = this.prisma as any;
    if (!db?.inventoryItem?.create) return;
    try {
      await db.inventoryItem.create({
        data: {
          id: item.id,
          organizationId: item.organizationId,
          branchId: item.branchId,
          name: item.name,
          sku: item.sku,
          unitPriceNgn: item.unitPriceNgn,
          prescriptionRequired: item.prescriptionRequired,
          lowStockThreshold: item.lowStockThreshold,
          expiresAt: item.expiresAt ? new Date(item.expiresAt) : null,
        },
      });
    } catch {
      /* best-effort */
    }
  }

  private async persistMovement(m: InventoryMovement): Promise<void> {
    const db = this.prisma as any;
    if (!db?.inventoryMovement?.create) return;
    try {
      await db.inventoryMovement.create({
        data: {
          id: m.id,
          itemId: m.itemId,
          organizationId: m.organizationId,
          kind: m.kind,
          quantityDelta: m.quantityDelta,
          reference: m.reference,
          balanceAfter: m.balanceAfter,
          actorId: m.actorId,
        },
      });
    } catch {
      /* best-effort */
    }
  }
}
