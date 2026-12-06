import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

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
  readonly district?: string;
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
  readonly requiresPrescription: boolean;
  readonly nafdacRegistrationNumber?: string;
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
  readonly requiresPrescription?: boolean;
  readonly requiresNafdacVerification?: boolean;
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
    readonly platformPercentage: 40;
    readonly merchantPercentage: 60;
  };
  readonly protectedCheckout?: StorefrontProtectedCheckoutMetadata | null;
  readonly prescriptionId?: string;
  readonly paymentReference?: string;
  readonly paymentSettled?: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateStorefrontInput {
  readonly ownerId?: string;
  readonly name?: string;
  readonly type?: StorefrontType;
  readonly verified?: boolean;
  readonly district?: string;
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
  readonly requiresPrescription?: boolean;
  readonly nafdacRegistrationNumber?: string;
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
  readonly prescriptionId?: string;
  readonly paymentReference?: string;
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
  readonly prescriptionId?: string;
  readonly paymentReference?: string;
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
export class StorefrontService implements OnModuleInit, OnModuleDestroy {
  private reservationCleanupTimer?: NodeJS.Timeout;
  private reservationCleanupRunning = false;

  constructor(
    private readonly prisma?: PrismaService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.startReservationCleanupScheduler();
    const db = this.prisma as any;
    if (!db?.storefront?.findMany) return;
    const [stores, products, follows, ratings, carts, orders] = await Promise.all([
      db.storefront.findMany(),
      db.product.findMany(),
      db.storeFollower.findMany(),
      db.storeRating.findMany(),
      db.storefrontCart.findMany(),
      db.order.findMany({ include: { items: true } }),
    ]);
    for (const row of stores) {
      const metadata = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
      const record = Object.freeze({
        ...metadata,
        id: row.id,
        ownerId: row.ownerId,
        name: row.name,
        district: row.district,
        verified: row.verifiedStatus === 'approved',
        followerCount: row.followersCount,
        storeRatingAverage: Number(row.storeRating),
        ownerRatingAverage: Number(row.ownerRating),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      }) as StorefrontRecord;
      this.storefronts.set(record.id, record);
      this.followers.set(record.id, new Map<string, string>());
      this.ensureRatingBucket('store', record.id, record.id);
      this.ensureRatingBucket('owner', record.ownerId, record.id);
    }
    for (const row of products) {
      const metadata = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
      const product = this.withInventoryFields({
        ...metadata,
        id: row.id,
        storefrontId: row.storefrontId,
        name: row.name,
        description: row.description ?? undefined,
        price: Number(row.price),
        currency: row.currency,
        stock: row.stock,
        reservedStock: row.reservedStock,
        availableStock: Math.max(0, row.stock - row.reservedStock),
        lowStockThreshold: Number.isInteger(metadata.lowStockThreshold) ? metadata.lowStockThreshold : 5,
        active: metadata.active !== false,
        approvalStatus: metadata.approvalStatus || (row.approved ? 'approved' : 'pending'),
        approvedForSale: metadata.approvedForSale === undefined ? row.approved : metadata.approvedForSale,
        requiresNafdacVerification: metadata.requiresNafdacVerification === true,
        requiresPrescription: metadata.requiresPrescription === true,
        nafdacRegistrationNumber: typeof metadata.nafdacRegistrationNumber === 'string' ? metadata.nafdacRegistrationNumber : undefined,
        aiRecognitionEnabled: metadata.aiRecognitionEnabled === true,
        ratingAverage: Number(metadata.ratingAverage || 0),
        ratingCount: Number(metadata.ratingCount || 0),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      } as StorefrontProduct);
      this.products.set(product.id, product);
      this.ensureRatingBucket('product', product.id, product.storefrontId);
    }
    for (const row of follows) {
      const bucket = this.ensureFollowers(row.storefrontId);
      bucket.set(row.userId, row.createdAt.toISOString());
    }
    for (const [storefrontId, followers] of this.followers) {
      const storefront = this.storefronts.get(storefrontId);
      if (storefront) this.storefronts.set(storefrontId, Object.freeze({ ...storefront, followerCount: followers.size }));
    }
    for (const row of ratings) {
      const targetType = row.ratingType as RatingTargetType;
      const targetId = targetType === 'product' ? row.productId : targetType === 'owner' ? row.ownerId : row.storefrontId;
      if (!targetId) continue;
      const bucket = this.ensureRatingBucket(targetType, targetId, row.storefrontId);
      const rating: StorefrontRating = Object.freeze({
        id: row.id, targetType, targetId, storefrontId: row.storefrontId,
        userId: row.userId, score: row.value, comment: row.comment ?? undefined,
        createdAt: row.createdAt.toISOString(),
      });
      this.ratingBuckets.set(this.ratingKey(targetType, targetId), Object.freeze({
        ...bucket, ratings: [...bucket.ratings.filter((item) => item.userId !== rating.userId), rating],
      }));
    }
    for (const row of carts) {
      const storedItems = Array.isArray(row.items) ? row.items as StorefrontCartItem[] : [];
      const cartItems = storedItems.map((item) => {
        const product = this.products.get(item.productId);
        return {
          ...item,
          requiresPrescription: item.requiresPrescription ?? product?.requiresPrescription ?? false,
          requiresNafdacVerification: item.requiresNafdacVerification ?? product?.requiresNafdacVerification ?? false,
        };
      });
      const cart = this.buildCart(row.storefrontId, row.customerId, cartItems);
      const hydrated = Object.freeze({ ...cart, id: row.id, updatedAt: row.updatedAt.toISOString(), currency: row.currency, subtotalAmount: Number(row.subtotal) });
      this.carts.set(this.cartKey(row.storefrontId, row.customerId), hydrated);
    }
    for (const row of orders) {
      const metadata = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
      if ('items' in metadata && Array.isArray(metadata.items)) {
        const stored = { ...metadata, id: row.id } as StorefrontOrder;
        const status = this.orderStatusFromStored(stored.status, row.status);
        this.orders.set(row.id, Object.freeze({
          ...stored,
          id: row.id,
          status,
          inventoryReservationStatus: this.hydrateInventoryReservationStatus(status),
          paymentSettled: stored.paymentSettled === true && status !== 'pending_payment' && status !== 'cancelled',
        }));
        continue;
      }
      const status = this.orderStatusFromRow(row.status);
      const items = (row.items || []).map((item: any) => ({
        productId: item.productId, quantity: item.quantity,
        unitPrice: Number(item.unitPrice), lineTotal: Number(item.total),
      }));
      const subtotalAmount = Number(row.subtotal);
      const logisticsFee = Number(row.deliveryFee);
      const order: StorefrontOrder = Object.freeze({
        id: row.id, storefrontId: row.storefrontId, customerId: row.buyerId, status,
        items: Object.freeze(items), subtotalAmount, logisticsFee,
        totalAmount: Number(row.total), currency: row.currency,
        paymentPurpose: 'order', recipientType: 'store',
        inventoryReservationStatus: this.hydrateInventoryReservationStatus(status),
        logistics: this.buildLogisticsSnapshot({ logisticsFee }),
        settlement: this.calculateSettlement(Number(row.total)),
        protectedCheckout: null,
        paymentSettled: false,
        createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
      });
      this.orders.set(row.id, order);
    }
  }

  onModuleDestroy(): void {
    if (this.reservationCleanupTimer) {
      clearInterval(this.reservationCleanupTimer);
      this.reservationCleanupTimer = undefined;
    }
  }

  private readonly storefronts = new Map<string, StorefrontRecord>();
  private readonly products = new Map<string, StorefrontProduct>();
  private readonly followers = new Map<string, StorefrontFollowers>();
  private readonly ratingBuckets = new Map<string, RatingBucket>();
  private readonly carts = new Map<string, StorefrontCart>();
  private readonly orders = new Map<string, StorefrontOrder>();

  async createStorefront(input: CreateStorefrontInput = {}) {
    const now = new Date().toISOString();
    const storefront = Object.freeze({
      id: this.createId('storefront'),
      ownerId: input.ownerId?.trim() || this.createId('owner'),
      name: input.name?.trim() || 'Storefront',
      type: input.type || 'general',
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
      district: this.cleanDistrict(input.district),
    });

    await this.persistStorefront(storefront);
    this.storefronts.set(storefront.id, storefront);
    this.followers.set(storefront.id, new Map<string, string>());
    this.ensureRatingBucket('store', storefront.id, storefront.id);
    this.ensureRatingBucket('owner', storefront.ownerId, storefront.id);
    return Object.freeze({
      storefrontCreated: true,
      storefrontType: storefront.type,
      ...this.cloneStorefront(storefront),
    });
  }

  listStorefronts(district?: string): ReadonlyArray<StorefrontRecord> {
    const wanted = this.cleanDistrict(district);
    return Object.freeze(
      Array.from(this.storefronts.values())
        .filter((storefront) => !wanted || this.cleanDistrict(storefront.district) === wanted)
        .map((storefront) => this.cloneStorefront(storefront)),
    );
  }

  getStorefront(storefrontId: string): StorefrontRecord {
    return this.cloneStorefront(this.requireStorefront(storefrontId));
  }

  async uploadMedicineProduct(input: Partial<AddProductInput> = {}) {
    const storefrontId = input.storefrontId?.trim();
    if (!storefrontId) {
      throw new Error('A pharmacy storefront id is required');
    }

    return this.addProduct({
      storefrontId,
      name: input.name || 'Medicine product',
      description: input.description,
      price: input.price || 0,
      currency: input.currency || 'NGN',
      stock: input.stock,
      lowStockThreshold: input.lowStockThreshold,
      requiresNafdacVerification: true,
      requiresPrescription: input.requiresPrescription,
      nafdacRegistrationNumber: input.nafdacRegistrationNumber,
      aiRecognitionEnabled: true,
      approvalStatus: input.approvalStatus || 'pending',
      approvedBy: input.approvedBy,
      rejectionReason: input.rejectionReason,
    });
  }

  async addProduct(input: AddProductInput): Promise<StorefrontProduct> {
    const storefront = this.requireStorefront(input.storefrontId);
    this.assertNonNegativeAmount(input.price, 'Product price');
    this.assertNonNegativeInteger(input.stock === undefined ? 0 : input.stock, 'Product stock');

    const now = new Date().toISOString();
    const requiresNafdacVerification = storefront.type === 'pharmacy' || input.requiresNafdacVerification === true;
    const nafdacRegistrationNumber = input.nafdacRegistrationNumber?.trim() || undefined;
    if (requiresNafdacVerification && !nafdacRegistrationNumber) {
      throw new Error('A NAFDAC registration number is required for products listed by a pharmacy storefront');
    }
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
      requiresPrescription: input.requiresPrescription === true,
      nafdacRegistrationNumber,
      aiRecognitionEnabled: input.aiRecognitionEnabled === true,
      ratingAverage: 0,
      ratingCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    await this.persistProduct(product);
    this.products.set(product.id, product);
    this.ensureRatingBucket('product', product.id, product.storefrontId);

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

    await this.persistProduct(this.withInventoryFields(updated), product);
    this.products.set(productId, this.withInventoryFields(updated));

    return this.cloneProduct(this.products.get(productId) as StorefrontProduct);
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

    const updated = this.withInventoryFields({
      ...product,
      stock: nextStock,
      lowStockThreshold: nextThreshold,
      active: input.active === undefined ? product.active : input.active,
      updatedAt: new Date().toISOString(),
    });

    await this.persistProduct(updated, product);
    this.products.set(productId, updated);

    return this.inventorySnapshot(updated);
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

    const updatedStorefront = {
      ...storefront, followerCount: followers.size + (followers.has(userId) ? 0 : 1), updatedAt: new Date().toISOString(),
    };
    await this.persistFollower(storefrontId, userId, true);
    await this.persistStorefront(updatedStorefront);
    followers.set(userId, followedAt);
    this.saveStorefront(updatedStorefront);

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

    const updatedStorefront = {
      ...storefront, followerCount: Math.max(0, followers.size - (followers.has(userId) ? 1 : 0)), updatedAt: new Date().toISOString(),
    };
    await this.persistFollower(storefrontId, userId, false);
    await this.persistStorefront(updatedStorefront);
    followers.delete(userId);
    this.saveStorefront(updatedStorefront);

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

  async getCart(storefrontId: string, customerId: string): Promise<StorefrontCart> {
    this.requireStorefront(storefrontId);
    this.assertRequiredString(customerId, 'Cart customer id');

    const cart = this.ensureCart(storefrontId, customerId);
    await this.persistCart(cart);
    return this.cloneCart(cart);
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
    this.carts.set(this.cartKey(input.storefrontId, input.customerId), updated);

    return this.cloneCart(updated);
  }

  async updateCartItem(input: UpdateCartItemInput): Promise<StorefrontCart> {
    this.requireStorefront(input.storefrontId);
    this.assertNonNegativeInteger(input.quantity, 'Cart item quantity');

    const currentCart = this.ensureCart(input.storefrontId, input.customerId);

    if (input.quantity === 0) {
      const nextItems = currentCart.items.filter((item) => item.productId !== input.productId);
      const updated = this.buildCart(input.storefrontId, input.customerId, nextItems);

      await this.persistCart(updated);
      this.carts.set(this.cartKey(input.storefrontId, input.customerId), updated);

      return this.cloneCart(updated);
    }

    const product = this.requireSellableProduct(input.storefrontId, input.productId);

    this.assertAvailableStock(product, input.quantity);

    const nextItems = this.upsertCartItem(currentCart.items, product, input.quantity);
    const updated = this.buildCart(input.storefrontId, input.customerId, nextItems);

    await this.persistCart(updated);
    this.carts.set(this.cartKey(input.storefrontId, input.customerId), updated);

    return this.cloneCart(updated);
  }

  async clearCart(storefrontId: string, customerId: string): Promise<StorefrontCart> {
    this.requireStorefront(storefrontId);
    this.assertRequiredString(customerId, 'Cart customer id');

    const empty = this.buildCart(storefrontId, customerId, []);

    await this.persistCart(empty);
    this.carts.set(this.cartKey(storefrontId, customerId), empty);

    return this.cloneCart(empty);
  }

  async createOrder(input: CreateOrderInput): Promise<StorefrontOrder> {
    const storefront = this.requireStorefront(input.storefrontId);
    this.assertNoStorefrontPaymentSemantics(input);

    if (!input.items || input.items.length === 0) {
      throw new Error('Storefront order requires at least one item');
    }

    const currency = input.currency || 'NGN';
    const products: StorefrontProduct[] = [];
    const items = input.items.map((item) => {
      const product = this.requireSellableProduct(input.storefrontId, item.productId);
      products.push(product);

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
    this.assertPharmacySalePermitted(storefront, products);

    const subtotalAmount = this.roundMoney(items.reduce((sum, item) => sum + item.lineTotal, 0));
    const logisticsFee = this.roundMoney(input.logisticsFee || 0);

    this.assertNonNegativeAmount(logisticsFee, 'Logistics fee');

    const totalAmount = this.roundMoney(subtotalAmount + logisticsFee);
    const platformAmount = this.roundMoney(totalAmount * 0.4);
    const paymentReference = input.paymentReference?.trim() || undefined;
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
      settlement: Object.freeze({
        platformAmount,
        merchantAmount: this.roundMoney(totalAmount - platformAmount),
        platformPercentage: 40 as const,
        merchantPercentage: 60 as const,
      }),
      protectedCheckout: this.resolveProtectedCheckoutMetadata(input, orderId),
      prescriptionId: input.prescriptionId,
      paymentReference,
      createdAt: now,
      updatedAt: now,
    });

    const persisted = await this.persistOrder(order);
    if (!persisted) {
      if (this.pharmacyGuardsApply(storefront, products)) {
        throw new Error('Pharmacy NAFDAC, prescription, and dispense guards cannot be skipped');
      }
      this.reserveOrderInventory(input.storefrontId, items);
    }
    this.orders.set(order.id, order);

    return this.cloneOrder(order);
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
      prescriptionId: input.prescriptionId,
      paymentReference: input.paymentReference,
    });

    await this.clearCart(input.storefrontId, input.customerId);

    return order;
  }

  async markOrderPaidFromSettlement(
    orderId: string,
    proof: { readonly paymentReference?: string; readonly settled?: boolean },
  ): Promise<StorefrontOrder> {
    const paymentReference = `${proof?.paymentReference || ''}`.trim();
    if (proof?.settled !== true || !paymentReference) {
      throw new Error('Storefront payment is recorded only after payment settlement.');
    }
    const order = this.orders.get(orderId);
    if (!order) {
      throw new Error('Storefront order not found');
    }
    if (order.paymentReference && order.paymentReference !== paymentReference) {
      throw new Error('Storefront payment reference does not match this order.');
    }
    if (order.status === 'paid' || order.status === 'processing' || order.status === 'fulfilled') {
      return this.cloneOrder(order);
    }
    return this.commitOrderStatus(orderId, 'paid', undefined, undefined, paymentReference);
  }

  async applySettledStorefrontPayment(proof: {
    readonly orderId?: string;
    readonly paymentReference: string;
    readonly settled: true;
    readonly amount?: number;
    readonly currency?: string;
    readonly recipientId?: string;
    readonly customerId?: string;
  }): Promise<StorefrontOrder | undefined> {
    const paymentReference = `${proof?.paymentReference || ''}`.trim();
    if (proof?.settled !== true || !paymentReference) {
      throw new Error('Storefront payment is recorded only after payment settlement.');
    }
    const orderId = `${proof.orderId || ''}`.trim();
    await this.ensureOrderLoaded(orderId || undefined, paymentReference);
    const matches = Array.from(this.orders.values()).filter((order) =>
      orderId ? order.id === orderId : order.paymentReference === paymentReference,
    );
    if (matches.length !== 1) {
      return undefined;
    }
    let order = matches[0]!;
    if (order.paymentReference && order.paymentReference !== paymentReference) {
      throw new Error('Storefront payment reference does not match this order.');
    }
    if (!order.paymentReference) {
      // Settlement arrived with orderId before the client attached the reference.
      order = await this.attachPaymentReference(order.id, order.customerId, paymentReference);
    }
    if (proof.recipientId && proof.recipientId !== order.storefrontId) {
      throw new Error('Storefront payment recipient does not match this order.');
    }
    if (proof.customerId && proof.customerId !== order.customerId) {
      throw new Error('Storefront payment customer does not match this order.');
    }
    if (proof.currency && proof.currency !== order.currency) {
      throw new Error('Storefront payment currency does not match this order.');
    }
    if (proof.amount !== undefined && this.roundMoney(proof.amount) !== order.totalAmount) {
      throw new Error('Storefront payment amount does not match this order.');
    }
    if (order.status !== 'pending_payment') {
      return this.cloneOrder(order);
    }
    return this.markOrderPaidFromSettlement(order.id, { paymentReference, settled: true });
  }

  async updateOrderStatus(orderId: string, status: StorefrontOrderStatus, actorId?: string, actorRole?: string): Promise<StorefrontOrder> {
    if (status === 'paid') {
      throw new Error('Storefront payment is recorded only after payment settlement.');
    }
    return this.commitOrderStatus(orderId, status, actorId, actorRole);
  }

  private async commitOrderStatus(
    orderId: string,
    status: StorefrontOrderStatus,
    actorId?: string,
    actorRole?: string,
    settlementReference?: string,
  ): Promise<StorefrontOrder> {
    const order = this.orders.get(orderId);

    if (!order) {
      throw new Error('Storefront order not found');
    }

    const nextStatus = this.assertOrderStatus(status);
    if (nextStatus === 'paid' && !settlementReference) {
      throw new Error('Storefront payment is recorded only after payment settlement.');
    }
    if (nextStatus === order.status) return this.cloneOrder(order);
    const allowedTransitions: Record<StorefrontOrderStatus, StorefrontOrderStatus[]> = {
      pending_payment: ['paid', 'processing', 'cancelled'],
      paid: ['processing', 'fulfilled', 'cancelled'],
      processing: ['fulfilled', 'cancelled'],
      fulfilled: [],
      cancelled: [],
    };
    if (!allowedTransitions[order.status].includes(nextStatus)) {
      throw new Error('Storefront order status transition is not allowed');
    }
    if (nextStatus === 'fulfilled' && this.requiresDispenseAuthority(order)) {
      this.assertDispenseAuthority(actorId, actorRole);
    }
    const inventoryReservationStatus = this.nextInventoryReservationStatus(order, nextStatus);
    const logisticsStatus = this.logisticsStatusForOrderStatus(order.logistics.status, nextStatus);
    const updated = Object.freeze({
      ...order,
      status: nextStatus,
      inventoryReservationStatus,
      paymentReference: nextStatus === 'paid' ? settlementReference : order.paymentReference,
      paymentSettled: nextStatus === 'paid' ? true : nextStatus === 'cancelled' ? false : order.paymentSettled === true,
      logistics: Object.freeze({
        ...order.logistics,
        status: logisticsStatus,
        updatedAt: new Date().toISOString(),
      }),
      updatedAt: this.nextUpdatedAt(order.updatedAt),
    });

    if (this.prisma) {
      await this.persistOrderStatus(order, updated, actorId, actorRole);
    } else if (order.inventoryReservationStatus === 'reserved' && nextStatus === 'cancelled') {
      this.releaseOrderInventory(order);
    } else if (order.inventoryReservationStatus === 'reserved' && nextStatus === 'fulfilled') {
      this.fulfillOrderInventory(order);
    }
    this.orders.set(orderId, updated);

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
      updatedAt: this.nextUpdatedAt(order.updatedAt),
    });

    await this.persistOrderUpdate(updated, order);
    this.orders.set(orderId, updated);

    return this.cloneOrder(updated);
  }

  listOrders(storefrontId?: string): ReadonlyArray<StorefrontOrder> {
    const orders = storefrontId
      ? Array.from(this.orders.values()).filter((order) => order.storefrontId === storefrontId)
      : Array.from(this.orders.values());

    return Object.freeze(orders.map((order) => this.cloneOrder(order)));
  }

  getOrder(orderId: string): StorefrontOrder {
    const order = this.orders.get(orderId);
    if (!order) {
      throw new Error('Storefront order not found');
    }
    return this.cloneOrder(order);
  }

  listOrdersForCustomer(customerId: string): ReadonlyArray<StorefrontOrder> {
    this.assertRequiredString(customerId, 'Customer id');
    const orders = Array.from(this.orders.values())
      .filter((order) => order.customerId === customerId)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    return Object.freeze(orders.map((order) => this.cloneOrder(order)));
  }

  async cancelPendingOrderByBuyer(orderId: string, customerId: string): Promise<StorefrontOrder> {
    const order = this.orders.get(orderId);
    if (!order) {
      throw new Error('Storefront order not found');
    }
    if (order.customerId !== customerId) {
      throw new Error('Only the order buyer can cancel this pending order');
    }
    if (order.status !== 'pending_payment') {
      throw new Error('Only pending payment orders can be cancelled by the buyer');
    }
    return this.commitOrderStatus(orderId, 'cancelled');
  }

  async attachPaymentReference(
    orderId: string,
    customerId: string,
    paymentReference: string,
  ): Promise<StorefrontOrder> {
    const order = this.orders.get(orderId);
    if (!order) {
      throw new Error('Storefront order not found');
    }
    if (order.customerId !== customerId) {
      throw new Error('Only the order buyer can attach a payment reference');
    }
    if (order.status !== 'pending_payment') {
      throw new Error('Payment references can only be attached to pending payment orders');
    }
    const reference = `${paymentReference || ''}`.trim();
    if (!reference) {
      throw new Error('Payment reference is required');
    }
    if (order.paymentReference && order.paymentReference !== reference) {
      throw new Error('Storefront payment reference does not match this order.');
    }
    if (order.paymentReference === reference) {
      return this.cloneOrder(order);
    }
    const updated = Object.freeze({
      ...order,
      paymentReference: reference,
      updatedAt: this.nextUpdatedAt(order.updatedAt),
    });
    await this.persistOrderUpdate(updated, order);
    this.orders.set(orderId, updated);
    return this.cloneOrder(updated);
  }

  /**
   * Cancels unpaid orders older than maxAgeMs and releases reserved stock.
   * Safe for repeated/concurrent scheduler ticks: skips paid, fulfilled, already
   * released, or non-pending orders and re-checks status before each cancel.
   */
  async releaseExpiredPendingReservations(maxAgeMs = 30 * 60 * 1000): Promise<ReadonlyArray<StorefrontOrder>> {
    if (this.reservationCleanupRunning) {
      return Object.freeze([]);
    }
    this.reservationCleanupRunning = true;
    try {
      const cutoff = Date.now() - Math.max(60_000, maxAgeMs);
      const expired = Array.from(this.orders.values()).filter((order) =>
        this.isExpiredPendingReservation(order, cutoff),
      );
      const released: StorefrontOrder[] = [];
      for (const candidate of expired) {
        const current = this.orders.get(candidate.id);
        if (!current || !this.isExpiredPendingReservation(current, cutoff)) {
          continue;
        }
        if (current.paymentSettled || current.status === 'paid' || current.status === 'fulfilled') {
          continue;
        }
        try {
          released.push(await this.commitOrderStatus(current.id, 'cancelled'));
        } catch (error) {
          console.error(
            JSON.stringify({
              service: 'lifenest-api',
              event: 'storefront_reservation_cleanup_failed',
              orderId: current.id,
              error: error instanceof Error ? error.message : `${error || 'unknown'}`,
            }),
          );
        }
      }
      if (released.length > 0) {
        console.info(
          JSON.stringify({
            service: 'lifenest-api',
            event: 'storefront_reservation_cleanup',
            releasedCount: released.length,
            orderIds: released.map((order) => order.id),
          }),
        );
      }
      return Object.freeze(released.map((order) => this.cloneOrder(order)));
    } finally {
      this.reservationCleanupRunning = false;
    }
  }

  private startReservationCleanupScheduler(): void {
    if (this.reservationCleanupDisabled()) {
      return;
    }
    const intervalMs = this.positiveEnvNumber(
      'STOREFRONT_RESERVATION_CLEANUP_INTERVAL_MS',
      60_000,
    );
    const maxAgeMs = this.positiveEnvNumber(
      'STOREFRONT_RESERVATION_MAX_AGE_MS',
      30 * 60_000,
    );
    this.reservationCleanupTimer = setInterval(() => {
      void this.releaseExpiredPendingReservations(maxAgeMs).catch((error) => {
        console.error(
          JSON.stringify({
            service: 'lifenest-api',
            event: 'storefront_reservation_cleanup_tick_failed',
            error: error instanceof Error ? error.message : `${error || 'unknown'}`,
          }),
        );
      });
    }, intervalMs);
    this.reservationCleanupTimer.unref?.();
  }

  private reservationCleanupDisabled(): boolean {
    const raw = `${process.env.STOREFRONT_RESERVATION_CLEANUP_DISABLED || ''}`.trim().toLowerCase();
    if (raw === '1' || raw === 'true' || raw === 'yes') {
      return true;
    }
    // Keep disposable test processes free of background timers unless explicitly enabled.
    if (`${process.env.NODE_ENV || ''}`.trim().toLowerCase() === 'test') {
      const enable = `${process.env.STOREFRONT_RESERVATION_CLEANUP_ENABLE_IN_TEST || ''}`
        .trim()
        .toLowerCase();
      return enable !== '1' && enable !== 'true' && enable !== 'yes';
    }
    return false;
  }

  private positiveEnvNumber(name: string, fallback: number): number {
    const parsed = Number(`${process.env[name] || ''}`.trim());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return fallback;
    }
    return Math.floor(parsed);
  }

  private isExpiredPendingReservation(order: StorefrontOrder, cutoffMs: number): boolean {
    return (
      order.status === 'pending_payment' &&
      order.inventoryReservationStatus === 'reserved' &&
      order.paymentSettled !== true &&
      new Date(order.createdAt).getTime() <= cutoffMs
    );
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
      updatedAt: this.nextUpdatedAt(order.updatedAt),
    });

    await this.persistOrderUpdate(updated, order);
    this.orders.set(orderId, updated);

    return this.cloneOrder(updated);
  }

  private nextUpdatedAt(previous: string): string {
    return new Date(Math.max(Date.now(), new Date(previous).getTime() + 1)).toISOString();
  }

  private async ensureOrderLoaded(orderId?: string, paymentReference?: string): Promise<void> {
    if (orderId && this.orders.has(orderId)) return;
    if (!orderId && paymentReference) {
      const known = Array.from(this.orders.values()).some(
        (order) => order.paymentReference === paymentReference,
      );
      if (known) return;
    }
    const db = this.prisma as any;
    if (!db?.order?.findFirst && !db?.order?.findUnique) return;
    const row = orderId
      ? await db.order.findUnique?.({ where: { id: orderId }, include: { items: true } })
      : await db.order.findFirst?.({
          where: {
            OR: [
              { metadata: { path: ['paymentReference'], equals: paymentReference } },
            ],
          },
          include: { items: true },
        });
    if (!row) return;
    if (this.orders.has(row.id)) return;
    const metadata = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
    if ('items' in metadata && Array.isArray(metadata.items)) {
      const stored = { ...metadata, id: row.id } as StorefrontOrder;
      const status = this.orderStatusFromStored(stored.status, row.status);
      this.orders.set(row.id, Object.freeze({
        ...stored,
        id: row.id,
        status,
        inventoryReservationStatus: this.hydrateInventoryReservationStatus(status),
        paymentSettled: stored.paymentSettled === true && status !== 'pending_payment' && status !== 'cancelled',
      }));
      return;
    }
    const status = this.orderStatusFromRow(row.status);
    const items = (row.items || []).map((item: any) => ({
      productId: item.productId,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      lineTotal: Number(item.total),
    }));
    const logisticsFee = Number(row.deliveryFee);
    this.orders.set(row.id, Object.freeze({
      id: row.id,
      storefrontId: row.storefrontId,
      customerId: row.buyerId,
      status,
      items: Object.freeze(items),
      subtotalAmount: Number(row.subtotal),
      logisticsFee,
      totalAmount: Number(row.total),
      currency: row.currency,
      paymentPurpose: 'order' as const,
      recipientType: 'store' as const,
      inventoryReservationStatus: this.hydrateInventoryReservationStatus(status),
      logistics: this.buildLogisticsSnapshot({ logisticsFee }),
      settlement: this.calculateSettlement(Number(row.total)),
      protectedCheckout: null,
      paymentSettled: false,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  private async persistStorefront(record: StorefrontRecord): Promise<void> {
    const db = this.prisma as any;
    if (!db?.storefront?.upsert) return;
    const districtValue = this.cleanDistrict(record.district);
    const district = districtValue && ['vively', 'thrivemen', 'nextgen', 'medsphere', 'herbalnest', 'fitcircle'].includes(districtValue) ? districtValue : 'vively';
    const followerCount = db.storeFollower?.count ? await db.storeFollower.count({ where: { storefrontId: record.id } }) : record.followerCount;
    const metadata = { ...record, followerCount };
    await db.storefront.upsert({
      where: { id: record.id },
      create: {
        id: record.id, ownerId: record.ownerId, name: record.name,
        district, verifiedStatus: record.verified ? 'approved' : 'submitted',
        followersCount: followerCount, storeRating: record.storeRatingAverage,
        ownerRating: record.ownerRatingAverage, metadata,
      },
      update: {
        name: record.name, district,
        followersCount: followerCount, storeRating: record.storeRatingAverage,
        ownerRating: record.ownerRatingAverage, metadata,
      },
    });
  }

  private async persistProduct(product: StorefrontProduct, previous?: StorefrontProduct): Promise<void> {
    const db = this.prisma as any;
    if (!db?.product?.create) return;
    if (!previous) {
      await db.product.create({
        data: {
          id: product.id, storefrontId: product.storefrontId, name: product.name,
          description: product.description, price: product.price, currency: product.currency,
          stock: product.stock, reservedStock: product.reservedStock,
          approved: product.approvedForSale, metadata: { ...product },
        },
      });
      return;
    }
    const changed = await db.product.updateMany({
      where: {
        id: product.id, stock: previous.stock, reservedStock: previous.reservedStock,
      },
      data: {
        name: product.name, description: product.description, price: product.price,
        currency: product.currency, stock: product.stock, reservedStock: product.reservedStock,
        approved: product.approvedForSale, metadata: { ...product },
      },
    });
    if (changed.count !== 1) {
      throw new Error('Product inventory changed concurrently. Refresh and retry.');
    }
  }

  private async persistCart(cart: StorefrontCart): Promise<void> {
    const db = this.prisma as any;
    if (!db?.storefrontCart?.upsert) return;
    await db.storefrontCart.upsert({
      where: { storefrontId_customerId: { storefrontId: cart.storefrontId, customerId: cart.customerId } },
      create: {
        id: cart.id, storefrontId: cart.storefrontId, customerId: cart.customerId,
        items: cart.items as any, subtotal: cart.subtotalAmount, currency: cart.currency,
      },
      update: { items: cart.items as any, subtotal: cart.subtotalAmount, currency: cart.currency },
    });
  }

  private async persistOrder(order: StorefrontOrder): Promise<boolean> {
    const db = this.prisma as any;
    if (!db?.order?.create) return false;
    const status = order.status === 'fulfilled' ? 'completed' : order.status;
    const data = {
      storefrontId: order.storefrontId, buyerId: order.customerId, status,
      subtotal: order.subtotalAmount, deliveryFee: order.logisticsFee,
      total: order.totalAmount, currency: order.currency, metadata: { ...order },
      createdAt: new Date(order.createdAt), updatedAt: new Date(order.updatedAt),
    };
    await db.$transaction(async (tx: any) => {
      const quantities = new Map<string, number>();
      for (const item of order.items) {
        quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
      }
      const currentProducts = new Map<string, any>();
      for (const [productId, quantity] of quantities) {
        const current = await tx.product.findUnique({
          where: { id: productId },
          select: { id: true, storefrontId: true, stock: true, reservedStock: true, approved: true, currency: true, name: true, metadata: true },
        });
        const productMetadata = current?.metadata && typeof current.metadata === 'object' ? current.metadata : {};
        if (!current || current.storefrontId !== order.storefrontId || !current.approved ||
            productMetadata.active === false || current.currency !== order.currency ||
            current.stock - current.reservedStock < quantity) {
          throw new Error('Insufficient storefront product inventory');
        }
        currentProducts.set(productId, { ...current, metadata: productMetadata, requestedQuantity: quantity });
        const reserved = await tx.product.updateMany({
          where: {
            id: productId, storefrontId: order.storefrontId,
            stock: current.stock, reservedStock: current.reservedStock,
          },
          data: { reservedStock: { increment: quantity } },
        });
        if (reserved.count !== 1) {
          throw new Error('Inventory changed during checkout. Please retry.');
        }
      }

      const restrictedProducts = Array.from(currentProducts.values()).filter((product) =>
        product.metadata.requiresNafdacVerification === true ||
        product.metadata.requiresPrescription === true,
      );
      const storefront = await tx.storefront.findUnique({
        where: { id: order.storefrontId },
        select: { ownerId: true, metadata: true },
      });
      const storefrontMetadata = storefront?.metadata && typeof storefront.metadata === 'object' ? storefront.metadata : {};
      const isPharmacyStore = storefrontMetadata.type === 'pharmacy';
      if (restrictedProducts.length > 0 && !isPharmacyStore) {
        throw new Error('Regulated medicines can only be purchased from a pharmacy storefront');
      }
      if (isPharmacyStore || restrictedProducts.length > 0) {
        if (!storefront) throw new Error('Storefront not found');
        const pharmacyRecord = await tx.pharmacyLegitimacyRecord.findFirst({
          where: { pharmacyId: order.storefrontId, submittedById: storefront.ownerId },
          orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
        });
        if (!pharmacyRecord || pharmacyRecord.status !== 'approved' ||
            pharmacyRecord.verificationStatus !== 'approved' || !pharmacyRecord.discoveryEligible ||
            !pharmacyRecord.premisesLicense || !pharmacyRecord.superintendentPharmacistLicense ||
            pharmacyRecord.suspendedAt || pharmacyRecord.revokedAt || pharmacyRecord.invalidatedAt ||
            (pharmacyRecord.expiresAt && pharmacyRecord.expiresAt <= new Date())) {
          throw new Error('This pharmacy does not have current approved verification');
        }
        for (const product of restrictedProducts) {
          if (product.metadata.requiresNafdacVerification === true) {
            const normalizeRegistration = (value: unknown) => String(value || '').replace(/\s+/g, '').toUpperCase();
            const registrationNumber = normalizeRegistration(product.metadata.nafdacRegistrationNumber);
            const registeredNumbers = Array.isArray(pharmacyRecord.nafdacRegistrationNumbers)
              ? pharmacyRecord.nafdacRegistrationNumbers.map(normalizeRegistration)
              : [];
            if (!registrationNumber || !registeredNumbers.includes(registrationNumber)) {
              throw new Error('The product NAFDAC registration is not covered by this pharmacy verification');
            }
          }
        }
      }

      const prescriptionProducts = Array.from(currentProducts.values()).filter(
        (product) => product.metadata.requiresPrescription === true,
      );
      if (prescriptionProducts.length > 0) {
        if (!order.prescriptionId) {
          throw new Error('A valid prescription is required for this order');
        }
        const prescription = await tx.prescription.findUnique({ where: { id: order.prescriptionId } });
        if (!prescription || prescription.patientId !== order.customerId ||
            prescription.pharmacyId !== order.storefrontId || prescription.status !== 'issued' ||
            prescription.cancelledAt || !prescription.issuedAt || prescription.issuedAt > new Date()) {
          throw new Error('The prescription is invalid, expired, cancelled, or not issued for this patient and pharmacy');
        }
        const fulfillment = prescription.pharmacyFulfillment && typeof prescription.pharmacyFulfillment === 'object'
          ? prescription.pharmacyFulfillment : {};
        if (fulfillment.status === 'dispensed') {
          throw new Error('This prescription has already been dispensed');
        }
        const existingReservation = await tx.prescriptionDispenseReservation.findFirst({
          where: { prescriptionId: prescription.id, status: { in: ['reserved', 'dispensed'] } },
        });
        if (existingReservation) {
          throw new Error('This prescription is already reserved or dispensed');
        }
        const refillPolicy = prescription.refillPolicy && typeof prescription.refillPolicy === 'object'
          ? prescription.refillPolicy : {};
        const expiryValue = refillPolicy.expiresAt || refillPolicy.validUntil;
        if (expiryValue) {
          const expiryTime = new Date(String(expiryValue)).getTime();
          if (!Number.isFinite(expiryTime) || expiryTime <= Date.now()) {
            throw new Error('This prescription has expired');
          }
        }
        const medicationDetails = prescription.medicationDetails && typeof prescription.medicationDetails === 'object'
          ? prescription.medicationDetails : {};
        const prescribedItems = Array.isArray(medicationDetails.items) ? medicationDetails.items : [];
        for (const product of prescriptionProducts) {
          const normalizeName = (value: unknown) => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
          const prescribed = prescribedItems.find((item: any) =>
            normalizeName(item.medicineName) === normalizeName(product.name),
          );
          if (!prescribed || !Number.isInteger(Number(prescribed.quantity)) ||
              Number(prescribed.quantity) < product.requestedQuantity) {
            throw new Error('The prescription does not authorize the requested quantity of ' + product.name);
          }
        }
      } else if (order.prescriptionId) {
        throw new Error('A prescription was supplied for an order that does not require one');
      }

      await tx.order.create({
        data: {
          id: order.id, ...data,
          items: { create: order.items.map((item) => ({
            productId: item.productId, quantity: item.quantity,
            unitPrice: item.unitPrice, total: item.lineTotal,
          })) },
        },
      });
      if (prescriptionProducts.length > 0 && order.prescriptionId) {
        await tx.prescriptionDispenseReservation.create({
          data: {
            id: this.createId('prescription_dispense'),
            prescriptionId: order.prescriptionId,
            orderId: order.id,
            pharmacyId: order.storefrontId,
            patientId: order.customerId,
            status: 'reserved',
            metadata: { productIds: prescriptionProducts.map((product) => product.id) },
          },
        });
      }
    });
    for (const productId of new Set(order.items.map((item) => item.productId))) {
      const row = await db.product.findUnique({ where: { id: productId } });
      const existing = this.products.get(productId);
      if (row && existing) {
        this.products.set(productId, this.withInventoryFields({
          ...existing, stock: row.stock, reservedStock: row.reservedStock,
          updatedAt: row.updatedAt.toISOString(),
        }));
      }
    }
    return true;
  }

  private async persistOrderUpdate(order: StorefrontOrder, previous: StorefrontOrder): Promise<void> {
    const db = this.prisma as any;
    if (!db?.order?.updateMany) return;
    const status = order.status === 'fulfilled' ? 'completed' : order.status;
    const changed = await db.order.updateMany({
      where: { id: order.id, updatedAt: new Date(previous.updatedAt) },
      data: {
        status, deliveryFee: order.logisticsFee, total: order.totalAmount,
        metadata: { ...order }, updatedAt: new Date(order.updatedAt),
      },
    });
    if (changed.count !== 1) {
      throw new Error('Order changed concurrently. Refresh before updating it.');
    }
  }

  private async persistOrderStatus(previous: StorefrontOrder, next: StorefrontOrder, actorId?: string, actorRole?: string): Promise<void> {
    const db = this.prisma as any;
    if (!db?.$transaction) return;
    await db.$transaction(async (tx: any) => {
      if (previous.inventoryReservationStatus === 'reserved' &&
          (next.inventoryReservationStatus === 'released' || next.inventoryReservationStatus === 'fulfilled')) {
        for (const item of previous.items) {
          const data = next.inventoryReservationStatus === 'fulfilled'
            ? { stock: { decrement: item.quantity }, reservedStock: { decrement: item.quantity } }
            : { reservedStock: { decrement: item.quantity } };
          const where = next.inventoryReservationStatus === 'fulfilled'
            ? { id: item.productId, storefrontId: previous.storefrontId, stock: { gte: item.quantity }, reservedStock: { gte: item.quantity } }
            : { id: item.productId, storefrontId: previous.storefrontId, reservedStock: { gte: item.quantity } };
          const changed = await tx.product.updateMany({ where, data });
          if (changed.count !== 1) throw new Error('Could not safely release or fulfill reserved inventory');
        }
      }
      const dispenseReservation = await tx.prescriptionDispenseReservation.findUnique({
        where: { orderId: previous.id },
      });
      if (dispenseReservation && next.status === 'fulfilled') {
        const pharmacist = actorId ? await tx.user.findUnique({
          where: { id: actorId }, select: { role: true },
        }) : null;
        if (!pharmacist || (pharmacist.role !== 'pharmacist' && pharmacist.role !== 'admin') ||
            (actorRole !== 'pharmacist' && actorRole !== 'admin')) {
          throw new Error('Only an authenticated pharmacist or administrator can dispense prescription orders');
        }
        const storefront = await tx.storefront.findUnique({
          where: { id: previous.storefrontId }, select: { ownerId: true, metadata: true },
        });
        const storefrontMetadata = storefront?.metadata && typeof storefront.metadata === 'object' ? storefront.metadata : {};
        const currentPharmacyVerification = storefront && storefrontMetadata.type === 'pharmacy'
          ? await tx.pharmacyLegitimacyRecord.findFirst({
              where: { pharmacyId: previous.storefrontId, submittedById: storefront.ownerId },
              orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
            })
          : null;
        if (!currentPharmacyVerification || currentPharmacyVerification.status !== 'approved' ||
            currentPharmacyVerification.verificationStatus !== 'approved' ||
            !currentPharmacyVerification.discoveryEligible ||
            !currentPharmacyVerification.premisesLicense ||
            !currentPharmacyVerification.superintendentPharmacistLicense ||
            currentPharmacyVerification.suspendedAt || currentPharmacyVerification.revokedAt ||
            currentPharmacyVerification.invalidatedAt ||
            (currentPharmacyVerification.expiresAt && currentPharmacyVerification.expiresAt <= new Date())) {
          throw new Error('Pharmacy verification is no longer current; prescription cannot be dispensed');
        }
        const dispensedAt = new Date(next.updatedAt);
        const reservationUpdate = await tx.prescriptionDispenseReservation.updateMany({
          where: { id: dispenseReservation.id, status: 'reserved' },
          data: { status: 'dispensed', pharmacistId: actorId, dispensedAt },
        });
        if (reservationUpdate.count !== 1) {
          throw new Error('Prescription reservation is no longer available for dispensing');
        }
        const prescription = await tx.prescription.findUnique({
          where: { id: dispenseReservation.prescriptionId },
          select: { pharmacyFulfillment: true },
        });
        const priorFulfillment = prescription?.pharmacyFulfillment && typeof prescription.pharmacyFulfillment === 'object'
          ? prescription.pharmacyFulfillment : {};
        const prescriptionUpdate = await tx.prescription.updateMany({
          where: {
            id: dispenseReservation.prescriptionId,
            status: 'issued',
            cancelledAt: null,
          },
          data: {
            status: 'dispensed',
            pharmacyFulfillment: {
              ...priorFulfillment,
              status: 'dispensed',
              orderId: previous.id,
              pharmacyId: previous.storefrontId,
              pharmacistId: actorId,
              dispensedAt: dispensedAt.toISOString(),
            },
            updatedAt: dispensedAt,
          },
        });
        if (prescriptionUpdate.count !== 1) {
          throw new Error('Prescription is no longer eligible for dispensing');
        }
        if (actorId) {
          await tx.auditLog.create({
            data: {
              actorId,
              action: 'pharmacy.prescription.dispensed',
              entityId: dispenseReservation.prescriptionId,
              entityType: 'prescription',
              metadata: {
                orderId: previous.id,
                pharmacyId: previous.storefrontId,
                reservationId: dispenseReservation.id,
              },
            },
          });
        }
      } else if (dispenseReservation && next.status === 'cancelled') {
        await tx.prescriptionDispenseReservation.updateMany({
          where: { id: dispenseReservation.id, status: 'reserved' },
          data: { status: 'cancelled', cancelledAt: new Date(next.updatedAt) },
        });
      }

      const status = next.status === 'fulfilled' ? 'completed' : next.status;
      const previousStatus = previous.status === 'fulfilled' ? 'completed' : previous.status;
      const changedOrder = await tx.order.updateMany({
        where: { id: previous.id, status: previousStatus, updatedAt: new Date(previous.updatedAt) },
        data: { status, metadata: { ...next }, updatedAt: new Date(next.updatedAt) },
      });
      if (changedOrder.count !== 1) {
        throw new Error('Order changed concurrently. Refresh before updating its status.');
      }
    });
    for (const item of previous.items) {
      const row = await db.product.findUnique({ where: { id: item.productId } });
      const existing = this.products.get(item.productId);
      if (row && existing) this.products.set(item.productId, this.withInventoryFields({
        ...existing, stock: row.stock, reservedStock: row.reservedStock,
        updatedAt: row.updatedAt.toISOString(),
      }));
    }
  }

  private async persistFollower(storefrontId: string, userId: string, following: boolean): Promise<void> {
    const db = this.prisma as any;
    if (!db?.storeFollower?.upsert) return;
    if (following) {
      await db.storeFollower.upsert({
        where: { storefrontId_userId: { storefrontId, userId } },
        create: { storefrontId, userId }, update: {},
      });
    } else {
      await db.storeFollower.deleteMany({ where: { storefrontId, userId } });
    }
  }

  private async persistRating(rating: StorefrontRating): Promise<void> {
    const db = this.prisma as any;
    if (!db?.storeRating?.create) return;
    await db.$transaction(async (tx: any) => {
      await tx.storeRating.deleteMany({
        where: {
          storefrontId: rating.storefrontId, userId: rating.userId,
          ratingType: rating.targetType,
          ...(rating.targetType === 'product' ? { productId: rating.targetId } :
            rating.targetType === 'owner' ? { ownerId: rating.targetId } : {}),
        },
      });
      await tx.storeRating.create({
        data: {
          id: rating.id, storefrontId: rating.storefrontId, userId: rating.userId,
          ratingType: rating.targetType, value: rating.score, comment: rating.comment,
          ...(rating.targetType === 'product' ? { productId: rating.targetId } :
            rating.targetType === 'owner' ? { ownerId: rating.targetId } : {}),
        },
      });
    });
    const rows = await db.storeRating.findMany({
      where: {
        storefrontId: rating.storefrontId, ratingType: rating.targetType,
        ...(rating.targetType === 'product' ? { productId: rating.targetId } :
          rating.targetType === 'owner' ? { ownerId: rating.targetId } : {}),
      },
    });
    const ratings: StorefrontRating[] = rows.map((row: any) => ({
      id: row.id, targetType: row.ratingType, targetId: rating.targetId,
      storefrontId: row.storefrontId, userId: row.userId, score: row.value,
      comment: row.comment ?? undefined, createdAt: row.createdAt.toISOString(),
    }));
    this.ratingBuckets.set(this.ratingKey(rating.targetType, rating.targetId), Object.freeze({
      targetType: rating.targetType, targetId: rating.targetId,
      storefrontId: rating.storefrontId, ratings,
    }));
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
    await this.persistRating(rating);
    this.ratingBuckets.set(key, this.ratingBuckets.get(key) || bucket);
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

      const updated = {
        ...storefront, ratingAverage: summary.average, ratingCount: summary.count,
        storeRatingAverage: summary.average, storeRatingCount: summary.count,
        updatedAt: new Date().toISOString(),
      };
      this.saveStorefront(updated);
      await this.persistStorefront(updated);
      return;
    }

    if (targetType === 'owner') {
      const storefront = this.requireStorefront(storefrontId);

      const updated = {
        ...storefront, ownerRatingAverage: summary.average, ownerRatingCount: summary.count,
        updatedAt: new Date().toISOString(),
      };
      this.saveStorefront(updated);
      await this.persistStorefront(updated);
      return;
    }

    const product = this.products.get(targetId);

    if (product) {
      const updated = this.withInventoryFields({
        ...product, ratingAverage: summary.average, ratingCount: summary.count,
        updatedAt: new Date().toISOString(),
      });
      this.products.set(targetId, updated);
      await this.persistProduct(updated, product);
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

  private saveStorefront(storefront: StorefrontRecord): void {
    this.storefronts.set(storefront.id, Object.freeze({ ...storefront }));
  }

  private isQuarantinedDemoStore(storefront: StorefrontRecord): boolean {
    return storefront.ownerId === 'owner:demo' || storefront.id === 'storefront_default';
  }

  private pharmacyGuardsApply(
    storefront: StorefrontRecord,
    products: ReadonlyArray<StorefrontProduct>,
  ): boolean {
    return storefront.type === 'pharmacy'
      || this.isQuarantinedDemoStore(storefront)
      || products.some((product) => product.requiresNafdacVerification || product.requiresPrescription);
  }

  private assertPharmacySalePermitted(
    storefront: StorefrontRecord,
    products: ReadonlyArray<StorefrontProduct>,
  ): void {
    if (!this.pharmacyGuardsApply(storefront, products)) {
      return;
    }
    if (this.isQuarantinedDemoStore(storefront)) {
      throw new Error('Demo pharmacy owner cannot skip NAFDAC, prescription, or dispense guards');
    }
    const db = this.prisma as any;
    if (!db?.$transaction || !db?.order?.create) {
      throw new Error('Pharmacy NAFDAC, prescription, and dispense guards cannot be skipped');
    }
  }

  requiresPrescriptionDispense(orderId: string): boolean {
    const order = this.orders.get(orderId);
    if (!order) {
      throw new Error('Storefront order not found');
    }
    return this.requiresDispenseAuthority(order);
  }

  private requiresDispenseAuthority(order: StorefrontOrder): boolean {
    if (order.prescriptionId?.trim()) {
      return true;
    }
    return order.items.some((item) => this.products.get(item.productId)?.requiresPrescription === true);
  }

  private assertDispenseAuthority(actorId?: string, actorRole?: string): void {
    const db = this.prisma as any;
    if (!db?.$transaction || !actorId || (actorRole !== 'pharmacist' && actorRole !== 'admin')) {
      throw new Error('Only an authenticated pharmacist or administrator can dispense prescription orders');
    }
  }

  private orderStatusFromRow(status: string): StorefrontOrderStatus {
    if (status === 'completed') return 'fulfilled';
    if (status === 'cancelled') return 'cancelled';
    if (status === 'paid') return 'paid';
    if (status === 'processing' || status === 'shipped') return 'processing';
    return 'pending_payment';
  }

  private orderStatusFromStored(stored: unknown, rowStatus: string): StorefrontOrderStatus {
    if (
      stored === 'pending_payment' ||
      stored === 'paid' ||
      stored === 'processing' ||
      stored === 'fulfilled' ||
      stored === 'cancelled'
    ) {
      return stored;
    }
    return this.orderStatusFromRow(rowStatus);
  }

  private hydrateInventoryReservationStatus(
    status: StorefrontOrderStatus,
  ): 'reserved' | 'released' | 'fulfilled' {
    if (status === 'fulfilled') return 'fulfilled';
    if (status === 'cancelled') return 'released';
    return 'reserved';
  }

  private reserveOrderInventory(
    storefrontId: string,
    items: ReadonlyArray<StorefrontOrderItem>,
  ): void {
    this.assertCumulativeAvailableStock(storefrontId, items);

    items.forEach((item) => {
      const product = this.requireSellableProduct(storefrontId, item.productId);

      this.assertAvailableStock(product, item.quantity);
      this.products.set(
        product.id,
        this.withInventoryFields({
          ...product,
          reservedStock: product.reservedStock + item.quantity,
          updatedAt: new Date().toISOString(),
        }),
      );
    });
  }

  private assertCumulativeAvailableStock(
    storefrontId: string,
    items: ReadonlyArray<Pick<StorefrontOrderItem, 'productId' | 'quantity'>>,
  ): void {
    const requestedByProduct = new Map<string, number>();

    items.forEach((item) => {
      requestedByProduct.set(
        item.productId,
        (requestedByProduct.get(item.productId) || 0) + item.quantity,
      );
    });

    requestedByProduct.forEach((quantity, productId) => {
      const product = this.requireSellableProduct(storefrontId, productId);

      this.assertAvailableStock(product, quantity);
    });
  }

  private releaseOrderInventory(order: StorefrontOrder): void {
    order.items.forEach((item) => {
      const product = this.requireProductRecord(order.storefrontId, item.productId);
      const reservedStock = Math.max(0, product.reservedStock - item.quantity);

      this.products.set(
        product.id,
        this.withInventoryFields({
          ...product,
          reservedStock,
          updatedAt: new Date().toISOString(),
        }),
      );
    });
  }

  private fulfillOrderInventory(order: StorefrontOrder): void {
    order.items.forEach((item) => {
      const product = this.requireProductRecord(order.storefrontId, item.productId);
      const reservedStock = Math.max(0, product.reservedStock - item.quantity);
      const stock = Math.max(0, product.stock - item.quantity);

      this.products.set(
        product.id,
        this.withInventoryFields({
          ...product,
          stock,
          reservedStock,
          updatedAt: new Date().toISOString(),
        }),
      );
    });
  }

  private nextInventoryReservationStatus(
    order: StorefrontOrder,
    nextStatus: StorefrontOrderStatus,
  ): 'reserved' | 'released' | 'fulfilled' {
    if (order.inventoryReservationStatus === 'fulfilled') {
      return 'fulfilled';
    }

    if (nextStatus === 'cancelled') {
      return 'released';
    }

    if (nextStatus === 'fulfilled') {
      return 'fulfilled';
    }

    return order.inventoryReservationStatus;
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
      requiresPrescription: product.requiresPrescription,
      requiresNafdacVerification: product.requiresNafdacVerification,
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

  private calculateSettlement(totalAmount: number): StorefrontOrder['settlement'] {
    const platformAmount = this.roundMoney(totalAmount * 0.4);

    return Object.freeze({
      platformAmount,
      merchantAmount: this.roundMoney(totalAmount - platformAmount),
      platformPercentage: 40,
      merchantPercentage: 60,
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
    _input: AddProductInput,
    _requiresNafdacVerification: boolean,
  ): ProductApprovalStatus {
    // Product owners may request review, but must never approve their own listings.
    // Every newly created product remains unavailable until an administrator reviews it.
    return 'pending';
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

  private cleanDistrict(value?: string): string | undefined {
    const normalized = `${value || ''}`.trim().toLowerCase();
    return normalized || undefined;
  }

  private roundMoney(amount: number): number {
    return Math.round(amount * 100) / 100;
  }

  private createId(prefix: string): string {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}
