import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../data/storefront_cart_repository.dart';

class MemberCartScreen extends StatefulWidget {
  const MemberCartScreen({super.key, this.repository, this.customerId});

  final StorefrontCartRepository? repository;
  final String? customerId;

  @override
  State<MemberCartScreen> createState() => _MemberCartScreenState();
}

class _MemberCartScreenState extends State<MemberCartScreen> {
  late Future<_CartBoard> _board = _load();

  Future<_CartBoard> _load() async {
    final repository = widget.repository;
    final customerId = widget.customerId?.trim() ?? '';
    if (repository == null) {
      return const _CartBoard(error: 'Cart has no storefront repository.');
    }
    if (customerId.isEmpty) {
      return const _CartBoard(error: 'Cart opens after an account id is present.');
    }
    try {
      final stores = await repository.listStorefronts();
      final carts = <StorefrontCartSnapshot>[];
      final catalogs = <String, List<StorefrontCatalogItem>>{};
      for (final store in stores) {
        carts.add(
          await repository.getCart(
            storefrontId: store.id,
            customerId: customerId,
            storeName: store.name,
          ),
        );
        catalogs[store.id] = await repository.listCatalog(store.id);
      }
      return _CartBoard(carts: carts, catalogs: catalogs);
    } catch (_) {
      return const _CartBoard(error: 'The cart could not be loaded.');
    }
  }

  Future<void> _add(StorefrontCartSnapshot cart, StorefrontCatalogItem item) async {
    final repository = widget.repository;
    final customerId = widget.customerId?.trim() ?? '';
    if (repository == null || customerId.isEmpty) {
      return;
    }
    try {
      await repository.addItem(
        storefrontId: cart.storefrontId,
        customerId: customerId,
        productId: item.id,
        storeName: cart.storeName,
      );
      if (!mounted) {
        return;
      }
      setState(() {
        _board = _load();
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('That item could not be added.')),
      );
    }
  }

  Future<void> _setQuantity(
    StorefrontCartSnapshot cart,
    StorefrontCartLine item,
    int quantity,
  ) async {
    final repository = widget.repository;
    final customerId = widget.customerId?.trim() ?? '';
    if (repository == null || customerId.isEmpty) {
      return;
    }
    try {
      if (quantity <= 0) {
        await repository.removeItem(
          storefrontId: cart.storefrontId,
          customerId: customerId,
          productId: item.productId,
          storeName: cart.storeName,
        );
      } else {
        await repository.updateItemQuantity(
          storefrontId: cart.storefrontId,
          customerId: customerId,
          productId: item.productId,
          quantity: quantity,
          storeName: cart.storeName,
        );
      }
      if (!mounted) {
        return;
      }
      setState(() {
        _board = _load();
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('The cart could not be updated.')),
      );
    }
  }

  Future<void> _openCheckout() async {
    final result = await Navigator.of(context).pushNamed('/checkout');
    if (!mounted || result is! String) {
      return;
    }
    final orderId = result.trim();
    if (orderId.isEmpty) {
      return;
    }
    await Navigator.of(context).pushNamed(
      '/orders/${Uri.encodeComponent(orderId)}/status',
    );
  }

  Future<void> _clear(StorefrontCartSnapshot cart) async {
    final repository = widget.repository;
    final customerId = widget.customerId?.trim() ?? '';
    if (repository == null || customerId.isEmpty) {
      return;
    }
    try {
      await repository.clearCart(
        storefrontId: cart.storefrontId,
        customerId: customerId,
      );
      if (!mounted) {
        return;
      }
      setState(() {
        _board = _load();
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('The cart could not be cleared.')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF6F6F2),
      body: FutureBuilder<_CartBoard>(
        future: _board,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          final board = snapshot.data!;
          if (board.error != null) {
            return LifeNestStatusMessage(
              title: 'Cart unavailable',
              body: board.error!,
            );
          }
          final carts = board.carts;
          if (carts.isEmpty) {
            return const LifeNestStatusMessage(
              title: 'No storefronts',
              body: 'No storefront is open, so the cart is empty.',
            );
          }
          final hasItems = carts.any((cart) => cart.items.isNotEmpty);
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
            children: [
              const LifeNestPageHeader(
                title: 'Cart',
                line: 'Items held on open storefronts.',
              ),
              const SizedBox(height: 12),
              LifeNestRecordCard(
                title: hasItems
                    ? 'Continue to checkout'
                    : 'Add items before checkout',
                detail: hasItems
                    ? 'Checkout places an order from this cart. If an order id comes back, order status can be opened. Payment is not completed here.'
                    : 'Browse a storefront catalog, then return here when ready.',
                onTap: hasItems
                    ? () => _openCheckout()
                    : () => Navigator.of(context).pushNamed('/storefronts'),
              ),
              for (final cart in carts) ...[
                const SizedBox(height: 16),
                LifeNestSection(
                  title: cart.storeName,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (cart.items.isEmpty)
                        const LifeNestStatusMessage(
                          title: 'Empty cart',
                          body: 'This storefront cart has no items.',
                        )
                      else ...[
                        for (final item in cart.items)
                          LifeNestRecordCard(
                            title: item.name,
                            detail:
                                '${item.quantity} × ${item.unitPrice} ${cart.currency}',
                            trailing: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text('${item.lineTotal} ${cart.currency}'),
                                const SizedBox(height: 8),
                                Wrap(
                                  spacing: 8,
                                  runSpacing: 8,
                                  children: [
                                    OutlinedButton(
                                      onPressed: item.quantity > 1
                                          ? () => _setQuantity(
                                              cart,
                                              item,
                                              item.quantity - 1,
                                            )
                                          : null,
                                      child: const Text('Less'),
                                    ),
                                    OutlinedButton(
                                      onPressed: () => _setQuantity(
                                        cart,
                                        item,
                                        item.quantity + 1,
                                      ),
                                      child: const Text('More'),
                                    ),
                                    OutlinedButton(
                                      onPressed: () => _setQuantity(cart, item, 0),
                                      child: const Text('Remove'),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        LifeNestRecordCard(
                          title: 'Subtotal',
                          detail: '${cart.subtotalAmount} ${cart.currency}',
                        ),
                        const SizedBox(height: 8),
                        OutlinedButton(
                          onPressed: () => _clear(cart),
                          child: const Text('Clear storefront cart'),
                        ),
                      ],
                      for (final product in board.catalogs[cart.storefrontId] ??
                          const <StorefrontCatalogItem>[])
                        LifeNestRecordCard(
                          title: product.name,
                          detail: '${product.price} ${product.currency} · Add one',
                          onTap: () => _add(cart, product),
                        ),
                    ],
                  ),
                ),
              ],
            ],
          );
        },
      ),
    );
  }
}

class _CartBoard {
  const _CartBoard({this.carts = const [], this.catalogs = const {}, this.error});

  final List<StorefrontCartSnapshot> carts;
  final Map<String, List<StorefrontCatalogItem>> catalogs;
  final String? error;
}
