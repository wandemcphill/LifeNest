import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../data/marketplace_discovery_repository.dart';

const _paper = Color(0xFFF6F6F2);
const _ink = Color(0xFF18181B);

/// Discovery highlights from [MarketplaceDiscoveryRepository].
///
/// Empty and failed reads stay honest. The screen does not invent rails.
class DiscoveryHighlightsScreen extends StatefulWidget {
  const DiscoveryHighlightsScreen({super.key, this.repository});

  final MarketplaceDiscoveryRepository? repository;

  @override
  State<DiscoveryHighlightsScreen> createState() =>
      _DiscoveryHighlightsScreenState();
}

class _DiscoveryHighlightsScreenState extends State<DiscoveryHighlightsScreen> {
  late Future<MarketplaceDiscoveryResponse?> _highlights = _load();

  Future<MarketplaceDiscoveryResponse?> _load() async {
    final repository = widget.repository;
    if (repository == null) {
      return null;
    }

    return repository.search(
      const MarketplaceDiscoveryQuery(query: 'highlights', limit: 12),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: FutureBuilder<MarketplaceDiscoveryResponse?>(
          future: _highlights,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }

            if (widget.repository == null || snapshot.hasError) {
              return const LifeNestStatusMessage(
                title: 'Highlights unavailable',
                body: 'Discovery highlights could not be loaded.',
              );
            }

            final response = snapshot.data;
            if (response == null) {
              return const LifeNestStatusMessage(
                title: 'Highlights unavailable',
                body: 'Discovery highlights could not be loaded.',
              );
            }

            final rails = response.rails;
            final results = response.results;
            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                const LifeNestPageHeader(
                  title: 'Highlights',
                  line: 'Discovery results for the highlights query.',
                ),
                if (rails.isEmpty && results.isEmpty) ...[
                  const SizedBox(height: 16),
                  const LifeNestStatusMessage(
                    title: 'No highlights yet',
                    body: 'Discovery returned no highlight rails or results.',
                  ),
                ],
                for (final rail in rails)
                  LifeNestSection(
                    title: rail.title.isEmpty ? 'Highlights' : rail.title,
                    child: rail.items.isEmpty
                        ? const LifeNestStatusMessage(
                            title: 'No highlights in this rail',
                            body: 'This rail has no items.',
                          )
                        : Column(
                            children: [
                              for (final item in rail.items)
                                LifeNestRecordCard(
                                  title: item.title,
                                  detail: item.subtitle ?? item.kind,
                                ),
                            ],
                          ),
                  ),
                if (results.isNotEmpty)
                  LifeNestSection(
                    title: 'Results',
                    child: Column(
                      children: [
                        for (final item in results)
                          LifeNestRecordCard(
                            title: item.title,
                            detail: item.subtitle ?? item.district ?? item.kind,
                          ),
                      ],
                    ),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}
