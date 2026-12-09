import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../storefronts/data/storefront_cart_repository.dart';
import '../../storefronts/ui/product_detail_screen.dart';

const _paper = Color(0xFFF6F6F2);
const _ink = Color(0xFF18181B);

/// HerbalNest home. Product claims are shown as listed and are not gated.
class HerbalNestHomeScreen extends StatefulWidget {
  const HerbalNestHomeScreen({super.key, this.repository, this.onOpenProduct});

  final StorefrontCartRepository? repository;
  final ValueChanged<ProductDetailRecord>? onOpenProduct;

  @override
  State<HerbalNestHomeScreen> createState() => _HerbalNestHomeScreenState();
}

class _HerbalNestHomeScreenState extends State<HerbalNestHomeScreen> {
  late Future<_HerbalCatalog> _products = _load();

  Future<_HerbalCatalog> _load() async {
    final repository = widget.repository;
    if (repository == null) {
      return const _HerbalCatalog(
        offline: true,
        empty: true,
      );
    }

    try {
      final stores = await repository.listStorefronts(district: 'herbalnest');
      final live = <ProductDetailRecord>[];
      final seen = <String>{};
      for (final store in stores.where(_isHerbalDistrictStore)) {
        final items = await repository.listCatalog(store.id);
        for (final item in items) {
          if (item.id.trim().isEmpty || !seen.add(item.id)) {
            continue;
          }
          live.add(
            ProductDetailRecord(
              id: item.id,
              name: item.name.trim().isEmpty ? item.id : item.name,
              claim: item.description,
              price: item.price,
              currency: item.currency,
              storefrontId: item.storefrontId.trim().isNotEmpty
                  ? item.storefrontId
                  : store.id,
              storeName: store.name,
            ),
          );
        }
      }
      return _HerbalCatalog(products: live, empty: live.isEmpty);
    } catch (_) {
      return const _HerbalCatalog(offline: true, empty: true);
    }
  }

  void _open(ProductDetailRecord product) {
    final callback = widget.onOpenProduct;
    if (callback != null) {
      callback(product);
      return;
    }
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ProductDetailScreen(
          productId: product.id,
          storefrontId: product.storefrontId,
          repository: widget.repository,
          initialProduct: product,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: FutureBuilder<_HerbalCatalog>(
          future: _products,
          builder: (context, snapshot) {
            final loading = snapshot.connectionState != ConnectionState.done;
            final catalog = snapshot.data;
            final products = catalog?.products ?? const <ProductDetailRecord>[];
            final offline = catalog?.offline ?? !loading;
            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                const LifeNestPageHeader(
                  title: 'HerbalNest',
                  line:
                      'Traditional remedies, open to browse. Claims are shown as listed.',
                ),
                const SizedBox(height: 16),
                LifeNestStatusMessage(
                  title: loading
                      ? 'Refreshing'
                      : offline
                      ? 'Offline fallback'
                      : products.isEmpty
                      ? 'No herbal listings'
                      : 'Herbal district',
                  body: loading
                      ? 'Loading the herbal district catalog.'
                      : offline
                      ? 'The herbal district catalog could not be loaded. Demo products are not shown as live listings.'
                      : products.isEmpty
                      ? 'No herbal district products were returned. Demo products are not shown as live listings.'
                      : 'Showing herbal district listings only. Demo products are not mixed in.',
                ),
                LifeNestSection(
                  title: 'Remedies',
                  child: products.isEmpty
                      ? const LifeNestStatusMessage(
                          key: ValueKey('herbal-catalog-empty'),
                          title: 'Nothing listed',
                          body:
                              'This catalog is empty. Bundled demo remedies are not shown as live items.',
                        )
                      : Column(
                    children: [
                      for (final product in products)
                        LifeNestRecordCard(
                          key: ValueKey('herbal-product-${product.id}'),
                          kicker: product.storeName,
                          title: product.name,
                          detail: product.claim.trim().isEmpty
                              ? '${product.price} ${product.currency}'
                              : product.claim,
                          trailing: Text(
                            '${product.price} ${product.currency}',
                            style: const TextStyle(color: _ink),
                          ),
                          onTap: () => _open(product),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 8),
                const LifeNestRecordCard(
                  title: 'Claims stay on the page',
                  detail:
                      'HerbalNest lists remedy claims as written. They are not hidden, rewritten, or waiting on a regulatory gate.',
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

/// Older name for the HerbalNest home.
typedef HerbalMarketScreen = HerbalNestHomeScreen;

class _HerbalCatalog {
  const _HerbalCatalog({
    this.products = const [],
    this.offline = false,
    this.empty = false,
  });

  final List<ProductDetailRecord> products;
  final bool offline;
  final bool empty;
}

bool _isHerbalDistrictStore(StorefrontSummary store) {
  final district = store.district.trim().toLowerCase();
  if (district.isNotEmpty) {
    return district == 'herbalnest';
  }
  final name = '${store.id} ${store.name}'.toLowerCase();
  return name.contains('herbal');
}
