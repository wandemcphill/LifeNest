// Institution inventory as an append-only MOVEMENT LEDGER (not a mutable count),
// so concurrent/offline stock edits merge naturally (same philosophy as the
// wallet ledger). `onHand` is derived from the sum of movements.

export const INVENTORY_MOVEMENT_KINDS = [
  'restock',
  'sale',
  'dispense',
  'adjustment',
  'expiry',
  'transfer',
] as const;

export type InventoryMovementKind = (typeof INVENTORY_MOVEMENT_KINDS)[number];

export interface InventoryItem {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId?: string;
  readonly name: string;
  readonly sku?: string;
  readonly unitPriceNgn: number;
  readonly prescriptionRequired: boolean;
  readonly lowStockThreshold: number;
  readonly expiresAt?: string;
  readonly onHand: number; // derived from movements
  readonly lowStock: boolean;
  readonly updatedAt: string;
}

export interface InventoryMovement {
  readonly id: string;
  readonly itemId: string;
  readonly organizationId: string;
  readonly kind: InventoryMovementKind;
  readonly quantityDelta: number; // + restock / - sale|dispense|expiry
  readonly reference: string; // idempotency key (offline-safe replay)
  readonly balanceAfter: number;
  readonly actorId?: string;
  readonly createdAt: string;
}

export interface RecordInventoryMovementInput {
  readonly itemId: string;
  readonly kind: InventoryMovementKind;
  readonly quantityDelta: number;
  readonly reference: string;
}

export interface InventoryAlert {
  readonly itemId: string;
  readonly organizationId: string;
  readonly kind: 'low_stock' | 'expiring' | 'expired';
  readonly itemName: string;
  readonly onHand: number;
  readonly threshold?: number;
  readonly expiresAt?: string;
}
