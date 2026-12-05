import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../discovery/data/marketplace_discovery_repository.dart';
import '../data/district_home_repository.dart';
import 'district_experience_home.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

/// District detail that fails closed when [districtId] is missing.
///
/// ThriveMen and FitCircle open only when their home repository is present.
/// Review-gated districts are not rendered from this route.
class DistrictDetailScreen extends StatelessWidget {
  const DistrictDetailScreen({
    super.key,
    required this.districtId,
    this.discoveryRepository,
    this.thriveMenRepository,
    this.fitCircleRepository,
  });

  final String districtId;
  final MarketplaceDiscoveryRepository? discoveryRepository;
  final DistrictHomeRepository? thriveMenRepository;
  final DistrictHomeRepository? fitCircleRepository;

  @override
  Widget build(BuildContext context) {
    final id = districtId.trim();
    if (id.isEmpty) {
      return const Scaffold(
        backgroundColor: _paper,
        body: LifeNestStatusMessage(
          title: 'District unavailable',
          body: 'This district route needs a district id.',
        ),
      );
    }

    final key = id.toLowerCase().replaceAll(RegExp(r'[^a-z0-9]'), '');
    if (key == 'thrivemen') {
      final repository = thriveMenRepository;
      if (repository == null) {
        return const Scaffold(
          backgroundColor: _paper,
          body: LifeNestStatusMessage(
            title: 'District unavailable',
            body: 'ThriveMen detail could not be loaded.',
          ),
        );
      }
      return DistrictExperienceHome(
        districtLabel: DistrictRegistry.thriveMen.label,
        districtId: DistrictRegistry.thriveMen.id,
        repository: repository,
      );
    }

    if (key == 'fitcircle') {
      final repository = fitCircleRepository;
      if (repository == null) {
        return const Scaffold(
          backgroundColor: _paper,
          body: LifeNestStatusMessage(
            title: 'District unavailable',
            body: 'FitCircle detail could not be loaded.',
          ),
        );
      }
      return DistrictExperienceHome(
        districtLabel: DistrictRegistry.fitCircle.label,
        districtId: DistrictRegistry.fitCircle.id,
        repository: repository,
      );
    }

    if (key == 'nextgen' || key == 'medsphere' || key == 'herbalnest') {
      return const Scaffold(
        backgroundColor: _paper,
        body: LifeNestStatusMessage(
          title: 'District unavailable',
          body: 'This district is not available on the detail route.',
        ),
      );
    }

    return _DistrictDiscoveryBody(
      districtId: id,
      repository: discoveryRepository,
    );
  }
}

class _DistrictDiscoveryBody extends StatefulWidget {
  const _DistrictDiscoveryBody({required this.districtId, this.repository});

  final String districtId;
  final MarketplaceDiscoveryRepository? repository;

  @override
  State<_DistrictDiscoveryBody> createState() => _DistrictDiscoveryBodyState();
}

class _DistrictDiscoveryBodyState extends State<_DistrictDiscoveryBody> {
  late Future<List<MarketplaceDiscoveryCard>?> _cards = _load();

  Future<List<MarketplaceDiscoveryCard>?> _load() async {
    final repository = widget.repository;
    if (repository == null) {
      return null;
    }

    final response = await repository.search(
      MarketplaceDiscoveryQuery(district: widget.districtId, limit: 12),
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
                title: 'District unavailable',
                body: 'This district could not be loaded.',
              );
            }

            final cards = snapshot.data ?? const <MarketplaceDiscoveryCard>[];
            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                LifeNestPageHeader(title: 'District', line: widget.districtId),
                const SizedBox(height: 16),
                if (cards.isEmpty)
                  const LifeNestStatusMessage(
                    title: 'No district detail yet',
                    body: 'Discovery returned no records for this district.',
                  )
                else
                  LifeNestSection(
                    title: 'Records',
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
