// Preview-only stub. Routed discovery is features/discovery/ui/discovery_highlights_screen.dart.
// See lib/features/preview/PREVIEW_ONLY.md.
import 'package:flutter/material.dart';

class DiscoveryScreen extends StatelessWidget {
  const DiscoveryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final tabs = [
      'Highlights',
      'Live Now',
      'Professionals',
      'Hospitals',
      'Fitness',
      'Support',
    ];

    return DefaultTabController(
      length: tabs.length,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Discover'),
          bottom: TabBar(
            isScrollable: true,
            tabs: tabs.map((e) => Tab(text: e)).toList(),
          ),
        ),
        body: const TabBarView(
          children: [
            Center(child: Text('Highlights')),
            Center(child: Text('Live')),
            Center(child: Text('Professionals')),
            Center(child: Text('Hospitals')),
            Center(child: Text('Fitness')),
            Center(child: Text('Support')),
          ],
        ),
      ),
    );
  }
}
