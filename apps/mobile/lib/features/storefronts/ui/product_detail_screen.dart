import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../data/storefront_cart_repository.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

/// A catalog product with the seller claim shown as written.
class ProductDetailRecord {
  const ProductDetailRecord({
    required this.id,
    required this.name,
    required this.claim,
    required this.price,
    required this.currency,
    this.storefrontId = 'herbalnest',
    this.storeName = 'HerbalNest',
    this.requiresPrescription = false,
    this.requiresNafdacVerification = false,
  });

  final String id;
  final String name;
  final String claim;
  final num price;
  final String currency;
  final String storefrontId;
  final String storeName;
  final bool requiresPrescription;
  final bool requiresNafdacVerification;

  ProductDetailRecord copyWith({
    String? name,
    String? claim,
    num? price,
    String? currency,
    String? storefrontId,
    String? storeName,
    bool? requiresPrescription,
    bool? requiresNafdacVerification,
  }) {
    return ProductDetailRecord(
      id: id,
      name: name ?? this.name,
      claim: claim ?? this.claim,
      price: price ?? this.price,
      currency: currency ?? this.currency,
      storefrontId: storefrontId ?? this.storefrontId,
      storeName: storeName ?? this.storeName,
      requiresPrescription: requiresPrescription ?? this.requiresPrescription,
      requiresNafdacVerification: requiresNafdacVerification ?? this.requiresNafdacVerification,
    );
  }
}

/// Product detail that shows catalog claim copy without a review gate.
class ProductDetailScreen extends StatefulWidget {
  const ProductDetailScreen({
    super.key,
    required this.productId,
    this.storefrontId,
    this.repository,
    this.customerId,
    this.initialProduct,
  });

  final String productId;
  final String? storefrontId;
  final StorefrontCartRepository? repository;
  final String? customerId;
  final ProductDetailRecord? initialProduct;

  @override
  State<ProductDetailScreen> createState() => _ProductDetailScreenState();
}

class _ProductDetailScreenState extends State<ProductDetailScreen> {
  late Future<ProductDetailRecord?> _product = _load();

  Future<ProductDetailRecord?> _load() async {
    final productId = widget.productId.trim();
    if (productId.isEmpty || _isQuarantinedTherapeuticDemo(id: productId)) {
      return null;
    }

    final repository = widget.repository;
    if (repository == null) {
      return _liveInitial(productId);
    }

    try {
      final live = await _fromCatalog(repository, productId);
      if (live != null) {
        return _acceptLive(live);
      }
      return _liveInitial(productId);
    } catch (_) {
      return _liveInitial(productId);
    }
  }

  /// A caller-supplied record from a live catalog response.
  ProductDetailRecord? _liveInitial(String productId) {
    final initial = widget.initialProduct;
    if (initial == null || initial.id != productId) {
      return null;
    }
    return _acceptLive(initial);
  }

  ProductDetailRecord? _acceptLive(ProductDetailRecord product) {
    if (_isQuarantinedTherapeuticDemo(id: product.id, name: product.name)) {
      return null;
    }
    return product;
  }

  Future<ProductDetailRecord?> _fromCatalog(
    StorefrontCartRepository repository,
    String productId,
  ) async {
    final requestedStore = widget.storefrontId?.trim() ?? '';
    if (requestedStore.isNotEmpty) {
      final items = await repository.listCatalog(requestedStore);
      final match = items.where((item) => item.id == productId).firstOrNull;
      if (match == null || _isQuarantinedCatalogItem(match)) {
        return null;
      }
      return _record(match, storeName: requestedStore);
    }

    final stores = await repository.listStorefronts();
    for (final store in stores) {
      final items = await repository.listCatalog(store.id);
      final match = items.where((item) => item.id == productId).firstOrNull;
      if (match != null && !_isQuarantinedCatalogItem(match)) {
        return _record(match, storeName: store.name, storefrontId: store.id);
      }
    }
    return null;
  }

  ProductDetailRecord _record(
    StorefrontCatalogItem item, {
    required String storeName,
    String? storefrontId,
  }) {
    return ProductDetailRecord(
      id: item.id,
      name: item.name.trim().isEmpty ? item.id : item.name,
      claim: item.description,
      price: item.price,
      currency: item.currency,
      storefrontId: item.storefrontId.trim().isNotEmpty
          ? item.storefrontId
          : (storefrontId ?? widget.storefrontId ?? ''),
      storeName: storeName,
      requiresPrescription: item.requiresPrescription,
      requiresNafdacVerification: item.requiresNafdacVerification,
    );
  }

  Future<void> _add(ProductDetailRecord product) async {
    final repository = widget.repository;
    final customerId = widget.customerId?.trim() ?? '';
    final storefrontId = product.storefrontId.trim();
    if (repository == null || customerId.isEmpty || storefrontId.isEmpty) {
      return;
    }

    try {
      await repository.addItem(
        storefrontId: storefrontId,
        customerId: customerId,
        productId: product.id,
        storeName: product.storeName,
      );
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('${product.name} added to cart.')));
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
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: FutureBuilder<ProductDetailRecord?>(
          future: _product,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }

            final product = snapshot.data;
            if (product == null) {
              return ListView(
                padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
                children: const [
                  LifeNestPageHeader(
                    title: 'Product',
                    line: 'Catalog claim copy, shown as listed.',
                  ),
                  SizedBox(height: 16),
                  LifeNestStatusMessage(
                    title: 'Product unavailable',
                    body:
                        'This product is not in the live catalog.',
                  ),
                ],
              );
            }

            final canAdd =
                widget.repository != null &&
                (widget.customerId?.trim().isNotEmpty ?? false) &&
                product.storefrontId.trim().isNotEmpty;
            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                LifeNestPageHeader(
                  title: product.name,
                  line: product.storeName,
                ),
                const SizedBox(height: 16),
                LifeNestRecordCard(
                  kicker: 'Claim',
                  title: product.name,
                  detail: product.claim.trim().isEmpty
                      ? 'Listed without extra claim text.'
                      : product.claim,
                ),
                LifeNestRecordCard(
                  title: 'Price',
                  detail: '${product.price} ${product.currency}',
                ),
                if (product.requiresNafdacVerification)
                  const LifeNestStatusMessage(
                    title: 'NAFDAC verification required',
                    body: 'This medicine is listed as requiring NAFDAC registration verification from the pharmacy.',
                  ),
                if (product.requiresPrescription)
                  const LifeNestStatusMessage(
                    title: 'Prescription required',
                    body: 'An issued prescription for this medicine is required at checkout.',
                  ),
                const SizedBox(height: 8),
                if (canAdd)
                  OutlinedButton(
                    style: OutlinedButton.styleFrom(foregroundColor: _ink),
                    onPressed: () => _add(product),
                    child: const Text('Add to cart'),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}

const _quarantinedTherapeuticDemoIds = <String>{
  'malaria-wellness-blend',
  'weight-loss-herbs',
  'immune-booster',
};

const _quarantinedTherapeuticDemoNames = <String>{
  'malaria wellness blend',
  'weight loss herbs',
  'immune booster',
};

bool _isQuarantinedTherapeuticDemo({required String id, String name = ''}) {
  final normalizedId = id.trim().toLowerCase();
  if (_quarantinedTherapeuticDemoIds.contains(normalizedId)) {
    return true;
  }
  return _quarantinedTherapeuticDemoNames.contains(name.trim().toLowerCase());
}

bool _isQuarantinedCatalogItem(StorefrontCatalogItem item) {
  return _isQuarantinedTherapeuticDemo(id: item.id, name: item.name);
}
