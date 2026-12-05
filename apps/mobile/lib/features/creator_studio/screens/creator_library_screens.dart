import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/network/api_client.dart';
import '../../live/data/live_room_repository.dart';
import '../data/creator_scheduling_repository.dart';
import '../data/creator_upload_moderation_repository.dart';
import '../models/creator_upload_moderation.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

/// Content manager beside creator studio.
class CreatorContentScreen extends StatefulWidget {
  const CreatorContentScreen({super.key, this.repository, this.creatorId});

  final CreatorUploadModerationRepository? repository;
  final String? creatorId;

  @override
  State<CreatorContentScreen> createState() => _CreatorContentScreenState();
}

class _CreatorContentScreenState extends State<CreatorContentScreen> {
  final _title = TextEditingController();
  final _caption = TextEditingController();
  late Future<_ContentBoard>? _future = _load();
  final List<CreatorUploadModerationSubmission> _submitted =
      <CreatorUploadModerationSubmission>[];
  bool _saving = false;
  String? _notice;

  Future<_ContentBoard>? _load() {
    final repository = widget.repository;
    if (repository == null) {
      return null;
    }
    return _read(repository);
  }

  Future<_ContentBoard> _read(
    CreatorUploadModerationRepository repository,
  ) async {
    try {
      final cases = await repository.listCreatorUploadCases();
      return _ContentBoard(cases: cases);
    } catch (error) {
      return _ContentBoard(
        error: apiFailureText(
          error,
          fallback: 'Creator uploads could not be loaded.',
        ),
      );
    }
  }

  @override
  void dispose() {
    _title.dispose();
    _caption.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final repository = widget.repository;
    final title = _title.text.trim();
    if (repository == null || title.isEmpty || _saving) {
      return;
    }
    setState(() {
      _saving = true;
      _notice = null;
    });
    try {
      final submission = await repository.submitMetadata(
        CreatorUploadMetadataSubmissionRequest(
          creatorId: widget.creatorId,
          title: title,
          caption: _caption.text.trim(),
        ),
      );
      if (!mounted) {
        return;
      }
      setState(() {
        _submitted.insert(0, submission);
        _notice =
            'Submission ${submission.submissionId} is ${submission.status.wireName}.';
        _future = _load();
      });
      _title.clear();
      _caption.clear();
    } catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _notice = apiFailureText(
          error,
          fallback: 'The upload could not be submitted.',
        );
      });
    } finally {
      if (mounted) {
        setState(() => _saving = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.repository == null) {
      return Scaffold(
        backgroundColor: _paper,
        body: DefaultTextStyle.merge(
          style: const TextStyle(color: _ink),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
            children: [
              const LifeNestPageHeader(
                title: 'Creator content',
                line: 'Posts, uploads, and review states for this studio.',
              ),
              const SizedBox(height: 16),
              const LifeNestStatusMessage(
                title: 'No content listed',
                body:
                    'A content index is not connected. This screen does not invent posts, uploads, or review states.',
              ),
              const SizedBox(height: 12),
              OutlinedButton(
                style: OutlinedButton.styleFrom(foregroundColor: _ink),
                onPressed: () {
                  Navigator.of(context).pushNamed('/creator/studio');
                },
                child: const Text('Open creator studio'),
              ),
            ],
          ),
        ),
      );
    }

    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: FutureBuilder<_ContentBoard>(
          future: _future,
          builder: (context, snapshot) {
            final board = snapshot.data;
            final loading = snapshot.connectionState != ConnectionState.done;
            final cases = board?.cases ?? const <CreatorUploadCaseSummary>[];
            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                const LifeNestPageHeader(
                  title: 'Creator content',
                  line: 'Posts, uploads, and review states for this studio.',
                ),
                const SizedBox(height: 16),
                if (loading)
                  const LifeNestStatusMessage(
                    title: 'Loading content',
                    body: 'Waiting for creator upload submissions.',
                  )
                else if (board?.error != null)
                  LifeNestStatusMessage(
                    title: 'Content unavailable',
                    body: board!.error!,
                  )
                else if (cases.isEmpty && _submitted.isEmpty)
                  const LifeNestStatusMessage(
                    title: 'No content listed',
                    body: 'The creator upload feed returned no submissions.',
                  ),
                for (final item in cases)
                  LifeNestRecordCard(
                    kicker: item.status,
                    title: item.id,
                    detail: item.content,
                  ),
                for (final item in _submitted)
                  LifeNestRecordCard(
                    kicker: item.status.wireName,
                    title: item.submissionId.isEmpty
                        ? 'Submission'
                        : item.submissionId,
                    detail: item.publicGuidance,
                  ),
                const SizedBox(height: 16),
                TextField(
                  key: const ValueKey('creator-content-title'),
                  controller: _title,
                  decoration: const InputDecoration(
                    labelText: 'Title',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 8),
                TextField(
                  key: const ValueKey('creator-content-caption'),
                  controller: _caption,
                  decoration: const InputDecoration(
                    labelText: 'Caption',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                FilledButton(
                  key: const ValueKey('creator-content-submit'),
                  style: FilledButton.styleFrom(
                    backgroundColor: _ink,
                    foregroundColor: _paper,
                  ),
                  onPressed: _saving ? null : _submit,
                  child: Text(_saving ? 'Submitting' : 'Submit for review'),
                ),
                if (_notice != null) ...[
                  const SizedBox(height: 12),
                  LifeNestStatusMessage(title: 'Update', body: _notice!),
                ],
              ],
            );
          },
        ),
      ),
    );
  }
}

class _ContentBoard {
  const _ContentBoard({this.cases = const <CreatorUploadCaseSummary>[], this.error});

  final List<CreatorUploadCaseSummary> cases;
  final String? error;
}

/// Scheduling beside creator studio.
class CreatorSchedulingScreen extends StatefulWidget {
  const CreatorSchedulingScreen({
    super.key,
    this.scheduling,
    this.liveRooms,
    this.creatorId,
  });

  final CreatorSchedulingRepository? scheduling;
  final LiveRoomRepository? liveRooms;
  final String? creatorId;

  @override
  State<CreatorSchedulingScreen> createState() =>
      _CreatorSchedulingScreenState();
}

class _CreatorSchedulingScreenState extends State<CreatorSchedulingScreen> {
  final _amount = TextEditingController();
  final _roomTitle = TextEditingController();
  late Future<_ScheduleBoard>? _future = _load();
  bool _saving = false;
  String? _notice;

  Future<_ScheduleBoard>? _load() {
    final scheduling = widget.scheduling;
    final creatorId = widget.creatorId?.trim() ?? '';
    if (scheduling == null || creatorId.isEmpty) {
      return null;
    }
    return _read(scheduling, creatorId);
  }

  Future<_ScheduleBoard> _read(
    CreatorSchedulingRepository scheduling,
    String creatorId,
  ) async {
    CreatorHostReadiness? readiness;
    String? readinessError;
    CreatorEconomySnapshot? metrics;
    String? metricsError;
    try {
      readiness = await scheduling.canHost(creatorId);
    } catch (error) {
      readinessError = apiFailureText(
        error,
        fallback: 'Hosting status could not be loaded.',
      );
    }
    try {
      metrics = await scheduling.metrics(creatorId: creatorId);
    } catch (error) {
      metricsError = apiFailureText(
        error,
        fallback: 'Room rentals could not be loaded.',
      );
    }
    return _ScheduleBoard(
      readiness: readiness,
      readinessError: readinessError,
      metrics: metrics,
      metricsError: metricsError,
    );
  }

  @override
  void dispose() {
    _amount.dispose();
    _roomTitle.dispose();
    super.dispose();
  }

  Future<void> _rent() async {
    final scheduling = widget.scheduling;
    final creatorId = widget.creatorId?.trim() ?? '';
    final amount = num.tryParse(_amount.text.trim());
    if (scheduling == null || creatorId.isEmpty || amount == null || amount < 0) {
      setState(() {
        _notice = 'Enter a rental amount before recording it.';
      });
      return;
    }
    setState(() {
      _saving = true;
      _notice = null;
    });
    try {
      final rental = await scheduling.recordRoomRental(
        creatorId: creatorId,
        amount: amount,
      );
      if (!mounted) {
        return;
      }
      final recorded = rental.amount == null
          ? 'The rental was recorded.'
          : 'Recorded ${rental.amount} ${rental.currency}.';
      setState(() {
        _notice = recorded;
        _future = _load();
      });
    } catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _notice = apiFailureText(
          error,
          fallback: 'The room rental could not be recorded.',
        );
      });
    } finally {
      if (mounted) {
        setState(() => _saving = false);
      }
    }
  }

  Future<void> _createRoom() async {
    final rooms = widget.liveRooms;
    final creatorId = widget.creatorId?.trim() ?? '';
    final title = _roomTitle.text.trim();
    if (rooms == null || creatorId.isEmpty || title.isEmpty || _saving) {
      setState(() {
        _notice = rooms == null
            ? 'Live room creation is not attached.'
            : 'A room title is required.';
      });
      return;
    }
    setState(() {
      _saving = true;
      _notice = null;
    });
    try {
      final room = await rooms.createRoom(
        CreateLiveRoomRequest(title: title, creatorId: creatorId),
      );
      if (!mounted) {
        return;
      }
      setState(() {
        _notice = room.id.isEmpty
            ? 'The room route responded.'
            : 'Room ${room.id} was created.';
      });
      _roomTitle.clear();
    } catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _notice = apiFailureText(
          error,
          fallback: 'The live room could not be created.',
        );
      });
    } finally {
      if (mounted) {
        setState(() => _saving = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final creatorId = widget.creatorId?.trim() ?? '';
    if (widget.scheduling == null) {
      return Scaffold(
        backgroundColor: _paper,
        body: DefaultTextStyle.merge(
          style: const TextStyle(color: _ink),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
            children: [
              const LifeNestPageHeader(
                title: 'Scheduling',
                line: 'Rooms and reminders for this studio.',
              ),
              const SizedBox(height: 16),
              const LifeNestStatusMessage(
                title: 'No sessions scheduled',
                body:
                    'Scheduling stays empty until a calendar is connected. This screen does not invent times.',
              ),
              const SizedBox(height: 12),
              OutlinedButton(
                style: OutlinedButton.styleFrom(foregroundColor: _ink),
                onPressed: () {
                  Navigator.of(context).pushNamed('/creator/studio');
                },
                child: const Text('Open creator studio'),
              ),
            ],
          ),
        ),
      );
    }

    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: FutureBuilder<_ScheduleBoard>(
          future: _future,
          builder: (context, snapshot) {
            if (creatorId.isEmpty) {
              return ListView(
                padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
                children: const [
                  LifeNestPageHeader(
                    title: 'Scheduling',
                    line: 'Rooms and reminders for this studio.',
                  ),
                  SizedBox(height: 16),
                  LifeNestStatusMessage(
                    title: 'No sessions scheduled',
                    body:
                        'A creator id is required before hosting or room rentals can load.',
                  ),
                ],
              );
            }
            final board = snapshot.data;
            final loading = snapshot.connectionState != ConnectionState.done;
            final canHost = board?.readiness?.canHost;
            final rentals =
                board?.metrics?.rentals ?? const <CreatorRoomRental>[];
            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                const LifeNestPageHeader(
                  title: 'Scheduling',
                  line: 'Rooms and reminders for this studio.',
                ),
                const SizedBox(height: 16),
                if (loading)
                  const LifeNestStatusMessage(
                    title: 'Loading schedule',
                    body: 'Waiting for hosting status and room rentals.',
                  )
                else ...[
                  if (board?.readinessError != null)
                    LifeNestStatusMessage(
                      title: 'Hosting status unavailable',
                      body: board!.readinessError!,
                    )
                  else if (board?.readiness == null ||
                      board!.readiness!.present == false)
                    const LifeNestStatusMessage(
                      title: 'Hosting status empty',
                      body: 'The can-host route returned no status.',
                    )
                  else
                    LifeNestRecordCard(
                      title: canHost == true
                          ? 'Hosting is enabled'
                          : 'Hosting is not enabled',
                      detail: [
                        if (board.readiness!.activeRoomRentals != null)
                          '${board.readiness!.activeRoomRentals} active room rentals',
                        if (board.readiness!.rule.isNotEmpty)
                          board.readiness!.rule,
                      ].join(' · '),
                    ),
                  if (board?.metricsError != null)
                    LifeNestStatusMessage(
                      title: 'Rentals unavailable',
                      body: board!.metricsError!,
                    )
                  else if (rentals.isEmpty)
                    const LifeNestStatusMessage(
                      title: 'No sessions scheduled',
                      body: 'No room rentals were returned.',
                    )
                  else
                    for (final rental in rentals)
                      LifeNestRecordCard(
                        title: rental.id.isEmpty ? 'Room rental' : rental.id,
                        detail: [
                          if (rental.amount != null)
                            '${rental.amount} ${rental.currency}',
                          if (rental.createdAt.isNotEmpty) rental.createdAt,
                        ].join(' · '),
                      ),
                ],
                const SizedBox(height: 16),
                TextField(
                  key: const ValueKey('creator-schedule-amount'),
                  controller: _amount,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  decoration: const InputDecoration(
                    labelText: 'Rental amount',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 8),
                FilledButton(
                  key: const ValueKey('creator-schedule-rent'),
                  style: FilledButton.styleFrom(
                    backgroundColor: _ink,
                    foregroundColor: _paper,
                  ),
                  onPressed: _saving ? null : _rent,
                  child: const Text('Record room rental'),
                ),
                const SizedBox(height: 16),
                TextField(
                  key: const ValueKey('creator-schedule-room-title'),
                  controller: _roomTitle,
                  decoration: const InputDecoration(
                    labelText: 'Live room title',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 8),
                FilledButton(
                  key: const ValueKey('creator-schedule-create-room'),
                  style: FilledButton.styleFrom(
                    backgroundColor: _ink,
                    foregroundColor: _paper,
                  ),
                  onPressed: _saving || canHost != true ? null : _createRoom,
                  child: const Text('Create live room'),
                ),
                if (canHost == false)
                  const Padding(
                    padding: EdgeInsets.only(top: 8),
                    child: LifeNestStatusMessage(
                      title: 'Create stays off',
                      body:
                          'The can-host route says this creator cannot host yet.',
                    ),
                  ),
                if (_notice != null) ...[
                  const SizedBox(height: 12),
                  LifeNestStatusMessage(title: 'Update', body: _notice!),
                ],
              ],
            );
          },
        ),
      ),
    );
  }
}

class _ScheduleBoard {
  const _ScheduleBoard({
    this.readiness,
    this.readinessError,
    this.metrics,
    this.metricsError,
  });

  final CreatorHostReadiness? readiness;
  final String? readinessError;
  final CreatorEconomySnapshot? metrics;
  final String? metricsError;
}
