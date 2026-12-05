import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { StorefrontOrderStatus, StorefrontService } from './storefront.service';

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
  listStorefronts(@Query('district') district?: string) {
    return this.storefronts.listStorefronts(district);
  }

  @Post()
  createStorefront(@Body() body: any) {
    return this.storefronts.createStorefront(body);
  }

  @Get(':id')
  getStorefront(@Param('id') storefrontId: string) {
    return this.storefronts.getStorefront(storefrontId);
  }

  @Post(':id/products')
  addProduct(@Param('id') storefrontId: string, @Body() body: any) {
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
  ) {
    return this.storefronts.updateProductApproval(storefrontId, productId, body);
  }

  @Patch(':id/products/:productId/inventory')
  updateInventory(
    @Param('id') storefrontId: string,
    @Param('productId') productId: string,
    @Body() body: any,
  ) {
    return this.storefronts.updateInventory(storefrontId, productId, {
      ...body,
      stock: body.stock === undefined ? undefined : Number(body.stock),
      stockDelta: body.stockDelta === undefined ? undefined : Number(body.stockDelta),
      lowStockThreshold:
        body.lowStockThreshold === undefined ? undefined : Number(body.lowStockThreshold),
    });
  }

  @Get(':id/inventory')
  listInventory(@Param('id') storefrontId: string) {
    return this.storefronts.listInventory(storefrontId);
  }

  @Post(':id/followers')
  follow(@Param('id') storefrontId: string, @Body() body: any) {
    return this.storefronts.followStorefront(storefrontId, body.userId);
  }

  @Delete(':id/followers/:userId')
  unfollow(@Param('id') storefrontId: string, @Param('userId') userId: string) {
    return this.storefronts.unfollowStorefront(storefrontId, userId);
  }

  @Get(':id/followers')
  listFollowers(@Param('id') storefrontId: string) {
    return this.storefronts.listFollowers(storefrontId);
  }

  @Post(':id/ratings')
  rateStore(@Param('id') storefrontId: string, @Body() body: any) {
    return this.storefronts.rateStorefront(
      storefrontId,
      body.userId,
      Number(body.score),
      body.comment,
    );
  }

  @Post(':id/products/:productId/ratings')
  rateProduct(
    @Param('id') storefrontId: string,
    @Param('productId') productId: string,
    @Body() body: any,
  ) {
    return this.storefronts.rateProduct(
      storefrontId,
      productId,
      body.userId,
      Number(body.score),
      body.comment,
    );
  }

  @Post(':id/owner-ratings')
  rateOwner(@Param('id') storefrontId: string, @Body() body: any) {
    return this.storefronts.rateOwner(
      storefrontId,
      body.userId,
      Number(body.score),
      body.comment,
    );
  }

  @Get(':id/ratings')
  getRatingSummary(@Param('id') storefrontId: string) {
    return this.storefronts.getRatingSummary(storefrontId);
  }

  @Get(':id/cart')
  getCart(@Param('id') storefrontId: string, @Query('customerId') customerId: string) {
    return this.storefronts.getCart(storefrontId, customerId);
  }

  @Post(':id/cart/items')
  addCartItem(@Param('id') storefrontId: string, @Body() body: any) {
    return this.storefronts.addCartItem({
      storefrontId,
      customerId: body.customerId,
      productId: body.productId,
      quantity: Number(body.quantity),
    });
  }

  @Patch(':id/cart/items/:productId')
  updateCartItem(
    @Param('id') storefrontId: string,
    @Param('productId') productId: string,
    @Body() body: any,
  ) {
    return this.storefronts.updateCartItem({
      storefrontId,
      productId,
      customerId: body.customerId,
      quantity: Number(body.quantity),
    });
  }

  @Delete(':id/cart')
  clearCart(@Param('id') storefrontId: string, @Query('customerId') customerId: string) {
    return this.storefronts.clearCart(storefrontId, customerId);
  }

  @Post(':id/cart/checkout')
  checkoutCart(@Param('id') storefrontId: string, @Body() body: any) {
    return this.storefronts.createOrderFromCart({
      ...body,
      storefrontId,
      logisticsFee: body.logisticsFee === undefined ? undefined : Number(body.logisticsFee),
      tipAmount: body.tipAmount === undefined ? undefined : Number(body.tipAmount),
    });
  }

  @Post(':id/orders')
  createOrder(@Param('id') storefrontId: string, @Body() body: any) {
    return this.storefronts.createOrder({
      ...body,
      storefrontId,
      logisticsFee: body.logisticsFee === undefined ? undefined : Number(body.logisticsFee),
      tipAmount: body.tipAmount === undefined ? undefined : Number(body.tipAmount),
    });
  }

  @Get(':id/orders')
  listOrders(@Param('id') storefrontId: string) {
    return this.storefronts.listOrders(storefrontId);
  }

  @Post('orders/:orderId/status')
  updateOrderStatus(
    @Param('orderId') orderId: string,
    @Body('status') status: StorefrontOrderStatus,
  ) {
    return this.storefronts.updateOrderStatus(orderId, status);
  }

  @Patch('orders/:orderId/logistics')
  updateOrderLogistics(@Param('orderId') orderId: string, @Body() body: any) {
    return this.storefronts.updateOrderLogistics(orderId, {
      ...body,
      logisticsFee: body.logisticsFee === undefined ? undefined : Number(body.logisticsFee),
    });
  }

  private truthy(value?: string): boolean {
    return value === 'true' || value === '1' || value === 'yes';
  }
}
