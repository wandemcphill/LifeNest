import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../data/district_home_repository.dart';

const _paper = Color(0xFFF6F6F2);
const _pine = Color(0xFF0F3D2E);

/// Paper-and-ink home for ThriveMen, FitCircle, and later districts.
///
/// When [repository] is null the screen renders the bundled seed for
/// [districtId]. A repository loads live notes and falls back without
/// leaving the page empty.
class DistrictExperienceHome extends StatefulWidget {
  final String districtLabel;
  final String districtId;
  final DistrictHomeRepository? repository;
  final DistrictHomeSnapshot? initialSnapshot;
  final ValueChanged<DistrictHomeTopic>? onOpenTopic;
  final ValueChanged<DistrictHomeRoom>? onOpenRoom;
  final VoidCallback? onLogCheckIn;

  const DistrictExperienceHome({
    super.key,
    required this.districtLabel,
    required this.districtId,
    this.repository,
    this.initialSnapshot,
    this.onOpenTopic,
    this.onOpenRoom,
    this.onLogCheckIn,
  });

  @override
  State<DistrictExperienceHome> createState() => _DistrictExperienceHomeState();
}

class _DistrictExperienceHomeState extends State<DistrictExperienceHome> {
  late DistrictHomeSnapshot _snapshot;
  Future<DistrictHomeSnapshot>? _future;

  @override
  void initState() {
    super.initState();
    _snapshot = _seed();
    _future = _load();
  }

  @override
  void didUpdateWidget(DistrictExperienceHome oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.districtId != widget.districtId ||
        oldWidget.initialSnapshot != widget.initialSnapshot) {
      _snapshot = _seed();
      _future = _load();
    }
  }

  DistrictHomeSnapshot _seed() {
    return widget.initialSnapshot ??
        widget.repository?.demo() ??
        DistrictHomeSnapshot.demoFor(widget.districtId);
  }

  Future<DistrictHomeSnapshot>? _load() {
    final repository = widget.repository;
    if (repository == null) {
      return null;
    }
    return repository.fetchHomeWithFallback();
  }

  void _reload() {
    setState(() {
      _future = _load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final future = _future;
    if (future == null) {
      return _scaffold(snapshot: _snapshot);
    }

    return FutureBuilder<DistrictHomeSnapshot>(
      future: future,
      builder: (context, snap) {
        final loading = snap.connectionState != ConnectionState.done;
        if (snap.hasError) {
          return Scaffold(
            backgroundColor: _paper,
            body: SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('${widget.districtLabel} could not be loaded.'),
                    TextButton(onPressed: _reload, child: const Text('Retry')),
                  ],
                ),
              ),
            ),
          );
        }
        if (loading && !snap.hasData) {
          return Scaffold(
            backgroundColor: _paper,
            body: SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text('Loading ${widget.districtLabel}'),
              ),
            ),
          );
        }
        return _scaffold(
          snapshot: snap.data ?? _snapshot,
          repositoryBacked: true,
          loading: loading,
        );
      },
    );
  }

  Widget _scaffold({
    required DistrictHomeSnapshot snapshot,
    bool repositoryBacked = false,
    bool loading = false,
  }) {
    return Scaffold(
      backgroundColor: _paper,
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: [
            LifeNestPageHeader(
              title: widget.districtLabel,
              line: snapshot.line,
            ),
            if (repositoryBacked) ...[
              const SizedBox(height: 16),
              LifeNestStatusMessage(
                title: loading ? 'Refreshing' : snapshot.resilienceLabel,
                body: loading
                    ? 'Loading the latest ${widget.districtLabel} notes.'
                    : snapshot.resilienceDescription,
              ),
              if (!loading && snapshot.usesOfflineResilience)
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    onPressed: _reload,
                    style: TextButton.styleFrom(foregroundColor: _pine),
                    child: const Text('Retry'),
                  ),
                ),
            ],
            LifeNestSection(
              title: 'Check-in',
              child: LifeNestRecordCard(
                kicker: snapshot.focus.kicker,
                title: snapshot.focus.title,
                detail: snapshot.focus.summary,
                trailing: TextButton(
                  onPressed: widget.onLogCheckIn,
                  style: TextButton.styleFrom(foregroundColor: _pine),
                  child: Text(snapshot.focus.nextStep),
                ),
              ),
            ),
            _records(
              title: 'Topics',
              emptyTitle: 'No topics yet',
              emptyBody: 'This district has no topics to open.',
              items: [
                for (final topic in snapshot.topics)
                  LifeNestRecordCard(
                    kicker: topic.kicker,
                    title: topic.title,
                    detail: topic.detail,
                    onTap: widget.onOpenTopic == null
                        ? null
                        : () => widget.onOpenTopic!(topic),
                  ),
              ],
            ),
            _records(
              title: 'Rooms',
              emptyTitle: 'No rooms yet',
              emptyBody: 'This district has no rooms to open.',
              items: [
                for (final room in snapshot.rooms)
                  LifeNestRecordCard(
                    kicker: room.kicker,
                    title: room.title,
                    detail: room.detail,
                    onTap: widget.onOpenRoom == null
                        ? null
                        : () => widget.onOpenRoom!(room),
                  ),
              ],
            ),
            LifeNestSection(
              title: 'Note',
              child: LifeNestStatusMessage(
                title: snapshot.note.title,
                body: snapshot.note.body,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _records({
    required String title,
    required String emptyTitle,
    required String emptyBody,
    required List<Widget> items,
  }) {
    return LifeNestSection(
      title: title,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (items.isEmpty)
            LifeNestStatusMessage(title: emptyTitle, body: emptyBody)
          else
            ...items,
        ],
      ),
    );
  }
}
