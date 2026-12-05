// Preview-only stub. Member storefronts use ui/storefront_route_screens.dart.
// See lib/features/preview/PREVIEW_ONLY.md.
import 'package:flutter/material.dart';

class StorefrontScreen extends StatelessWidget {
  const StorefrontScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Storefront')),
      body: GridView.count(
        crossAxisCount: 2,
        padding: const EdgeInsets.all(24),
        children: List.generate(
          8,
          (index) => Container(
            margin: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(28),
            ),
            child: Center(child: Text('Medicine ${index + 1}')),
          ),
        ),
      ),
    );
  }
}
