import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../data/facility_directory_repository.dart';
import 'care_paper.dart';

class FacilityProfileScreen extends StatefulWidget {
  const FacilityProfileScreen({
    super.key,
    required this.facilityId,
    this.kind,
    this.repository,
  });

  final String facilityId;
  final String? kind;
  final FacilityDirectoryRepository? repository;

  @override
  State<FacilityProfileScreen> createState() => _FacilityProfileScreenState();
}

class _FacilityProfileScreenState extends State<FacilityProfileScreen> {
  late Future<FacilityRecord> _future = _load();

  Future<FacilityRecord> _load() async {
    final repository = widget.repository;
    final id = widget.facilityId.trim();
    if (repository == null) {
      return FacilityRecord.demoById(id) ??
          FacilityRecord.missing(
            id,
            source: FacilityRecord.demoCatalog.first.source,
            fallbackReason: 'demo_seed',
          );
    }
    return repository.getByIdWithFallback(id, kind: widget.kind);
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<FacilityRecord>(
      future: _future,
      builder: (context, snapshot) {
        final facility = snapshot.data ??
            FacilityRecord.missing(
              widget.facilityId,
              source: FacilityRecord.demoCatalog.first.source,
              fallbackReason: 'pending',
            );
        final loading = snapshot.connectionState != ConnectionState.done &&
            widget.repository != null;
        return CarePaperPage(
          pageKey: const Key('facility-profile'),
          children: [
            const LifeNestPageHeader(
              title: 'Healthcare facility profile',
              line: 'Published name, status, and services for this place.',
            ),
            const SizedBox(height: 16),
            careSourceStatus(facility.source, loading: loading),
            const SizedBox(height: 16),
            if (!facility.found)
              LifeNestStatusMessage(
                title: 'Facility unavailable',
                body: 'Facility ${widget.facilityId} could not be opened.',
              )
            else ...[
              LifeNestRecordCard(
                kicker: '${facility.kind.label} · ${facility.status}',
                title: facility.name,
                detail: facility.address,
              ),
              LifeNestSection(
                title: 'Listed services',
                child: careRecordColumn(
                  [
                    for (final offering in facility.offerings)
                      LifeNestRecordCard(title: offering),
                  ],
                  emptyTitle: 'No services listed',
                  emptyBody: 'This facility has no published service list.',
                ),
              ),
            ],
            const LifeNestSection(title: 'Note', child: _Note()),
          ],
        );
      },
    );
  }
}

class _Note extends StatelessWidget {
  const _Note();

  @override
  Widget build(BuildContext context) => careSafetyNote();
}
