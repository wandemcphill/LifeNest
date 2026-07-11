import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../common/auth/roles';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StorefrontOrderStatus, StorefrontRecord, StorefrontService } from './storefront.service';

// Storefronts had NO authorization at all — any caller could manage any
// storefront's products/inventory/orders, or act as any other customer's cart.
// Every mutating route below now requires sign-in plus either storefront
// ownership or matching the acting customer/user id.
@UseGuards(JwtAuthGuard)
@Controller('storefronts')
export class StorefrontsController {
  constructor(private readonly storefronts: StorefrontService) {}

  @Get('rules/tipping')
  tippingRule() {
    return {
      storesCanReceiveTips: this.storefronts.canReceiveTips(),
      rule: 'Stores cannot receive tips; use storefront orders instead.',
    };
  }

  @Get()
  listStorefronts() {
    return this.storefronts.listStorefronts();
  }

  @Get('mine')
  myStorefronts(@CurrentUser() currentUser?: RequestUser) {
    if (!currentUser?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    return this.storefronts.listStorefronts(currentUser.id);
  }

  @Post()
  createStorefront(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    if (!currentUser?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    // Never trust a caller-supplied ownerId — the creator of the storefront is
    // always the signed-in caller.
    return this.storefronts.createStorefront({ ...body, ownerId: currentUser.id });
  }

  @Get(':id')
  getStorefront(@Param('id') storefrontId: string) {
    return this.storefronts.getStorefront(storefrontId);
  }

  @Post(':id/products')
  addProduct(
    @Param('id') storefrontId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    this.assertOwner(storefrontId, currentUser);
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
  ) {
    return this.storefronts.listCatalog(storefrontId, {
      includeUnapproved: this.truthy(includeUnapproved),
      includeInactive: this.truthy(includeInactive),
    });
  }

  @Patch(':id/products/:productId/approval')
  updateProductApproval(
    @Param('id') storefrontId: string,
    @Param('productId') productId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    this.assertOwner(storefrontId, currentUser);
    return this.storefronts.updateProductApproval(storefrontId, productId, body);
  }

  @Patch(':id/products/:productId/inventory')
  updateInventory(
    @Param('id') storefrontId: string,
    @Param('productId') productId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    this.assertOwner(storefrontId, currentUser);
    return this.storefronts.updateInventory(storefrontId, productId, {
      ...body,
      stock: body.stock === undefined ? undefined : Number(body.stock),
      stockDelta: body.stockDelta === undefined ? undefined : Number(body.stockDelta),
      lowStockThreshold:
        body.lowStockThreshold === undefined ? undefined : Number(body.lowStockThreshold),
    });
  }

  @Get(':id/inventory')
  listInventory(@Param('id') storefrontId: string, @CurrentUser() currentUser?: RequestUser) {
    // Internal stock counts/cost data — owner only, not public catalog data.
    this.assertOwner(storefrontId, currentUser);
    return this.storefronts.listInventory(storefrontId);
  }

  @Post(':id/followers')
  follow(
    @Param('id') storefrontId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const userId = this.assertSelf(body?.userId, currentUser);
    return this.storefronts.followStorefront(storefrontId, userId);
  }

  @Delete(':id/followers/:userId')
  unfollow(
    @Param('id') storefrontId: string,
    @Param('userId') userId: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    this.assertSelf(userId, currentUser);
    return this.storefronts.unfollowStorefront(storefrontId, userId);
  }

  @Get(':id/followers')
  listFollowers(@Param('id') storefrontId: string) {
    return this.storefronts.listFollowers(storefrontId);
  }

  @Post(':id/ratings')
  rateStore(
    @Param('id') storefrontId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const userId = this.assertSelf(body?.userId, currentUser);
    return this.storefronts.rateStorefront(storefrontId, userId, Number(body.score), body.comment);
  }

  @Post(':id/products/:productId/ratings')
  rateProduct(
    @Param('id') storefrontId: string,
    @Param('productId') productId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const userId = this.assertSelf(body?.userId, currentUser);
    return this.storefronts.rateProduct(storefrontId, productId, userId, Number(body.score), body.comment);
  }

  @Post(':id/owner-ratings')
  rateOwner(
    @Param('id') storefrontId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const userId = this.assertSelf(body?.userId, currentUser);
    return this.storefronts.rateOwner(storefrontId, userId, Number(body.score), body.comment);
  }

  @Get(':id/ratings')
  getRatingSummary(@Param('id') storefrontId: string) {
    return this.storefronts.getRatingSummary(storefrontId);
  }

  @Get(':id/cart')
  getCart(
    @Param('id') storefrontId: string,
    @Query('customerId') customerId: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const resolvedCustomerId = this.assertSelf(customerId, currentUser);
    return this.storefronts.getCart(storefrontId, resolvedCustomerId);
  }

  @Post(':id/cart/items')
  addCartItem(
    @Param('id') storefrontId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const customerId = this.assertSelf(body?.customerId, currentUser);
    return this.storefronts.addCartItem({
      storefrontId,
      customerId,
      productId: body.productId,
      quantity: Number(body.quantity),
    });
  }

  @Patch(':id/cart/items/:productId')
  updateCartItem(
    @Param('id') storefrontId: string,
    @Param('productId') productId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const customerId = this.assertSelf(body?.customerId, currentUser);
    return this.storefronts.updateCartItem({
      storefrontId,
      productId,
      customerId,
      quantity: Number(body.quantity),
    });
  }

  @Delete(':id/cart')
  clearCart(
    @Param('id') storefrontId: string,
    @Query('customerId') customerId: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const resolvedCustomerId = this.assertSelf(customerId, currentUser);
    return this.storefronts.clearCart(storefrontId, resolvedCustomerId);
  }

  @Post(':id/cart/checkout')
  checkoutCart(
    @Param('id') storefrontId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const customerId = this.assertSelf(body?.customerId, currentUser);
    return this.storefronts.createOrderFromCart({
      ...body,
      storefrontId,
      customerId,
      logisticsFee: body.logisticsFee === undefined ? undefined : Number(body.logisticsFee),
      tipAmount: body.tipAmount === undefined ? undefined : Number(body.tipAmount),
    });
  }

  @Post(':id/orders')
  createOrder(
    @Param('id') storefrontId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const customerId = this.assertSelf(body?.customerId, currentUser);
    return this.storefronts.createOrder({
      ...body,
      storefrontId,
      customerId,
      logisticsFee: body.logisticsFee === undefined ? undefined : Number(body.logisticsFee),
      tipAmount: body.tipAmount === undefined ? undefined : Number(body.tipAmount),
    });
  }

  @Get(':id/orders')
  listOrders(@Param('id') storefrontId: string, @CurrentUser() currentUser?: RequestUser) {
    this.assertOwner(storefrontId, currentUser);
    return this.storefronts.listOrders(storefrontId);
  }

  @Get('orders/:orderId')
  getOrder(@Param('orderId') orderId: string, @CurrentUser() currentUser?: RequestUser) {
    if (!currentUser?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    const order = this.storefronts.getOrder(orderId);
    const isCustomer = order.customerId === currentUser.id;
    const isOwner =
      !isCustomer &&
      this.storefronts.getStorefront(order.storefrontId).ownerId === currentUser.id;
    if (!isCustomer && !isOwner && !canManageSecurity(currentUser.role)) {
      throw new ForbiddenException('You cannot view this order.');
    }
    return order;
  }

  @Get('products/:productId')
  getProduct(@Param('productId') productId: string) {
    return this.storefronts.getProduct(productId);
  }

  @Post('orders/:orderId/status')
  updateOrderStatus(
    @Param('orderId') orderId: string,
    @Body('status') status: StorefrontOrderStatus,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const order = this.storefronts.getOrder(orderId);
    this.assertOwner(order.storefrontId, currentUser);
    return this.storefronts.updateOrderStatus(orderId, status);
  }

  @Patch('orders/:orderId/logistics')
  updateOrderLogistics(
    @Param('orderId') orderId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const order = this.storefronts.getOrder(orderId);
    this.assertOwner(order.storefrontId, currentUser);
    return this.storefronts.updateOrderLogistics(orderId, {
      ...body,
      logisticsFee: body.logisticsFee === undefined ? undefined : Number(body.logisticsFee),
    });
  }

  private truthy(value?: string): boolean {
    return value === 'true' || value === '1' || value === 'yes';
  }

  private assertOwner(storefrontId: string, currentUser?: RequestUser): StorefrontRecord {
    if (!currentUser?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    const storefront = this.storefronts.getStorefront(storefrontId);
    if (storefront.ownerId !== currentUser.id && !canManageSecurity(currentUser.role)) {
      throw new ForbiddenException('You do not own this storefront.');
    }
    return storefront;
  }

  // Some routes act on behalf of a customer/user identified by a body/query
  // field rather than a path param (e.g. cart operations). Never trust that
  // field as-is — it must match the signed-in caller (or an admin). Returns
  // the authoritative id to use.
  private assertSelf(providedUserId: string | undefined, currentUser?: RequestUser): string {
    if (!currentUser?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    if (providedUserId && providedUserId !== currentUser.id && !canManageSecurity(currentUser.role)) {
      throw new ForbiddenException('You cannot act on behalf of another user.');
    }
    return currentUser.id;
  }
}
