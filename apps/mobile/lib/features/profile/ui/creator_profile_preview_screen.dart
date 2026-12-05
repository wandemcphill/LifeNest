import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../discovery/data/marketplace_discovery_repository.dart';

class CreatorProfilePreviewScreen extends StatefulWidget {
  const CreatorProfilePreviewScreen({
    super.key,
    required this.creatorId,
    this.discoveryRepository,
  });

  final String creatorId;
  final MarketplaceDiscoveryRepository? discoveryRepository;

  @override
  State<CreatorProfilePreviewScreen> createState() =>
      _CreatorProfilePreviewScreenState();
}

class _CreatorProfilePreviewScreenState
    extends State<CreatorProfilePreviewScreen> {
  late Future<_CreatorBoard> _board = _load();

  Future<_CreatorBoard> _load() async {
    final creatorId = widget.creatorId.trim();
    if (creatorId.isEmpty) {
      return const _CreatorBoard(
        error: 'Creator preview needs a creator id.',
      );
    }

    final repository = widget.discoveryRepository;
    if (repository == null) {
      return _CreatorBoard(
        creatorId: creatorId,
        name: creatorId,
        role: 'Creator profile',
        detail: 'Discovery is unavailable, so only the routed creator id is shown.',
      );
    }

    try {
      final response = await repository.search(
        MarketplaceDiscoveryQuery(query: creatorId, limit: 1),
      );
      if (response.results.isEmpty) {
        return _CreatorBoard(
          creatorId: creatorId,
          name: creatorId,
          role: 'Creator profile',
          detail: 'No discovery record matched this creator yet.',
        );
      }
      final card = response.results.first;
      return _CreatorBoard(
        creatorId: creatorId,
        name: card.title,
        role: card.kind,
        detail: card.district ?? card.subtitle ?? card.kind,
      );
    } catch (_) {
      return const _CreatorBoard(
        error: 'Creator preview could not be loaded.',
      );
    }
  }

  void _open(String route) {
    Navigator.of(context).pushNamed(route);
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<_CreatorBoard>(
      future: _board,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }

        final board = snapshot.data!;
        if (board.error != null) {
          return LifeNestStatusMessage(
            title: 'Creator unavailable',
            body: board.error!,
          );
        }

        final creatorId = board.creatorId!;
        return ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: [
            const LifeNestPageHeader(
              title: 'Creator profile',
              line: 'Live creator context and nearby support routes.',
            ),
            const SizedBox(height: 16),
            LifeNestRecordCard(
              title: board.name ?? creatorId,
              detail: board.role ?? 'Creator',
            ),
            LifeNestRecordCard(
              title: 'Profile detail',
              detail: board.detail ?? 'No extra creator detail yet.',
            ),
            const SizedBox(height: 16),
            LifeNestSection(
              title: 'Nearby routes',
              child: Column(
                children: [
                  LifeNestRecordCard(
                    title: 'Creator metrics',
                    detail: 'Open readiness for creator analytics.',
                    onTap: () => _open('/creators/$creatorId/metrics'),
                  ),
                  LifeNestRecordCard(
                    title: 'Creator studio',
                    detail: 'Open metadata submission for uploads.',
                    onTap: () => _open('/creator/studio'),
                  ),
                  LifeNestRecordCard(
                    title: 'Appreciation',
                    detail: 'Open the appreciation route for this creator.',
                    onTap: () => _open('/live/rooms/$creatorId/tips'),
                  ),
                ],
              ),
            ),
          ],
        );
      },
    );
  }
}

class _CreatorBoard {
  const _CreatorBoard({
    this.creatorId,
    this.name,
    this.role,
    this.detail,
    this.error,
  });

  final String? creatorId;
  final String? name;
  final String? role;
  final String? detail;
  final String? error;
}
