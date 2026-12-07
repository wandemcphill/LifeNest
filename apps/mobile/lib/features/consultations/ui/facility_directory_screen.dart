import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../data/care_record_source.dart';
import '../data/facility_directory_repository.dart';
import 'care_paper.dart';

class FacilityDirectoryScreen extends StatefulWidget {
  const FacilityDirectoryScreen({super.key, this.repository});

  final FacilityDirectoryRepository? repository;

  @override
  State<FacilityDirectoryScreen> createState() => _FacilityDirectoryScreenState();
}

class _FacilityDirectoryScreenState extends State<FacilityDirectoryScreen> {
  late Future<FacilityDirectorySnapshot> _future = _load();
  FacilityKind? _kind;

  Future<FacilityDirectorySnapshot> _load() async {
    final repository = widget.repository;
    if (repository == null) {
      return FacilityDirectorySnapshot.demo();
    }
    return repository.listWithFallback();
  }

  void _reload() {
    setState(() {
      _future = _load();
    });
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<FacilityDirectorySnapshot>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.hasError && widget.repository != null) {
          return CarePaperPage(
            pageKey: const Key('facility-directory'),
            children: [
              const LifeNestPageHeader(
                title: 'Healthcare facility directory',
                line: 'Facilities could not be loaded.',
              ),
              TextButton(onPressed: _reload, child: const Text('Retry')),
            ],
          );
        }
        final board = snapshot.data ??
            (widget.repository == null
                ? FacilityDirectorySnapshot.demo()
                : const FacilityDirectorySnapshot(facilities: <FacilityRecord>[]));
        final loading = snapshot.connectionState != ConnectionState.done &&
            widget.repository != null;
        final facilities = _kind == null
            ? board.facilities
            : board.facilities.where((item) => item.kind == _kind).toList();
        return CarePaperPage(
          pageKey: const Key('facility-directory'),
          children: [
            const LifeNestPageHeader(
              title: 'Healthcare facility directory',
              line: 'Hospitals, laboratories, and pharmacies approved for discovery.',
            ),
            const SizedBox(height: 16),
            careSourceStatus(board.source, loading: loading),
            if (!loading && board.source.isOffline)
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton(
                  onPressed: _reload,
                  style: careTextButton,
                  child: const Text('Retry'),
                ),
              ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              children: [
                ChoiceChip(
                  label: const Text('All'),
                  selected: _kind == null,
                  onSelected: (_) => setState(() => _kind = null),
                ),
                for (final kind in FacilityKind.values)
                  ChoiceChip(
                    label: Text(kind.label),
                    selected: _kind == kind,
                    onSelected: (_) => setState(() => _kind = kind),
                  ),
              ],
            ),
            LifeNestSection(
              title: 'Places',
              child: careRecordColumn(
                [
                  for (final facility in facilities)
                    LifeNestRecordCard(
                      kicker: facility.kind.label,
                      title: facility.name,
                      detail: facility.address.isEmpty
                          ? facility.status
                          : '${facility.address} · ${facility.status}',
                      onTap: () => openCareRoute(
                        context,
                        carePath(
                          '/healthcare/facilities/${Uri.encodeComponent(facility.id)}',
                          {'kind': facility.kind.wireName},
                        ),
                      ),
                    ),
                ],
                emptyTitle: 'No facilities',
                emptyBody: 'No facilities match this filter.',
              ),
            ),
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
