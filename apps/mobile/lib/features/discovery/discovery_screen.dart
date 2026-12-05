// Preview-only stub. Routed discovery is features/discovery/ui/discovery_highlights_screen.dart.
// See lib/features/preview/PREVIEW_ONLY.md.
import 'package:flutter/material.dart';

class DiscoveryScreen extends StatelessWidget {
  const DiscoveryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final items = [
      'Trending Antenatal Sessions',
      'Popular Men Wellness Rooms',
      'Top Rated Pharmacists',
      'Recommended Hospitals',
    ];

    return Scaffold(
      appBar: AppBar(title: const Text('Discover')),
      body: ListView.builder(
        itemCount: items.length,
        itemBuilder: (_, index) {
          return Container(
            margin: const EdgeInsets.all(18),
            padding: const EdgeInsets.all(24),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(28),
            ),
            child: Text(items[index]),
          );
        },
      ),
    );
  }
}
