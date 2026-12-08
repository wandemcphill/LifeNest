import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../data/storefront_cart_repository.dart';

class StorefrontDirectoryScreen extends StatefulWidget {
  const StorefrontDirectoryScreen({super.key, this.repository});

  final StorefrontCartRepository? repository;

  @override
  State<StorefrontDirectoryScreen> createState() =>
      _StorefrontDirectoryScreenState();
}

class _StorefrontDirectoryScreenState extends State<StorefrontDirectoryScreen> {
  late Future<_StorefrontDirectoryBoard> _board = _load();

  Future<_StorefrontDirectoryBoard> _load() async {
    final repository = widget.repository;
    if (repository == null) {
      return const _StorefrontDirectoryBoard(
        storesError: 'Storefronts could not be loaded.',
        ordersError: 'Orders could not be loaded.',
      );
    }

    List<StorefrontSummary> stores = const <StorefrontSummary>[];
    String? storesError;
    try {
      stores = await repository.listStorefronts();
    } catch (_) {
      storesError = 'The storefront directory could not be loaded.';
    }

    List<StorefrontOrderSnapshot> orders = const <StorefrontOrderSnapshot>[];
    String? ordersError;
    try {
      orders = await repository.listMyOrders();
    } catch (_) {
      ordersError = 'Your orders could not be loaded.';
    }

    return _StorefrontDirectoryBoard(
      stores: stores,
      storesError: storesError,
      orders: orders,
      ordersError: ordersError,
    );
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<_StorefrontDirectoryBoard>(
      future: _board,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }

        final board = snapshot.data ??
            const _StorefrontDirectoryBoard(
              storesError: 'Storefronts could not be loaded.',
              ordersError: 'Orders could not be loaded.',
            );
        return ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: [
            const LifeNestPageHeader(
              title: 'Storefronts',
              line: 'Open stores that already have a real catalog route.',
            ),
            const SizedBox(height: 16),
            if (board.storesError != null)
              LifeNestStatusMessage(
                title: 'Storefronts unavailable',
                body: board.storesError!,
              )
            else if (board.stores.isEmpty)
              const LifeNestStatusMessage(
                title: 'No storefronts',
                body: 'No storefronts are available right now.',
              )
            else
              for (final store in board.stores)
                LifeNestRecordCard(
                  title: store.name,
                  detail: store.id,
                  onTap: () {
                    Navigator.of(context).pushNamed(
                      '/storefronts/${Uri.encodeComponent(store.id)}/catalog',
                    );
                  },
                ),
            const SizedBox(height: 24),
            const LifeNestPageHeader(
              title: 'My orders',
              line: 'Orders returned by the storefront API for this member.',
            ),
            const SizedBox(height: 12),
            if (board.ordersError != null)
              LifeNestStatusMessage(
                title: 'Orders unavailable',
                body: board.ordersError!,
              )
            else if (board.orders.isEmpty)
              const LifeNestStatusMessage(
                title: 'No orders',
                body: 'No orders were returned for this member.',
              )
            else
              for (final order in board.orders)
                LifeNestRecordCard(
                  title: order.status.isEmpty ? 'No status recorded' : order.status,
                  detail:
                      '${order.id} · ${order.totalAmount} ${order.currency}'.trim(),
                  onTap: order.id.trim().isEmpty
                      ? null
                      : () {
                          Navigator.of(context).pushNamed(
                            '/orders/${Uri.encodeComponent(order.id)}/status',
                          );
                        },
                ),
          ],
        );
      },
    );
  }
}

class _StorefrontDirectoryBoard {
  const _StorefrontDirectoryBoard({
    this.stores = const <StorefrontSummary>[],
    this.storesError,
    this.orders = const <StorefrontOrderSnapshot>[],
    this.ordersError,
  });

  final List<StorefrontSummary> stores;
  final String? storesError;
  final List<StorefrontOrderSnapshot> orders;
  final String? ordersError;
}

class StorefrontCatalogScreen extends StatefulWidget {
  const StorefrontCatalogScreen({
    super.key,
    required this.storefrontId,
    this.repository,
    this.customerId,
  });

  final String storefrontId;
  final StorefrontCartRepository? repository;
  final String? customerId;

  @override
  State<StorefrontCatalogScreen> createState() => _StorefrontCatalogScreenState();
}

class _StorefrontCatalogScreenState extends State<StorefrontCatalogScreen> {
  late Future<_CatalogBoard> _board = _load();

  Future<_CatalogBoard> _load() async {
    final repository = widget.repository;
    final storefrontId = widget.storefrontId.trim();
    if (repository == null || storefrontId.isEmpty) {
      return const _CatalogBoard(error: 'Catalog could not be opened.');
    }

    try {
      final stores = await repository.listStorefronts();
      final store = stores.where((item) => item.id == storefrontId).firstOrNull;
      final products = await repository.listCatalog(storefrontId);
      return _CatalogBoard(
        storeName: store?.name ?? storefrontId,
        products: products,
      );
    } catch (_) {
      return const _CatalogBoard(error: 'The catalog could not be loaded.');
    }
  }

  Future<void> _follow() async {
    final repository = widget.repository;
    if (repository == null) {
      return;
    }
    try {
      await repository.followStorefront(widget.storefrontId);
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Store follow saved.')),
      );
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('The store could not be followed.')),
      );
    }
  }

  Future<void> _rate(int score) async {
    final repository = widget.repository;
    if (repository == null) {
      return;
    }
    try {
      await repository.rateStorefront(widget.storefrontId, score);
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Rating $score saved.')),
      );
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('The rating could not be saved.')),
      );
    }
  }

  Future<void> _add(StorefrontCatalogItem item) async {
    final repository = widget.repository;
    final customerId = widget.customerId?.trim() ?? '';
    if (repository == null || customerId.isEmpty) {
      return;
    }

    final board = await _board;
    try {
      await repository.addItem(
        storefrontId: widget.storefrontId,
        customerId: customerId,
        productId: item.id,
        storeName: board.storeName,
      );
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('${item.name} added to cart.')),
      );
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('That item could not be added.')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<_CatalogBoard>(
      future: _board,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }

        final board = snapshot.data!;
        if (board.error != null) {
          return LifeNestStatusMessage(
            title: 'Catalog unavailable',
            body: board.error!,
          );
        }

        return ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: [
            LifeNestPageHeader(
              title: board.storeName,
              line: 'Real catalog items available for cart adds.',
            ),
            if (widget.customerId?.trim().isNotEmpty == true) ...[
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  LifeNestButton(
                    key: const ValueKey('storefront-follow'),
                    label: 'Follow store',
                    onPressed: () => _follow(),
                  ),
                  for (final score in [1, 2, 3, 4, 5])
                    LifeNestButton(
                      key: ValueKey('storefront-rate-$score'),
                      label: 'Rate $score',
                      tone: LifeNestButtonTone.quiet,
                      onPressed: () => _rate(score),
                    ),
                ],
              ),
            ],
            const SizedBox(height: 16),
            if (board.products.isEmpty)
              const LifeNestStatusMessage(
                title: 'No products',
                body: 'This storefront has no approved products yet.',
              )
            else
              for (final product in board.products)
                LifeNestRecordCard(
                  title: product.name,
                  detail: '${product.price} ${product.currency}',
                  onTap: widget.customerId?.trim().isNotEmpty == true
                      ? () => _add(product)
                      : null,
                ),
          ],
        );
      },
    );
  }
}

class _CatalogBoard {
  const _CatalogBoard({
    this.storeName = 'Storefront',
    this.products = const <StorefrontCatalogItem>[],
    this.error,
  });

  final String storeName;
  final List<StorefrontCatalogItem> products;
  final String? error;
}

extension<T> on Iterable<T> {
  T? get firstOrNull => isEmpty ? null : first;
}
