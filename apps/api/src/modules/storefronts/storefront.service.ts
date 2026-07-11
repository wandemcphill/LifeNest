import { Inject, Injectable, Optional, type OnModuleInit } from '@nestjs/common';
import { logRuntimeEvent } from '../../common/observability/runtime-logger';
import { CommissionPolicyService } from '../commission-policy/commission-policy.service';
import {
  InMemoryStorefrontDurableStore,
  InsufficientInventoryError,
  type OrderInventoryOp,
  type StorefrontDurableStore,
} from './storefront-durable-store';
import { STOREFRONT_DURABLE_STORE } from './storefront-durable-store.token';

export type StorefrontType = 'pharmacy' | 'hospital' | 'lab' | 'professional' | 'general';

export type StorefrontOrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'processing'
  | 'fulfilled'
  | 'cancelled';

export type ProductApprovalStatus = 'pending' | 'approved' | 'rejected';

export type StorefrontFulfillmentType = 'pickup' | 'delivery';

export type StorefrontLogisticsStatus =
  | 'not_started'
  | 'packing'
  | 'ready_for_pickup'
  | 'in_transit'
  | 'delivered'
  | 'cancelled';

export type RatingTargetType = 'store' | 'product' | 'owner';
export type StorefrontProtectedCheckoutEntityType =
  | 'storefront_order'
  | 'product'
  | 'category'
  | 'platform';
export type StorefrontProtectionMode = 'direct' | 'escrow_optional' | 'escrow_required';
export type StorefrontProtectionPolicyScope = 'platform' | 'category' | 'provider' | 'product';

export interface StorefrontProtectedCheckoutMetadata {
  readonly protectedTransactionId?: string;
  readonly protectedReference?: string;
  readonly paymentReference?: string;
  readonly status?: string;
  readonly protectionMode?: StorefrontProtectionMode;
  readonly protectedCheckoutSelected?: boolean;
  readonly escrowFeeAmount?: number;
  readonly totalPaymentAmount?: number;
  readonly entityType?: StorefrontProtectedCheckoutEntityType;
  readonly entityId?: string;
  readonly policyScope?: StorefrontProtectionPolicyScope;
  readonly policyScopeId?: string;
  readonly context?: Readonly<Record<string, unknown>>;
}

export interface RatingSummary {
  readonly targetType: RatingTargetType;
  readonly targetId: string;
  readonly average: number;
  readonly count: number;
}

export interface StorefrontRecord {
  readonly id: string;
  readonly ownerId: string;
  readonly name: string;
  readonly type: StorefrontType;
  readonly verified: boolean;
  readonly followerCount: number;
  readonly ratingAverage: number;
  readonly ratingCount: number;
  readonly storeRatingAverage: number;
  readonly storeRatingCount: number;
  readonly ownerRatingAverage: number;
  readonly ownerRatingCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface StorefrontProduct {
  readonly id: string;
  readonly storefrontId: string;
  readonly name: string;
  readonly description?: string;
  readonly price: number;
  readonly currency: string;
  readonly stock: number;
  readonly reservedStock: number;
  readonly availableStock: number;
  readonly lowStockThreshold: number;
  readonly lowStock: boolean;
  readonly active: boolean;
  readonly approvalStatus: ProductApprovalStatus;
  readonly approvedForSale: boolean;
  readonly approvalRequestedAt: string;
  readonly approvedAt?: string;
  readonly approvedBy?: string;
  readonly rejectedAt?: string;
  readonly rejectedBy?: string;
  readonly rejectionReason?: string;
  readonly requiresNafdacVerification: boolean;
  readonly aiRecognitionEnabled: boolean;
  readonly ratingAverage: number;
  readonly ratingCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface StorefrontRating {
  readonly id: string;
  readonly targetType: RatingTargetType;
  readonly targetId: string;
  readonly storefrontId: string;
  readonly userId: string;
  readonly score: number;
  readonly comment?: string;
  readonly createdAt: string;
}

export interface StorefrontFollower {
  readonly storefrontId: string;
  readonly userId: string;
  readonly following: boolean;
  readonly followedAt?: string;
  readonly followerCount: number;
}

export interface StorefrontInventorySnapshot {
  readonly productId: string;
  readonly storefrontId: string;
  readonly stock: number;
  readonly reservedStock: number;
  readonly availableStock: number;
  readonly lowStockThreshold: number;
  readonly lowStock: boolean;
  readonly outOfStock: boolean;
  readonly approvalStatus: ProductApprovalStatus;
  readonly approvedForSale: boolean;
}

export interface StorefrontCartItem {
  readonly productId: string;
  readonly name: string;
  readonly quantity: number;
  readonly unitPrice: number;
  readonly lineTotal: number;
}

export interface StorefrontCart {
  readonly id: string;
  readonly storefrontId: string;
  readonly customerId: string;
  readonly items: ReadonlyArray<StorefrontCartItem>;
  readonly subtotalAmount: number;
  readonly currency: string;
  readonly updatedAt: string;
}

export interface StorefrontOrderItem {
  readonly productId: string;
  readonly quantity: number;
  readonly unitPrice: number;
  readonly lineTotal: number;
}

export interface StorefrontLogisticsSnapshot {
  readonly fulfillmentType: StorefrontFulfillmentType;
  readonly status: StorefrontLogisticsStatus;
  readonly deliveryAddress?: string;
  readonly courierName?: string;
  readonly trackingReference?: string;
  readonly logisticsFee: number;
  readonly estimatedDeliveryAt?: string;
  readonly updatedAt: string;
}

export interface StorefrontOrder {
  readonly id: string;
  readonly storefrontId: string;
  readonly customerId: string;
  readonly status: StorefrontOrderStatus;
  readonly items: ReadonlyArray<StorefrontOrderItem>;
  readonly subtotalAmount: number;
  readonly logisticsFee: number;
  readonly totalAmount: number;
  readonly currency: string;
  readonly paymentPurpose: 'order';
  readonly recipientType: 'store';
  readonly inventoryReservationStatus: 'reserved' | 'released' | 'fulfilled';
  readonly logistics: StorefrontLogisticsSnapshot;
  readonly settlement: {
    readonly platformAmount: number;
    readonly merchantAmount: number;
    readonly platformPercentage: number;
    readonly merchantPercentage: number;
  };
  readonly protectedCheckout?: StorefrontProtectedCheckoutMetadata | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateStorefrontInput {
  readonly ownerId?: string;
  readonly name?: string;
  readonly type?: StorefrontType;
  readonly verified?: boolean;
}

export interface AddProductInput {
  readonly storefrontId: string;
  readonly name: string;
  readonly description?: string;
  readonly price: number;
  readonly currency?: string;
  readonly stock?: number;
  readonly lowStockThreshold?: number;
  readonly active?: boolean;
  readonly approvalStatus?: ProductApprovalStatus;
  readonly approvedForSale?: boolean;
  readonly approvedBy?: string;
  readonly rejectionReason?: string;
  readonly requiresNafdacVerification?: boolean;
  readonly aiRecognitionEnabled?: boolean;
}

export interface UpdateProductApprovalInput {
  readonly status: ProductApprovalStatus;
  readonly reviewerId?: string;
  readonly rejectionReason?: string;
}

export interface UpdateInventoryInput {
  readonly stock?: number;
  readonly stockDelta?: number;
  readonly lowStockThreshold?: number;
  readonly active?: boolean;
}

export interface AddCartItemInput {
  readonly storefrontId: string;
  readonly customerId: string;
  readonly productId: string;
  readonly quantity: number;
}

export interface UpdateCartItemInput {
  readonly storefrontId: string;
  readonly customerId: string;
  readonly productId: string;
  readonly quantity: number;
}

export interface CreateOrderInput {
  readonly storefrontId: string;
  readonly customerId: string;
  readonly items: ReadonlyArray<{
    readonly productId: string;
    readonly quantity: number;
  }>;
  readonly currency?: string;
  readonly fulfillmentType?: StorefrontFulfillmentType;
  readonly deliveryAddress?: string;
  readonly logisticsFee?: number;
  readonly paymentPurpose?: 'order' | 'tip';
  readonly recipientType?: 'store' | 'storefront' | 'creator' | 'professional';
  readonly tipAmount?: number;
  readonly protectedCheckout?: StorefrontProtectedCheckoutMetadata | null;
  readonly protectedCheckoutMetadata?: StorefrontProtectedCheckoutMetadata | null;
}

export interface CheckoutCartInput {
  readonly storefrontId: string;
  readonly customerId: string;
  readonly fulfillmentType?: StorefrontFulfillmentType;
  readonly deliveryAddress?: string;
  readonly logisticsFee?: number;
  readonly paymentPurpose?: string;
  readonly recipientType?: string;
  readonly tipAmount?: number;
  readonly protectedCheckout?: StorefrontProtectedCheckoutMetadata | null;
  readonly protectedCheckoutMetadata?: StorefrontProtectedCheckoutMetadata | null;
}

export interface UpdateOrderLogisticsInput {
  readonly fulfillmentType?: StorefrontFulfillmentType;
  readonly status?: StorefrontLogisticsStatus;
  readonly deliveryAddress?: string;
  readonly courierName?: string;
  readonly trackingReference?: string;
  readonly logisticsFee?: number;
  readonly estimatedDeliveryAt?: string;
}

interface RatingBucket {
  readonly targetType: RatingTargetType;
  readonly targetId: string;
  readonly storefrontId: string;
  readonly ratings: StorefrontRating[];
}

type StorefrontFollowers = Map<string, string>;

@Injectable()
export class StorefrontService implements OnModuleInit {
  private readonly storefronts = new Map<string, StorefrontRecord>();
  private readonly products = new Map<string, StorefrontProduct>();
  private readonly followers = new Map<string, StorefrontFollowers>();
  private readonly ratingBuckets = new Map<string, RatingBucket>();
  private readonly carts = new Map<string, StorefrontCart>();
  private readonly orders = new Map<string, StorefrontOrder>();

  /**
   * Durable backing store. The Maps above are a hydrated projection; every
   * mutation write-throughs here and boot reloads from here, making storefront
   * state restart-safe and shareable across API instances. Falls back to a
   * single-instance in-memory store when no durable store is injected.
   */
  private readonly store: StorefrontDurableStore;
  private readonly commissionPolicy: CommissionPolicyService;

  constructor(
    @Optional()
    @Inject(STOREFRONT_DURABLE_STORE)
    store?: StorefrontDurableStore,
    @Optional()
    commissionPolicy?: CommissionPolicyService,
  ) {
    this.store = store ?? new InMemoryStorefrontDurableStore();
    this.commissionPolicy = commissionPolicy ?? new CommissionPolicyService();
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.hydrateFromStore();
    } catch (error) {
      // Never silently swallow: a failed boot hydration is structured-logged so
      // operators see that the in-memory projection started cold. Writes remain
      // DB-authoritative; reads fail closed ("not found") rather than serving
      // stale state, and the next successful hydrate restores the projection.
      this.logPersistenceFailure('storefront.hydration_failed', error);
    }
  }

  /**
   * Load durable state into the in-memory projection. Idempotent: rebuilds the
   * Maps (and the derived rating buckets) from the store snapshot. Safe to call
   * on a fresh instance to model a restart / a second API pod.
   */
  async hydrateFromStore(): Promise<{
    readonly storefronts: number;
    readonly products: number;
    readonly orders: number;
    readonly carts: number;
  }> {
    const snapshot = await this.store.loadSnapshot();

    this.storefronts.clear();
    this.products.clear();
    this.followers.clear();
    this.ratingBuckets.clear();
    this.carts.clear();
    this.orders.clear();

    for (const storefront of snapshot.storefronts) {
      this.storefronts.set(storefront.id, Object.freeze({ ...storefront }));
    }
    for (const product of snapshot.products) {
      this.products.set(product.id, this.withInventoryFields(Object.freeze({ ...product })));
    }
    for (const follower of snapshot.followers) {
      const followers = this.ensureFollowers(follower.storefrontId);
      followers.set(follower.userId, follower.followedAt);
    }
    for (const rating of snapshot.ratings) {
      const key = this.ratingKey(rating.targetType, rating.targetId);
      const bucket =
        this.ratingBuckets.get(key) ??
        Object.freeze({
          targetType: rating.targetType,
          targetId: rating.targetId,
          storefrontId: rating.storefrontId,
          ratings: [] as StorefrontRating[],
        });
      const ratings = [
        ...bucket.ratings.filter((existing) => existing.userId !== rating.userId),
        Object.freeze({ ...rating }),
      ];
      this.ratingBuckets.set(key, Object.freeze({ ...bucket, ratings }));
    }
    for (const cart of snapshot.carts) {
      this.carts.set(cart.id, this.cloneCart(cart));
    }
    for (const order of snapshot.orders) {
      this.orders.set(order.id, this.cloneOrder(order));
    }

    return {
      storefronts: this.storefronts.size,
      products: this.products.size,
      orders: this.orders.size,
      carts: this.carts.size,
    };
  }

  /**
   * No-op retained for backward compatibility. Every storefront write is now
   * awaited inline at its call site (there are no fire-and-forget writes left),
   * so there is nothing in flight to flush.
   */
  async flushPersistence(): Promise<void> {
    /* all writes are awaited inline */
  }

  private logPersistenceFailure(
    event: string,
    error: unknown,
    metadata?: Record<string, unknown>,
  ): void {
    logRuntimeEvent({
      level: 'error',
      service: 'storefronts',
      event,
      message: 'Storefront durable persistence failed',
      error,
      metadata,
    });
  }

  private cacheProduct(product: StorefrontProduct): StorefrontProduct {
    const stored = this.withInventoryFields(product);
    this.products.set(stored.id, stored);
    return stored;
  }

  private refreshProductsCache(products: ReadonlyArray<StorefrontProduct>): void {
    for (const product of products) {
      this.products.set(product.id, this.withInventoryFields(product));
    }
  }

  // Every persist helper below writes to the durable store FIRST and only
  // updates the in-memory projection on success (persist-then-cache). A failed
  // write propagates to the caller and never leaves a phantom in the cache —
  // fail closed. There are no best-effort / tracked / fire-and-forget writes.
  private async persistProductDurable(product: StorefrontProduct): Promise<StorefrontProduct> {
    const normalized = this.withInventoryFields(product);
    await this.store.upsertProduct(normalized);
    this.products.set(normalized.id, normalized);
    return normalized;
  }

  private async persistOrderRow(order: StorefrontOrder): Promise<StorefrontOrder> {
    await this.store.upsertOrder(order);
    this.orders.set(order.id, order);
    return order;
  }

  private async persistCart(cart: StorefrontCart): Promise<StorefrontCart> {
    await this.store.upsertCart(cart);
    this.carts.set(cart.id, cart);
    return cart;
  }

  private async persistStorefrontDurable(
    storefront: StorefrontRecord,
  ): Promise<StorefrontRecord> {
    const stored = Object.freeze({ ...storefront });
    await this.store.upsertStorefront(stored);
    this.storefronts.set(stored.id, stored);
    return stored;
  }

  private async persistFollower(
    storefrontId: string,
    userId: string,
    followedAt: string,
  ): Promise<void> {
    await this.store.putFollower(storefrontId, userId, followedAt);
  }

  private async persistUnfollow(storefrontId: string, userId: string): Promise<void> {
    await this.store.removeFollower(storefrontId, userId);
  }

  private async persistRating(rating: StorefrontRating): Promise<void> {
    await this.store.upsertRating(rating);
  }

  async createStorefront(input: CreateStorefrontInput = {}) {
    const now = new Date().toISOString();
    const storefront = Object.freeze({
      id: this.createId('storefront'),
      ownerId: input.ownerId || 'owner:demo',
      name: input.name || 'LifeNest Pharmacy',
      type: input.type || 'pharmacy',
      verified: input.verified === true,
      followerCount: 0,
      ratingAverage: 0,
      ratingCount: 0,
      storeRatingAverage: 0,
      storeRatingCount: 0,
      ownerRatingAverage: 0,
      ownerRatingCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    await this.persistStorefrontDurable(storefront);
    this.followers.set(storefront.id, new Map<string, string>());
    this.ensureRatingBucket('store', storefront.id, storefront.id);
    this.ensureRatingBucket('owner', storefront.ownerId, storefront.id);

    return Object.freeze({
      storefrontCreated: true,
      storefrontType: storefront.type,
      ...this.cloneStorefront(storefront),
    });
  }

  listStorefronts(ownerId?: string): ReadonlyArray<StorefrontRecord> {
    const all = Array.from(this.storefronts.values());
    const filtered = ownerId ? all.filter((s) => s.ownerId === ownerId) : all;
    return Object.freeze(filtered.map((storefront) => this.cloneStorefront(storefront)));
  }

  getStorefront(storefrontId: string): StorefrontRecord {
    return this.cloneStorefront(this.requireStorefront(storefrontId));
  }

  async uploadMedicineProduct(input: Partial<AddProductInput> = {}) {
    const storefrontId = input.storefrontId || (await this.ensureDefaultStorefront()).id;

    return this.addProduct({
      storefrontId,
      name: input.name || 'Medicine product',
      description: input.description,
      price: input.price || 0,
      currency: input.currency || 'NGN',
      stock: input.stock,
      lowStockThreshold: input.lowStockThreshold,
      requiresNafdacVerification: true,
      aiRecognitionEnabled: true,
      approvalStatus: input.approvalStatus || 'pending',
      approvedBy: input.approvedBy,
      rejectionReason: input.rejectionReason,
    });
  }

  async addProduct(input: AddProductInput): Promise<StorefrontProduct> {
    this.requireStorefront(input.storefrontId);
    this.assertNonNegativeAmount(input.price, 'Product price');
    this.assertNonNegativeInteger(input.stock === undefined ? 0 : input.stock, 'Product stock');

    const now = new Date().toISOString();
    const requiresNafdacVerification = input.requiresNafdacVerification === true;
    const approvalStatus = this.resolveInitialApprovalStatus(input, requiresNafdacVerification);
    const stock = input.stock === undefined ? 0 : input.stock;
    const lowStockThreshold = input.lowStockThreshold === undefined ? 5 : input.lowStockThreshold;

    this.assertNonNegativeInteger(lowStockThreshold, 'Low stock threshold');

    const product = Object.freeze({
      id: this.createId('product'),
      storefrontId: input.storefrontId,
      name: input.name,
      description: input.description,
      price: this.roundMoney(input.price),
      currency: input.currency || 'NGN',
      stock,
      reservedStock: 0,
      availableStock: stock,
      lowStockThreshold,
      lowStock: stock <= lowStockThreshold,
      active: input.active !== false,
      approvalStatus,
      approvedForSale: approvalStatus === 'approved',
      approvalRequestedAt: now,
      approvedAt: approvalStatus === 'approved' ? now : undefined,
      approvedBy: approvalStatus === 'approved' ? input.approvedBy || 'system' : undefined,
      rejectedAt: approvalStatus === 'rejected' ? now : undefined,
      rejectedBy: approvalStatus === 'rejected' ? input.approvedBy || 'system' : undefined,
      rejectionReason: approvalStatus === 'rejected' ? input.rejectionReason : undefined,
      requiresNafdacVerification,
      aiRecognitionEnabled: input.aiRecognitionEnabled === true,
      ratingAverage: 0,
      ratingCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    const stored = await this.persistProductDurable(product);
    this.ensureRatingBucket('product', stored.id, stored.storefrontId);

    return this.cloneProduct(stored);
  }

  // The product-detail route only carries a productId (no storefrontId), so
  // this resolves a single product independent of its owning storefront.
  getProduct(productId: string): StorefrontProduct {
    const product = this.products.get(productId);
    if (!product) {
      throw new Error('Storefront product not found');
    }
    return this.cloneProduct(product);
  }

  listCatalog(
    storefrontId: string,
    options: { readonly includeUnapproved?: boolean; readonly includeInactive?: boolean } = {},
  ): ReadonlyArray<StorefrontProduct> {
    this.requireStorefront(storefrontId);

    const catalog = Array.from(this.products.values()).filter((product) => {
      if (product.storefrontId !== storefrontId) {
        return false;
      }

      if (!options.includeInactive && !product.active) {
        return false;
      }

      if (!options.includeUnapproved && !product.approvedForSale) {
        return false;
      }

      return true;
    });

    return Object.freeze(catalog.map((product) => this.cloneProduct(product)));
  }

  async updateProductApproval(
    storefrontId: string,
    productId: string,
    input: UpdateProductApprovalInput,
  ): Promise<StorefrontProduct> {
    this.requireStorefront(storefrontId);
    const product = this.requireProductRecord(storefrontId, productId);
    const status = this.assertProductApprovalStatus(input.status);
    const now = new Date().toISOString();
    const reviewerId = input.reviewerId || 'system';
    const updated = Object.freeze({
      ...product,
      approvalStatus: status,
      approvedForSale: status === 'approved',
      approvedAt: status === 'approved' ? now : undefined,
      approvedBy: status === 'approved' ? reviewerId : undefined,
      rejectedAt: status === 'rejected' ? now : undefined,
      rejectedBy: status === 'rejected' ? reviewerId : undefined,
      rejectionReason: status === 'rejected' ? input.rejectionReason || 'Not approved for sale' : undefined,
      updatedAt: now,
    });

    const stored = await this.persistProductDurable(updated);

    return this.cloneProduct(stored);
  }

  async updateInventory(
    storefrontId: string,
    productId: string,
    input: UpdateInventoryInput,
  ): Promise<StorefrontInventorySnapshot> {
    this.requireStorefront(storefrontId);
    const product = this.requireProductRecord(storefrontId, productId);
    const nextStock =
      input.stock !== undefined ? input.stock : product.stock + (input.stockDelta || 0);
    const nextThreshold =
      input.lowStockThreshold === undefined ? product.lowStockThreshold : input.lowStockThreshold;

    this.assertNonNegativeInteger(nextStock, 'Product stock');
    this.assertNonNegativeInteger(nextThreshold, 'Low stock threshold');

    if (nextStock < product.reservedStock) {
      throw new Error('Product stock cannot be lower than reserved inventory');
    }

    // Persist metadata (threshold/active) durably first; this never touches the
    // authoritative stock columns.
    const metaProduct = this.withInventoryFields({
      ...product,
      lowStockThreshold: nextThreshold,
      active: input.active === undefined ? product.active : input.active,
      updatedAt: new Date().toISOString(),
    });
    let stored = await this.persistProductDurable(metaProduct);

    // Apply the on-hand stock change through the DB-authoritative path so it
    // cannot race with concurrent reservations.
    if (nextStock !== product.stock) {
      const updatedRow = await this.store.setProductStock(productId, nextStock);
      stored = this.cacheProduct({
        ...metaProduct,
        stock: updatedRow.stock,
        reservedStock: updatedRow.reservedStock,
        availableStock: updatedRow.availableStock,
        updatedAt: updatedRow.updatedAt,
      });
    }

    return this.inventorySnapshot(stored);
  }

  listInventory(storefrontId: string): ReadonlyArray<StorefrontInventorySnapshot> {
    this.requireStorefront(storefrontId);

    return Object.freeze(
      Array.from(this.products.values())
        .filter((product) => product.storefrontId === storefrontId)
        .map((product) => this.inventorySnapshot(product)),
    );
  }

  async followStorefront(storefrontId: string, userId: string): Promise<StorefrontFollower> {
    const storefront = this.requireStorefront(storefrontId);
    this.assertRequiredString(userId, 'Follower user id');

    const followers = this.ensureFollowers(storefrontId);
    const followedAt = followers.get(userId) || new Date().toISOString();

    followers.set(userId, followedAt);
    await this.persistFollower(storefrontId, userId, followedAt);
    await this.persistStorefrontDurable({
      ...storefront,
      followerCount: followers.size,
      updatedAt: new Date().toISOString(),
    });

    return Object.freeze({
      storefrontId,
      userId,
      following: true,
      followedAt,
      followerCount: followers.size,
    });
  }

  async unfollowStorefront(storefrontId: string, userId: string): Promise<StorefrontFollower> {
    const storefront = this.requireStorefront(storefrontId);
    this.assertRequiredString(userId, 'Follower user id');

    const followers = this.ensureFollowers(storefrontId);

    followers.delete(userId);
    await this.persistUnfollow(storefrontId, userId);
    await this.persistStorefrontDurable({
      ...storefront,
      followerCount: followers.size,
      updatedAt: new Date().toISOString(),
    });

    return Object.freeze({
      storefrontId,
      userId,
      following: false,
      followerCount: followers.size,
    });
  }

  listFollowers(storefrontId: string): ReadonlyArray<StorefrontFollower> {
    this.requireStorefront(storefrontId);
    const followers = this.ensureFollowers(storefrontId);

    return Object.freeze(
      Array.from(followers.entries()).map(([userId, followedAt]) =>
        Object.freeze({
          storefrontId,
          userId,
          following: true,
          followedAt,
          followerCount: followers.size,
        }),
      ),
    );
  }

  async rateStorefront(
    storefrontId: string,
    userId: string,
    score: number,
    comment?: string,
  ): Promise<StorefrontRating> {
    this.requireStorefront(storefrontId);

    return this.rateTarget('store', storefrontId, storefrontId, userId, score, comment);
  }

  async rateProduct(
    storefrontId: string,
    productId: string,
    userId: string,
    score: number,
    comment?: string,
  ): Promise<StorefrontRating> {
    this.requireProductRecord(storefrontId, productId);

    return this.rateTarget('product', productId, storefrontId, userId, score, comment);
  }

  async rateOwner(
    storefrontId: string,
    userId: string,
    score: number,
    comment?: string,
  ): Promise<StorefrontRating> {
    const storefront = this.requireStorefront(storefrontId);

    return this.rateTarget('owner', storefront.ownerId, storefrontId, userId, score, comment);
  }

  getRatingSummary(storefrontId: string) {
    const storefront = this.requireStorefront(storefrontId);
    const productSummaries = Array.from(this.products.values())
      .filter((product) => product.storefrontId === storefrontId)
      .map((product) => this.summarizeRatings('product', product.id, storefrontId));

    return Object.freeze({
      store: this.summarizeRatings('store', storefrontId, storefrontId),
      owner: this.summarizeRatings('owner', storefront.ownerId, storefrontId),
      products: Object.freeze(productSummaries),
    });
  }

  getCart(storefrontId: string, customerId: string): StorefrontCart {
    this.requireStorefront(storefrontId);
    this.assertRequiredString(customerId, 'Cart customer id');

    return this.cloneCart(this.ensureCart(storefrontId, customerId));
  }

  async addCartItem(input: AddCartItemInput): Promise<StorefrontCart> {
    this.requireStorefront(input.storefrontId);
    this.assertPositiveInteger(input.quantity, 'Cart item quantity');

    const product = this.requireSellableProduct(input.storefrontId, input.productId);
    const currentCart = this.ensureCart(input.storefrontId, input.customerId);
    const existingItem = currentCart.items.find((item) => item.productId === input.productId);
    const nextQuantity = (existingItem?.quantity || 0) + input.quantity;

    this.assertAvailableStock(product, nextQuantity);

    const nextItems = this.upsertCartItem(currentCart.items, product, nextQuantity);
    const updated = this.buildCart(input.storefrontId, input.customerId, nextItems);

    await this.persistCart(updated);

    return this.cloneCart(updated);
  }

  async updateCartItem(input: UpdateCartItemInput): Promise<StorefrontCart> {
    this.requireStorefront(input.storefrontId);
    this.assertNonNegativeInteger(input.quantity, 'Cart item quantity');

    const currentCart = this.ensureCart(input.storefrontId, input.customerId);

    if (input.quantity === 0) {
      // ISSUE 4: item removal must be persisted like every other cart mutation.
      const nextItems = currentCart.items.filter((item) => item.productId !== input.productId);
      const updated = this.buildCart(input.storefrontId, input.customerId, nextItems);

      await this.persistCart(updated);

      return this.cloneCart(updated);
    }

    const product = this.requireSellableProduct(input.storefrontId, input.productId);

    this.assertAvailableStock(product, input.quantity);

    const nextItems = this.upsertCartItem(currentCart.items, product, input.quantity);
    const updated = this.buildCart(input.storefrontId, input.customerId, nextItems);

    await this.persistCart(updated);

    return this.cloneCart(updated);
  }

  async clearCart(storefrontId: string, customerId: string): Promise<StorefrontCart> {
    this.requireStorefront(storefrontId);
    this.assertRequiredString(customerId, 'Cart customer id');

    const empty = this.buildCart(storefrontId, customerId, []);

    await this.persistCart(empty);

    return this.cloneCart(empty);
  }

  async createOrder(input: CreateOrderInput): Promise<StorefrontOrder> {
    this.requireStorefront(input.storefrontId);
    this.assertNoStorefrontPaymentSemantics(input);

    if (!input.items || input.items.length === 0) {
      throw new Error('Storefront order requires at least one item');
    }

    const currency = input.currency || 'NGN';
    const items = input.items.map((item) => {
      const product = this.requireSellableProduct(input.storefrontId, item.productId);

      this.assertPositiveInteger(item.quantity, 'Order item quantity');

      if (product.currency !== currency) {
        throw new Error('Order items must use the same currency');
      }

      return Object.freeze({
        productId: product.id,
        quantity: item.quantity,
        unitPrice: product.price,
        lineTotal: this.roundMoney(product.price * item.quantity),
      });
    });

    const subtotalAmount = this.roundMoney(items.reduce((sum, item) => sum + item.lineTotal, 0));
    const logisticsFee = this.roundMoney(input.logisticsFee || 0);

    this.assertNonNegativeAmount(logisticsFee, 'Logistics fee');

    const totalAmount = this.roundMoney(subtotalAmount + logisticsFee);
    const now = new Date().toISOString();
    const orderId = this.createId('order');
    const order = Object.freeze({
      id: orderId,
      storefrontId: input.storefrontId,
      customerId: input.customerId,
      status: 'pending_payment' as const,
      items: Object.freeze(items.map((item) => Object.freeze({ ...item }))),
      subtotalAmount,
      logisticsFee,
      totalAmount,
      currency,
      paymentPurpose: 'order' as const,
      recipientType: 'store' as const,
      inventoryReservationStatus: 'reserved' as const,
      logistics: this.buildLogisticsSnapshot({
        fulfillmentType: input.fulfillmentType,
        deliveryAddress: input.deliveryAddress,
        logisticsFee,
      }),
      settlement: this.calculateSettlement(totalAmount),
      protectedCheckout: this.resolveProtectedCheckoutMetadata(input, orderId),
      createdAt: now,
      updatedAt: now,
    });

    // DB-AUTHORITATIVE, ATOMIC reservation: validate + decrement available
    // stock and persist the order in one transaction. Throws
    // InsufficientInventoryError (rolling back) if any line cannot be
    // satisfied, so two concurrent reservations for the last unit cannot both
    // succeed — across instances. No cache-based pre-check gates this.
    const { order: persisted, products } = await this.store.reserveAndCreateOrder(order);
    this.refreshProductsCache(products);
    this.orders.set(persisted.id, persisted);

    return this.cloneOrder(persisted);
  }

  async createOrderFromCart(input: CheckoutCartInput): Promise<StorefrontOrder> {
    this.assertNoStorefrontPaymentSemantics(input);

    const cart = this.ensureCart(input.storefrontId, input.customerId);

    if (cart.items.length === 0) {
      throw new Error('Cart has no items to checkout');
    }

    const order = await this.createOrder({
      storefrontId: input.storefrontId,
      customerId: input.customerId,
      items: cart.items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
      })),
      currency: cart.currency,
      fulfillmentType: input.fulfillmentType,
      deliveryAddress: input.deliveryAddress,
      logisticsFee: input.logisticsFee,
      protectedCheckoutMetadata: this.inputProtectedCheckoutMetadata(input),
    });

    await this.clearCart(input.storefrontId, input.customerId);

    return order;
  }

  async updateOrderStatus(orderId: string, status: StorefrontOrderStatus): Promise<StorefrontOrder> {
    const order = this.orders.get(orderId);

    if (!order) {
      throw new Error('Storefront order not found');
    }

    const nextStatus = this.assertOrderStatus(status);
    const transition = this.resolveInventoryTransition(order, nextStatus);
    const logisticsStatus = this.logisticsStatusForOrderStatus(order.logistics.status, nextStatus);
    const updated = Object.freeze({
      ...order,
      status: nextStatus,
      inventoryReservationStatus: transition.status,
      logistics: Object.freeze({
        ...order.logistics,
        status: logisticsStatus,
        updatedAt: new Date().toISOString(),
      }),
      updatedAt: new Date().toISOString(),
    });

    // Apply the inventory side effect and persist the order atomically.
    const { products } = await this.store.transitionOrder(updated, transition.op);
    this.refreshProductsCache(products);
    this.orders.set(updated.id, updated);

    return this.cloneOrder(updated);
  }

  async updateOrderLogistics(orderId: string, input: UpdateOrderLogisticsInput): Promise<StorefrontOrder> {
    const order = this.orders.get(orderId);

    if (!order) {
      throw new Error('Storefront order not found');
    }

    const logisticsFee =
      input.logisticsFee === undefined ? order.logistics.logisticsFee : input.logisticsFee;

    this.assertNonNegativeAmount(logisticsFee, 'Logistics fee');

    const updated = Object.freeze({
      ...order,
      logisticsFee,
      totalAmount: this.roundMoney(order.subtotalAmount + logisticsFee),
      logistics: Object.freeze({
        fulfillmentType: input.fulfillmentType || order.logistics.fulfillmentType,
        status: input.status || order.logistics.status,
        deliveryAddress:
          input.deliveryAddress === undefined
            ? order.logistics.deliveryAddress
            : input.deliveryAddress,
        courierName: input.courierName === undefined ? order.logistics.courierName : input.courierName,
        trackingReference:
          input.trackingReference === undefined
            ? order.logistics.trackingReference
            : input.trackingReference,
        logisticsFee,
        estimatedDeliveryAt:
          input.estimatedDeliveryAt === undefined
            ? order.logistics.estimatedDeliveryAt
            : input.estimatedDeliveryAt,
        updatedAt: new Date().toISOString(),
      }),
      settlement: this.calculateSettlement(this.roundMoney(order.subtotalAmount + logisticsFee)),
      updatedAt: new Date().toISOString(),
    });

    await this.persistOrderRow(updated);

    return this.cloneOrder(updated);
  }

  listOrders(storefrontId?: string): ReadonlyArray<StorefrontOrder> {
    const orders = storefrontId
      ? Array.from(this.orders.values()).filter((order) => order.storefrontId === storefrontId)
      : Array.from(this.orders.values());

    return Object.freeze(orders.map((order) => this.cloneOrder(order)));
  }

  // The order-status/logistics routes only carry an orderId; this resolves the
  // owning storefront so the controller can authorize the caller before mutating.
  getOrder(orderId: string): StorefrontOrder {
    const order = this.orders.get(orderId);
    if (!order) {
      throw new Error('Storefront order not found');
    }
    return this.cloneOrder(order);
  }

  async attachProtectedCheckoutMetadata(
    orderId: string,
    metadata: StorefrontProtectedCheckoutMetadata | null,
  ): Promise<StorefrontOrder> {
    const order = this.orders.get(orderId);

    if (!order) {
      throw new Error('Storefront order not found');
    }

    const updated = Object.freeze({
      ...order,
      protectedCheckout: this.cloneProtectedCheckoutMetadata(metadata, order.id),
      updatedAt: new Date().toISOString(),
    });

    await this.persistOrderRow(updated);

    return this.cloneOrder(updated);
  }

  canReceiveTips(): false {
    return false;
  }

  assertStoreCanReceiveTip(): never {
    throw new Error('Stores cannot receive tips; use storefront orders instead');
  }

  tipStorefront(): never {
    return this.assertStoreCanReceiveTip();
  }

  private async rateTarget(
    targetType: RatingTargetType,
    targetId: string,
    storefrontId: string,
    userId: string,
    score: number,
    comment?: string,
  ): Promise<StorefrontRating> {
    this.assertRequiredString(userId, 'Rating user id');

    if (!Number.isFinite(score) || score < 1 || score > 5) {
      throw new Error('Storefront rating must be between 1 and 5');
    }

    const key = this.ratingKey(targetType, targetId);
    const bucket = this.ensureRatingBucket(targetType, targetId, storefrontId);
    const withoutPrevious = bucket.ratings.filter((rating) => rating.userId !== userId);
    const rating = Object.freeze({
      id: this.createId('rating'),
      targetType,
      targetId,
      storefrontId,
      userId,
      score: this.roundMoney(score),
      comment,
      createdAt: new Date().toISOString(),
    });
    const ratings = [...withoutPrevious, rating];

    this.ratingBuckets.set(key, Object.freeze({ ...bucket, ratings }));
    await this.persistRating(rating);
    await this.applyRatingSummary(targetType, targetId, storefrontId);

    return this.cloneRating(rating);
  }

  private async applyRatingSummary(
    targetType: RatingTargetType,
    targetId: string,
    storefrontId: string,
  ): Promise<void> {
    const summary = this.summarizeRatings(targetType, targetId, storefrontId);

    if (targetType === 'store') {
      const storefront = this.requireStorefront(storefrontId);

      await this.persistStorefrontDurable({
        ...storefront,
        ratingAverage: summary.average,
        ratingCount: summary.count,
        storeRatingAverage: summary.average,
        storeRatingCount: summary.count,
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    if (targetType === 'owner') {
      const storefront = this.requireStorefront(storefrontId);

      await this.persistStorefrontDurable({
        ...storefront,
        ownerRatingAverage: summary.average,
        ownerRatingCount: summary.count,
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    const product = this.products.get(targetId);

    if (product) {
      await this.persistProductDurable({
        ...product,
        ratingAverage: summary.average,
        ratingCount: summary.count,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  private summarizeRatings(
    targetType: RatingTargetType,
    targetId: string,
    storefrontId: string,
  ): RatingSummary {
    const bucket = this.ensureRatingBucket(targetType, targetId, storefrontId);
    const count = bucket.ratings.length;
    const average =
      count === 0
        ? 0
        : this.roundMoney(bucket.ratings.reduce((sum, rating) => sum + rating.score, 0) / count);

    return Object.freeze({
      targetType,
      targetId,
      average,
      count,
    });
  }

  private ensureRatingBucket(
    targetType: RatingTargetType,
    targetId: string,
    storefrontId: string,
  ): RatingBucket {
    const key = this.ratingKey(targetType, targetId);
    const existing = this.ratingBuckets.get(key);

    if (existing) {
      return existing;
    }

    const bucket = Object.freeze({
      targetType,
      targetId,
      storefrontId,
      ratings: [],
    });

    this.ratingBuckets.set(key, bucket);

    return bucket;
  }

  private ratingKey(targetType: RatingTargetType, targetId: string): string {
    return `${targetType}:${targetId}`;
  }

  private assertNoStorefrontPaymentSemantics(input: {
    readonly tipAmount?: number;
    readonly paymentPurpose?: string;
    readonly recipientType?: string;
  }): void {
    if (
      input.tipAmount !== undefined ||
      input.paymentPurpose !== undefined ||
      input.recipientType !== undefined
    ) {
      this.assertStoreCanReceiveTip();
    }
  }

  private requireStorefront(storefrontId: string): StorefrontRecord {
    const storefront = this.storefronts.get(storefrontId);

    if (!storefront) {
      throw new Error('Storefront not found');
    }

    return storefront;
  }

  private requireProductRecord(storefrontId: string, productId: string): StorefrontProduct {
    const product = this.products.get(productId);

    if (!product || product.storefrontId !== storefrontId) {
      throw new Error('Storefront product not found');
    }

    return product;
  }

  private requireSellableProduct(storefrontId: string, productId: string): StorefrontProduct {
    const product = this.requireProductRecord(storefrontId, productId);

    if (!product.active || !product.approvedForSale) {
      throw new Error('Storefront product is not approved for sale');
    }

    return product;
  }

  private async ensureDefaultStorefront(): Promise<StorefrontRecord> {
    const existing = Array.from(this.storefronts.values())[0];

    if (existing) {
      return existing;
    }

    const created = this.createDefaultStorefront();
    await this.persistStorefrontDurable(created);
    this.followers.set(created.id, new Map<string, string>());
    this.ensureRatingBucket('store', created.id, created.id);
    this.ensureRatingBucket('owner', created.ownerId, created.id);

    return created;
  }

  private createDefaultStorefront(): StorefrontRecord {
    const now = new Date().toISOString();

    return Object.freeze({
      id: 'storefront_default',
      ownerId: 'owner:demo',
      name: 'LifeNest Pharmacy',
      type: 'pharmacy',
      verified: false,
      followerCount: 0,
      ratingAverage: 0,
      ratingCount: 0,
      storeRatingAverage: 0,
      storeRatingCount: 0,
      ownerRatingAverage: 0,
      ownerRatingCount: 0,
      createdAt: now,
      updatedAt: now,
    });
  }

  /**
   * Pure resolution of the next reservation status and the inventory side
   * effect to apply. The actual stock mutation is performed atomically by the
   * durable store (see updateOrderStatus → store.transitionOrder), never on the
   * cache, so it cannot race with concurrent reservations.
   */
  private resolveInventoryTransition(
    order: StorefrontOrder,
    nextStatus: StorefrontOrderStatus,
  ): { status: 'reserved' | 'released' | 'fulfilled'; op: OrderInventoryOp } {
    if (order.inventoryReservationStatus === 'fulfilled') {
      return { status: 'fulfilled', op: 'none' };
    }

    if (nextStatus === 'cancelled') {
      return order.inventoryReservationStatus === 'reserved'
        ? { status: 'released', op: 'release' }
        : { status: 'released', op: 'none' };
    }

    if (nextStatus === 'fulfilled') {
      return order.inventoryReservationStatus === 'reserved'
        ? { status: 'fulfilled', op: 'fulfill' }
        : { status: 'fulfilled', op: 'none' };
    }

    return { status: order.inventoryReservationStatus, op: 'none' };
  }

  private logisticsStatusForOrderStatus(
    current: StorefrontLogisticsStatus,
    status: StorefrontOrderStatus,
  ): StorefrontLogisticsStatus {
    if (status === 'cancelled') {
      return 'cancelled';
    }

    if (status === 'processing' && current === 'not_started') {
      return 'packing';
    }

    if (status === 'fulfilled') {
      return 'delivered';
    }

    return current;
  }

  private ensureCart(storefrontId: string, customerId: string): StorefrontCart {
    this.assertRequiredString(customerId, 'Cart customer id');

    const key = this.cartKey(storefrontId, customerId);
    const existing = this.carts.get(key);

    if (existing) {
      return existing;
    }

    const cart = this.buildCart(storefrontId, customerId, []);
    this.carts.set(key, cart);

    return cart;
  }

  private ensureFollowers(storefrontId: string): StorefrontFollowers {
    const existing = this.followers.get(storefrontId);

    if (existing) {
      return existing;
    }

    const followers = new Map<string, string>();
    this.followers.set(storefrontId, followers);

    return followers;
  }

  private buildCart(
    storefrontId: string,
    customerId: string,
    items: ReadonlyArray<StorefrontCartItem>,
  ): StorefrontCart {
    const subtotalAmount = this.roundMoney(items.reduce((sum, item) => sum + item.lineTotal, 0));
    const firstProduct = items.length > 0 ? this.products.get(items[0].productId) : undefined;

    return Object.freeze({
      id: this.cartKey(storefrontId, customerId),
      storefrontId,
      customerId,
      items: Object.freeze(items.map((item) => Object.freeze({ ...item }))),
      subtotalAmount,
      currency: firstProduct?.currency || 'NGN',
      updatedAt: new Date().toISOString(),
    });
  }

  private upsertCartItem(
    items: ReadonlyArray<StorefrontCartItem>,
    product: StorefrontProduct,
    quantity: number,
  ): ReadonlyArray<StorefrontCartItem> {
    const nextItem = Object.freeze({
      productId: product.id,
      name: product.name,
      quantity,
      unitPrice: product.price,
      lineTotal: this.roundMoney(product.price * quantity),
    });
    const exists = items.some((item) => item.productId === product.id);
    const nextItems = exists
      ? items.map((item) => (item.productId === product.id ? nextItem : item))
      : [...items, nextItem];

    return Object.freeze(nextItems);
  }

  private cartKey(storefrontId: string, customerId: string): string {
    return `${storefrontId}:${customerId}`;
  }

  private buildLogisticsSnapshot(input: {
    readonly fulfillmentType?: StorefrontFulfillmentType;
    readonly deliveryAddress?: string;
    readonly logisticsFee?: number;
  }): StorefrontLogisticsSnapshot {
    const fulfillmentType = input.fulfillmentType || (input.deliveryAddress ? 'delivery' : 'pickup');

    return Object.freeze({
      fulfillmentType,
      status: 'not_started' as const,
      deliveryAddress: input.deliveryAddress,
      logisticsFee: this.roundMoney(input.logisticsFee || 0),
      updatedAt: new Date().toISOString(),
    });
  }

  private inputProtectedCheckoutMetadata(input: {
    readonly protectedCheckout?: StorefrontProtectedCheckoutMetadata | null;
    readonly protectedCheckoutMetadata?: StorefrontProtectedCheckoutMetadata | null;
  }): StorefrontProtectedCheckoutMetadata | null | undefined {
    return input.protectedCheckoutMetadata !== undefined
      ? input.protectedCheckoutMetadata
      : input.protectedCheckout;
  }

  private resolveProtectedCheckoutMetadata(
    input: {
      readonly protectedCheckout?: StorefrontProtectedCheckoutMetadata | null;
      readonly protectedCheckoutMetadata?: StorefrontProtectedCheckoutMetadata | null;
    },
    orderId: string,
  ): StorefrontProtectedCheckoutMetadata | null | undefined {
    return this.cloneProtectedCheckoutMetadata(this.inputProtectedCheckoutMetadata(input), orderId);
  }

  private cloneProtectedCheckoutMetadata(
    metadata: StorefrontProtectedCheckoutMetadata | null | undefined,
    orderId?: string,
  ): StorefrontProtectedCheckoutMetadata | null | undefined {
    if (metadata === null) {
      return null;
    }

    if (!metadata) {
      return undefined;
    }

    return Object.freeze({
      ...metadata,
      entityType: metadata.entityType || 'storefront_order',
      entityId: metadata.entityId || orderId,
      context: metadata.context ? Object.freeze({ ...metadata.context }) : undefined,
    });
  }

  private withInventoryFields(product: StorefrontProduct): StorefrontProduct {
    const availableStock = Math.max(0, product.stock - product.reservedStock);

    return Object.freeze({
      ...product,
      availableStock,
      lowStock: availableStock <= product.lowStockThreshold,
    });
  }

  private inventorySnapshot(product: StorefrontProduct): StorefrontInventorySnapshot {
    return Object.freeze({
      productId: product.id,
      storefrontId: product.storefrontId,
      stock: product.stock,
      reservedStock: product.reservedStock,
      availableStock: product.availableStock,
      lowStockThreshold: product.lowStockThreshold,
      lowStock: product.lowStock,
      outOfStock: product.availableStock === 0,
      approvalStatus: product.approvalStatus,
      approvedForSale: product.approvedForSale,
    });
  }

  // Routes through the commission-policy engine ('order' category) instead of
  // a hardcoded 40/60 split — see CommissionPolicyService for the per-category
  // rails. Falls back to the engine's own 40% default when unconfigured, so
  // behaviour is unchanged until ORDER_COMMISSION_PERCENT is set.
  private calculateSettlement(totalAmount: number): StorefrontOrder['settlement'] {
    const outcome = this.commissionPolicy.resolve('order', totalAmount);

    return Object.freeze({
      platformAmount: outcome.platformAmount,
      merchantAmount: outcome.recipientAmount,
      platformPercentage: outcome.effectivePercent,
      merchantPercentage: 100 - outcome.effectivePercent,
    });
  }

  private cloneStorefront(storefront: StorefrontRecord): StorefrontRecord {
    return Object.freeze({ ...storefront });
  }

  private cloneProduct(product: StorefrontProduct): StorefrontProduct {
    return Object.freeze({ ...product });
  }

  private cloneRating(rating: StorefrontRating): StorefrontRating {
    return Object.freeze({ ...rating });
  }

  private cloneCart(cart: StorefrontCart): StorefrontCart {
    return Object.freeze({
      ...cart,
      items: Object.freeze(cart.items.map((item) => Object.freeze({ ...item }))),
    });
  }

  private cloneOrder(order: StorefrontOrder): StorefrontOrder {
    return Object.freeze({
      ...order,
      items: Object.freeze(order.items.map((item) => Object.freeze({ ...item }))),
      logistics: Object.freeze({ ...order.logistics }),
      settlement: Object.freeze({ ...order.settlement }),
      protectedCheckout: this.cloneProtectedCheckoutMetadata(order.protectedCheckout, order.id),
    });
  }

  private resolveInitialApprovalStatus(
    input: AddProductInput,
    requiresNafdacVerification: boolean,
  ): ProductApprovalStatus {
    if (input.approvalStatus) {
      return this.assertProductApprovalStatus(input.approvalStatus);
    }

    if (input.approvedForSale === true) {
      return 'approved';
    }

    return requiresNafdacVerification ? 'pending' : 'approved';
  }

  private assertProductApprovalStatus(status: ProductApprovalStatus): ProductApprovalStatus {
    if (status !== 'pending' && status !== 'approved' && status !== 'rejected') {
      throw new Error('Product approval status is invalid');
    }

    return status;
  }

  private assertOrderStatus(status: StorefrontOrderStatus): StorefrontOrderStatus {
    const statuses: StorefrontOrderStatus[] = [
      'pending_payment',
      'paid',
      'processing',
      'fulfilled',
      'cancelled',
    ];

    if (statuses.indexOf(status) < 0) {
      throw new Error('Storefront order status is invalid');
    }

    return status;
  }

  private assertAvailableStock(product: StorefrontProduct, quantity: number): void {
    if (product.availableStock < quantity) {
      throw new Error('Insufficient storefront product inventory');
    }
  }

  private assertNonNegativeAmount(amount: number, label: string): void {
    if (!Number.isFinite(amount) || amount < 0) {
      throw new Error(`${label} must be zero or greater`);
    }
  }

  private assertPositiveInteger(amount: number, label: string): void {
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new Error(`${label} must be a positive whole number`);
    }
  }

  private assertNonNegativeInteger(amount: number, label: string): void {
    if (!Number.isInteger(amount) || amount < 0) {
      throw new Error(`${label} must be a whole number of zero or greater`);
    }
  }

  private assertRequiredString(value: string, label: string): void {
    if (!value || !value.trim()) {
      throw new Error(`${label} is required`);
    }
  }

  private roundMoney(amount: number): number {
    return Math.round(amount * 100) / 100;
  }

  private createId(prefix: string): string {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}
