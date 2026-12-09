import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../data/marketplace_discovery_repository.dart';

const _paper = Color(0xFFF6F6F2);
const _ink = Color(0xFF18181B);

/// Topic detail that fails closed when [topicId] is missing.
///
/// Related cards come from discovery. There is no follow control, because
/// a topic graph is not connected.
class TopicDetailScreen extends StatelessWidget {
  const TopicDetailScreen({
    super.key,
    required this.topicId,
    this.discoveryRepository,
  });

  final String topicId;
  final MarketplaceDiscoveryRepository? discoveryRepository;

  @override
  Widget build(BuildContext context) {
    final id = topicId.trim();
    if (id.isEmpty) {
      return const Scaffold(
        backgroundColor: _paper,
        body: LifeNestStatusMessage(
          title: 'Topic unavailable',
          body: 'This topic route needs a topic id.',
        ),
      );
    }

    return _TopicDiscoveryBody(topicId: id, repository: discoveryRepository);
  }
}

class _TopicDiscoveryBody extends StatefulWidget {
  const _TopicDiscoveryBody({required this.topicId, this.repository});

  final String topicId;
  final MarketplaceDiscoveryRepository? repository;

  @override
  State<_TopicDiscoveryBody> createState() => _TopicDiscoveryBodyState();
}

class _TopicDiscoveryBodyState extends State<_TopicDiscoveryBody> {
  late Future<List<MarketplaceDiscoveryCard>?> _cards = _load();

  Future<List<MarketplaceDiscoveryCard>?> _load() async {
    final repository = widget.repository;
    if (repository == null) {
      return null;
    }

    final response = await repository.search(
      MarketplaceDiscoveryQuery(query: widget.topicId, limit: 12),
    );
    return response.results;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: FutureBuilder<List<MarketplaceDiscoveryCard>?>(
          future: _cards,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }

            if (widget.repository == null || snapshot.hasError) {
              return const LifeNestStatusMessage(
                title: 'Topic unavailable',
                body: 'This topic could not be loaded.',
              );
            }

            final cards = snapshot.data ?? const <MarketplaceDiscoveryCard>[];
            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                LifeNestPageHeader(title: 'Topic', line: widget.topicId),
                const SizedBox(height: 16),
                const LifeNestStatusMessage(
                  title: 'Follow stays off',
                  body:
                      'Following this topic stays off until a topic graph is connected.',
                ),
                const SizedBox(height: 8),
                if (cards.isEmpty)
                  const LifeNestStatusMessage(
                    title: 'No topic detail yet',
                    body: 'Discovery returned no records for this topic.',
                  )
                else
                  LifeNestSection(
                    title: 'Related records',
                    child: Column(
                      children: [
                        for (final card in cards)
                          LifeNestRecordCard(
                            title: card.title,
                            detail: card.subtitle ?? card.kind,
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
