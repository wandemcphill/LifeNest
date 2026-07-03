import 'package:flutter/material.dart';

import '../../core/config/lifenest_imagery.dart';
import '../../core/widgets/lifenest_network_image.dart';
import '../cart/ui/cart_screen.dart';

class _Product {
  const _Product({
    required this.name,
    required this.priceNgn,
    required this.imageUrl,
    this.prescriptionRequired = false,
  });

  final String name;
  final int priceNgn;
  final String imageUrl;
  final bool prescriptionRequired;
}

class StorefrontScreen extends StatefulWidget {
  const StorefrontScreen({super.key});

  @override
  State<StorefrontScreen> createState() => _StorefrontScreenState();
}

class _StorefrontScreenState extends State<StorefrontScreen> {
  static const _storeName = 'Nearby Pharmacy';

  static const _products = <_Product>[
    _Product(
      name: 'Amoxicillin 500mg (15 caps)',
      priceNgn: 1500,
      imageUrl: LifeNestImagery.herbal,
      prescriptionRequired: true,
    ),
    _Product(
      name: 'Daily Wellness Multivitamin',
      priceNgn: 3200,
      imageUrl: LifeNestImagery.womensWellness,
    ),
    _Product(
      name: 'Vitamin C 1000mg (30 tabs)',
      priceNgn: 2100,
      imageUrl: LifeNestImagery.fitness,
    ),
    _Product(
      name: 'Ginger & Turmeric Tonic',
      priceNgn: 2800,
      imageUrl: LifeNestImagery.herbal,
    ),
    _Product(
      name: 'Digital Thermometer',
      priceNgn: 4500,
      imageUrl: LifeNestImagery.practitioner,
    ),
    _Product(
      name: 'Antimalarial (ACT)',
      priceNgn: 1800,
      imageUrl: LifeNestImagery.wellnessVideo,
      prescriptionRequired: true,
    ),
  ];

  void _addToCart(_Product product) {
    final existing = LifeNestCart.lines
        .where((l) => l.name == product.name && l.store == _storeName)
        .toList();
    setState(() {
      if (existing.isNotEmpty) {
        existing.first.qty += 1;
      } else {
        LifeNestCart.lines.add(
          LifeNestCartLine(
            name: product.name,
            store: _storeName,
            unitPriceNgn: product.priceNgn,
            qty: 1,
            imageUrl: product.imageUrl,
            prescriptionRequired: product.prescriptionRequired,
          ),
        );
      }
    });
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('${product.name} added to cart'),
        duration: const Duration(seconds: 1),
        action: SnackBarAction(
          label: 'View cart',
          onPressed: () => Navigator.of(context).pushNamed('/cart'),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF7F6F1),
      appBar: AppBar(
        title: const Text(_storeName),
        backgroundColor: const Color(0xFFFDFCF7),
        foregroundColor: const Color(0xFF163229),
        actions: [
          IconButton(
            tooltip: 'Cart',
            onPressed: () => Navigator.of(context).pushNamed('/cart'),
            icon: Badge(
              isLabelVisible: LifeNestCart.itemCount > 0,
              label: Text('${LifeNestCart.itemCount}'),
              child: const Icon(Icons.shopping_cart_outlined),
            ),
          ),
        ],
      ),
      body: CustomScrollView(
        slivers: [
          const SliverToBoxAdapter(child: _StoreHeader()),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
            sliver: SliverGrid(
              gridDelegate:
                  const SliverGridDelegateWithMaxCrossAxisExtent(
                maxCrossAxisExtent: 260,
                mainAxisSpacing: 12,
                crossAxisSpacing: 12,
                childAspectRatio: 0.72,
              ),
              delegate: SliverChildBuilderDelegate(
                (context, index) => _ProductCard(
                  product: _products[index],
                  onAdd: () => _addToCart(_products[index]),
                ),
                childCount: _products.length,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _StoreHeader extends StatelessWidget {
  const _StoreHeader();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(16),
            child: SizedBox(
              height: 120,
              width: double.infinity,
              child: LifeNestNetworkImage(
                imageUrl: LifeNestImagery.practitioner,
                fallbackColor: const Color(0xFF0F766E),
                fallbackIcon: Icons.local_pharmacy_outlined,
              ),
            ),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Text(
                'Nearby Pharmacy',
                style: theme.textTheme.titleLarge
                    ?.copyWith(fontWeight: FontWeight.w900),
              ),
              const SizedBox(width: 8),
              const Icon(Icons.verified_rounded,
                  color: Color(0xFF15803D), size: 20),
            ],
          ),
          const SizedBox(height: 4),
          Row(
            children: const [
              Icon(Icons.star_rounded, size: 16, color: Color(0xFFF59E0B)),
              SizedBox(width: 4),
              Text('4.8 · 320 orders',
                  style: TextStyle(color: Color(0xFF5F6F69))),
              SizedBox(width: 10),
              Icon(Icons.delivery_dining_outlined,
                  size: 16, color: Color(0xFF5F6F69)),
              SizedBox(width: 4),
              Text('Delivers in 45 min',
                  style: TextStyle(color: Color(0xFF5F6F69))),
            ],
          ),
          const SizedBox(height: 12),
          Text('Products',
              style: theme.textTheme.titleMedium
                  ?.copyWith(fontWeight: FontWeight.w900)),
        ],
      ),
    );
  }
}

class _ProductCard extends StatelessWidget {
  const _ProductCard({required this.product, required this.onAdd});

  final _Product product;
  final VoidCallback onAdd;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFE7EBE7)),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AspectRatio(
            aspectRatio: 16 / 11,
            child: Stack(
              fit: StackFit.expand,
              children: [
                LifeNestNetworkImage(
                  imageUrl: product.imageUrl,
                  fallbackColor: const Color(0xFF0F766E),
                  fallbackIcon: Icons.medication_outlined,
                ),
                if (product.prescriptionRequired)
                  Positioned(
                    left: 8,
                    top: 8,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: const Color(0xFFB45309),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: const Text(
                        'Rx',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(10, 10, 10, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  product.name,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodyMedium
                      ?.copyWith(fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 6),
                Text(
                  formatNgn(product.priceNgn),
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w900,
                    color: const Color(0xFF0F766E),
                  ),
                ),
                const SizedBox(height: 8),
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton.icon(
                    onPressed: onAdd,
                    icon: const Icon(Icons.add_rounded, size: 18),
                    label: const Text('Add'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: const Color(0xFF0F766E),
                      side: const BorderSide(color: Color(0xFF0F766E)),
                      padding: const EdgeInsets.symmetric(vertical: 8),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
