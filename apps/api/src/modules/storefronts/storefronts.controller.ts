import { Body, Controller, Delete, ForbiddenException, Get, Optional, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { ConsultationService } from '../consultations/consultation.service';
import { Roles } from '../../common/decorators/roles.decorator';
import { StorefrontOrderStatus, StorefrontService } from './storefront.service';

@Controller('storefronts')
export class StorefrontsController {
  constructor(
    private readonly storefronts: StorefrontService,
    @Optional() private readonly consultations?: ConsultationService,
  ) {}

  @Get('rules/tipping')
  tippingRule() {
    return {
      storesCanReceiveTips: this.storefronts.canReceiveTips(),
      rule: 'Stores cannot receive tips; use storefront orders instead.',
    };
  }

  @Get()
  listStorefronts(@Query('district') district?: string) {
    return this.storefronts.listStorefronts(district);
  }

  @Post()
  createStorefront(@Body() body: any, @CurrentUser() user: RequestUser) {
    return this.storefronts.createStorefront({ name: body.name, type: body.type, district: body.district, ownerId: user.id, verified: false });
  }

  @Get(':id')
  getStorefront(@Param('id') storefrontId: string) {
    return this.storefronts.getStorefront(storefrontId);
  }

  @Post(':id/products')
  addProduct(@Param('id') storefrontId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    this.assertStorefrontManager(storefrontId, user);
    return this.storefronts.addProduct({
      ...body,
      storefrontId,
      price: Number(body.price),
      stock: body.stock === undefined ? undefined : Number(body.stock),
      lowStockThreshold:
        body.lowStockThreshold === undefined ? undefined : Number(body.lowStockThreshold),
    });
  }

  @Get(':id/products')
  listCatalog(
    @Param('id') storefrontId: string,
    @Query('includeUnapproved') includeUnapproved?: string,
    @Query('includeInactive') includeInactive?: string,
    @CurrentUser() user?: RequestUser,
  ) {
    const requestsPrivateCatalog =
      this.truthy(includeUnapproved) || this.truthy(includeInactive);
    if (requestsPrivateCatalog) {
      if (!user) throw new ForbiddenException('Sign-in is required to view private catalog entries.');
      this.assertStorefrontManager(storefrontId, user);
    }
    return this.storefronts.listCatalog(storefrontId, {
      includeUnapproved: requestsPrivateCatalog && this.truthy(includeUnapproved),
      includeInactive: requestsPrivateCatalog && this.truthy(includeInactive),
    });
  }

  @Patch(':id/products/:productId/approval')
  @Roles('admin')
  updateProductApproval(
    @Param('id') storefrontId: string,
    @Param('productId') productId: string,
    @Body() body: any,
  ) {
    return this.storefronts.updateProductApproval(storefrontId, productId, body);
  }

  @Patch(':id/products/:productId/inventory')
  updateInventory(
    @Param('id') storefrontId: string,
    @Param('productId') productId: string,
    @Body() body: any,
    @CurrentUser() user: RequestUser,
  ) {
    this.assertStorefrontManager(storefrontId, user);
    return this.storefronts.updateInventory(storefrontId, productId, {
      ...body,
      stock: body.stock === undefined ? undefined : Number(body.stock),
      stockDelta: body.stockDelta === undefined ? undefined : Number(body.stockDelta),
      lowStockThreshold:
        body.lowStockThreshold === undefined ? undefined : Number(body.lowStockThreshold),
    });
  }

  @Get(':id/inventory')
  listInventory(@Param('id') storefrontId: string, @CurrentUser() user: RequestUser) {
    this.assertStorefrontManager(storefrontId, user);
    return this.storefronts.listInventory(storefrontId);
  }

  @Post(':id/followers')
  follow(@Param('id') storefrontId: string, @CurrentUser() user: RequestUser) {
    return this.storefronts.followStorefront(storefrontId, user.id);
  }

  @Delete(':id/followers/:userId')
  unfollow(@Param('id') storefrontId: string, @CurrentUser() user: RequestUser) {
    return this.storefronts.unfollowStorefront(storefrontId, user.id);
  }

  @Get(':id/followers')
  listFollowers(@Param('id') storefrontId: string) {
    return this.storefronts.listFollowers(storefrontId);
  }

  @Post(':id/ratings')
  rateStore(@Param('id') storefrontId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    return this.storefronts.rateStorefront(
      storefrontId,
      user.id,
      Number(body.score),
      body.comment,
    );
  }

  @Post(':id/products/:productId/ratings')
  rateProduct(
    @Param('id') storefrontId: string,
    @Param('productId') productId: string,
    @Body() body: any,
    @CurrentUser() user: RequestUser,
  ) {
    return this.storefronts.rateProduct(
      storefrontId,
      productId,
      user.id,
      Number(body.score),
      body.comment,
    );
  }

  @Post(':id/owner-ratings')
  rateOwner(@Param('id') storefrontId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    return this.storefronts.rateOwner(
      storefrontId,
      user.id,
      Number(body.score),
      body.comment,
    );
  }

  @Get(':id/ratings')
  getRatingSummary(@Param('id') storefrontId: string) {
    return this.storefronts.getRatingSummary(storefrontId);
  }

  @Get(':id/cart')
  getCart(@Param('id') storefrontId: string, @CurrentUser() user: RequestUser) {
    return this.storefronts.getCart(storefrontId, user.id);
  }

  @Post(':id/cart/items')
  addCartItem(@Param('id') storefrontId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    return this.storefronts.addCartItem({
      storefrontId,
      customerId: user.id,
      productId: body.productId,
      quantity: Number(body.quantity),
    });
  }

  @Patch(':id/cart/items/:productId')
  updateCartItem(
    @Param('id') storefrontId: string,
    @Param('productId') productId: string,
    @Body() body: any,
    @CurrentUser() user: RequestUser,
  ) {
    return this.storefronts.updateCartItem({
      storefrontId,
      productId,
      customerId: user.id,
      quantity: Number(body.quantity),
    });
  }

  @Delete(':id/cart')
  clearCart(@Param('id') storefrontId: string, @CurrentUser() user: RequestUser) {
    return this.storefronts.clearCart(storefrontId, user.id);
  }

  @Post(':id/cart/checkout')
  checkoutCart(@Param('id') storefrontId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    return this.storefronts.createOrderFromCart({
      ...body,
      customerId: user.id,
      storefrontId,
      logisticsFee: body.logisticsFee === undefined ? undefined : Number(body.logisticsFee),
      tipAmount: body.tipAmount === undefined ? undefined : Number(body.tipAmount),
    });
  }

  @Post(':id/orders')
  createOrder(@Param('id') storefrontId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    return this.storefronts.createOrder({
      ...body,
      customerId: user.id,
      storefrontId,
      logisticsFee: body.logisticsFee === undefined ? undefined : Number(body.logisticsFee),
      tipAmount: body.tipAmount === undefined ? undefined : Number(body.tipAmount),
    });
  }

  @Get(':id/orders')
  listOrders(@Param('id') storefrontId: string, @CurrentUser() user: RequestUser) {
    this.assertStorefrontManager(storefrontId, user);
    return this.storefronts.listOrders(storefrontId);
  }

  @Get('orders/mine')
  listMyOrders(@CurrentUser() user: RequestUser) {
    return this.storefronts.listOrdersForCustomer(user.id);
  }

  @Get('orders/:orderId/status')
  getOrderStatus(@Param('orderId') orderId: string, @CurrentUser() user: RequestUser) {
    this.assertOrderReader(orderId, user);
    return this.storefronts.getOrder(orderId);
  }

  @Get('orders/:orderId')
  getOrder(@Param('orderId') orderId: string, @CurrentUser() user: RequestUser) {
    this.assertOrderReader(orderId, user);
    return this.storefronts.getOrder(orderId);
  }

  @Post('orders/:orderId/payment-reference')
  async attachPaymentReference(
    @Param('orderId') orderId: string,
    @Body() body: any,
    @CurrentUser() user: RequestUser,
  ) {
    try {
      return await this.storefronts.attachPaymentReference(
        orderId,
        user.id,
        `${body?.paymentReference || ''}`.trim(),
      );
    } catch (error: any) {
      const message = `${error?.message || error || ''}`;
      if (/only the order buyer/i.test(message) || /not found/i.test(message)) {
        throw new ForbiddenException('Storefront order access denied.');
      }
      throw error;
    }
  }

  @Post('orders/:orderId/cancel')
  async cancelPendingOrder(@Param('orderId') orderId: string, @CurrentUser() user: RequestUser) {
    try {
      return await this.storefronts.cancelPendingOrderByBuyer(orderId, user.id);
    } catch (error: any) {
      const message = `${error?.message || error || ''}`;
      if (/only the order buyer/i.test(message) || /not found/i.test(message)) {
        throw new ForbiddenException('Storefront order access denied.');
      }
      throw error;
    }
  }

  @Post('orders/:orderId/status')
  async updateOrderStatus(
    @Param('orderId') orderId: string,
    @Body('status') status: StorefrontOrderStatus,
    @CurrentUser() user: RequestUser,
  ) {
    this.assertOrderManager(orderId, user);
    if (status === 'paid') {
      throw new ForbiddenException(
        'Storefront payment is recorded only by the payment settlement path.',
      );
    }
    if (status === 'fulfilled') {
      this.assertOrderFulfillmentAuthority(orderId, user);
    }
    const updated = await this.storefronts.updateOrderStatus(orderId, status, user.id, user.role);
    if (status === 'fulfilled' && updated.prescriptionId) {
      this.consultations?.applyPharmacyDispense(updated.prescriptionId, {
        orderId: updated.id,
        pharmacyId: updated.storefrontId,
        pharmacistId: user.id,
        dispensedAt: updated.updatedAt,
      });
    }
    return updated;
  }

  @Patch('orders/:orderId/logistics')
  updateOrderLogistics(@Param('orderId') orderId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    this.assertOrderManager(orderId, user);
    return this.storefronts.updateOrderLogistics(orderId, {
      ...body,
      logisticsFee: body.logisticsFee === undefined ? undefined : Number(body.logisticsFee),
    });
  }

  private assertStorefrontManager(storefrontId: string, user: RequestUser) {
    if (user.role === 'admin') return;
    const storefront = this.storefronts.getStorefront(storefrontId);
    if (storefront.ownerId !== user.id) throw new ForbiddenException('Only the storefront owner can manage this storefront.');
  }

  private requireOrder(orderId: string) {
    try {
      return this.storefronts.getOrder(orderId);
    } catch {
      throw new ForbiddenException('Storefront order access denied.');
    }
  }

  private assertOrderManager(orderId: string, user: RequestUser) {
    if (user.role === 'admin') return;
    const order = this.requireOrder(orderId);
    this.assertStorefrontManager(order.storefrontId, user);
  }

  private assertOrderReader(orderId: string, user: RequestUser) {
    if (user.role === 'admin') return;
    const order = this.requireOrder(orderId);
    if (order.customerId === user.id) return;
    this.assertStorefrontManager(order.storefrontId, user);
  }

  private assertOrderFulfillmentAuthority(orderId: string, user: RequestUser) {
    if (user.role === 'admin') return;
    const order = this.requireOrder(orderId);
    const storefront = this.storefronts.getStorefront(order.storefrontId);
    const isOwner = storefront.ownerId === user.id;
    const isPharmacist = user.role === 'pharmacist';
    if (this.storefronts.requiresPrescriptionDispense(orderId)) {
      // Rx fulfill: pharmacist who owns the pharmacy, or admin (handled above).
      if (!(isOwner && isPharmacist)) {
        throw new ForbiddenException(
          'Only an authenticated pharmacist who owns this pharmacy can dispense prescription orders.',
        );
      }
      return;
    }
    if (!isOwner) {
      throw new ForbiddenException('Only the storefront owner can fulfill this order.');
    }
  }

  private truthy(value?: string): boolean {
    return value === 'true' || value === '1' || value === 'yes';
  }
}
