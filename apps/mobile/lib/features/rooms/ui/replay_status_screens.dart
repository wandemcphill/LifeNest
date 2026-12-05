import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../../live/data/replay_repository.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

/// Processing shell driven by [ReplayRepository.getReplay] status.
class ReplayProcessingScreen extends StatefulWidget {
  const ReplayProcessingScreen({
    super.key,
    required this.replayId,
    this.repository,
  });

  final String replayId;
  final ReplayRepository? repository;

  @override
  State<ReplayProcessingScreen> createState() => _ReplayProcessingScreenState();
}

class _ReplayProcessingScreenState extends State<ReplayProcessingScreen> {
  late Future<ReplayRecord>? _replay = _load();

  Future<ReplayRecord>? _load() {
    final repository = widget.repository;
    final replayId = widget.replayId.trim();
    if (repository == null || replayId.isEmpty) {
      return null;
    }
    return repository.getReplay(replayId);
  }

  @override
  Widget build(BuildContext context) {
    return _ReplayStatusScaffold(
      replay: _replay,
      missingBody: widget.replayId.trim().isEmpty
          ? 'This processing route needs a replay id.'
          : 'Replay status could not be loaded.',
      onCheckStatus: _replay == null
          ? null
          : () {
              setState(() {
                _replay = _load();
              });
            },
      bodyFor: _processingCopy,
    );
  }
}

/// Locked replay shell. Status comes from [ReplayRepository.getReplay].
///
/// This route does not play the recording and does not offer an unlock.
class ReplayLockedScreen extends StatefulWidget {
  const ReplayLockedScreen({
    super.key,
    required this.replayId,
    this.repository,
  });

  final String replayId;
  final ReplayRepository? repository;

  @override
  State<ReplayLockedScreen> createState() => _ReplayLockedScreenState();
}

class _ReplayLockedScreenState extends State<ReplayLockedScreen> {
  late Future<ReplayRecord>? _replay = _load();

  Future<ReplayRecord>? _load() {
    final repository = widget.repository;
    final replayId = widget.replayId.trim();
    if (repository == null || replayId.isEmpty) {
      return null;
    }
    return repository.getReplay(replayId);
  }

  @override
  Widget build(BuildContext context) {
    return _ReplayStatusScaffold(
      replay: _replay,
      missingBody: widget.replayId.trim().isEmpty
          ? 'This locked route needs a replay id.'
          : 'Replay status could not be loaded.',
      locked: true,
      onCheckStatus: _replay == null
          ? null
          : () {
              setState(() {
                _replay = _load();
              });
            },
      bodyFor: _lockedCopy,
    );
  }
}

class _ReplayStatusScaffold extends StatelessWidget {
  const _ReplayStatusScaffold({
    required this.replay,
    required this.missingBody,
    required this.bodyFor,
    this.onCheckStatus,
    this.locked = false,
  });

  final Future<ReplayRecord>? replay;
  final String missingBody;
  final String Function(ReplayRecord replay) bodyFor;
  final VoidCallback? onCheckStatus;
  final bool locked;

  @override
  Widget build(BuildContext context) {
    final future = replay;
    if (future == null) {
      return Scaffold(
        backgroundColor: _paper,
        body: LifeNestStatusMessage(
          title: 'Replay unavailable',
          body: missingBody,
        ),
      );
    }

    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: FutureBuilder<ReplayRecord>(
          future: future,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snapshot.hasError || snapshot.data == null) {
              return const LifeNestStatusMessage(
                title: 'Replay unavailable',
                body: 'This replay could not be loaded.',
              );
            }

            final record = snapshot.data!;
            final status = record.status.trim().isEmpty
                ? 'unknown'
                : record.status.trim();
            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                LifeNestPageHeader(
                  title: record.title.isEmpty ? 'Replay' : record.title,
                  line: locked ? 'Locked replay' : 'Replay processing',
                ),
                const SizedBox(height: 16),
                LifeNestRecordCard(title: 'Status', detail: status),
                const SizedBox(height: 12),
                if (locked)
                  LifeNestStatePanel.locked(
                    title: 'Playback stays closed',
                    body: bodyFor(record),
                  )
                else
                  LifeNestStatusMessage(
                    title: _processingTitle(status),
                    body: bodyFor(record),
                  ),
                if (onCheckStatus != null) ...[
                  const SizedBox(height: 12),
                  OutlinedButton(
                    style: OutlinedButton.styleFrom(foregroundColor: _ink),
                    onPressed: onCheckStatus,
                    child: const Text('Check status'),
                  ),
                ],
              ],
            );
          },
        ),
      ),
    );
  }
}

String _processingTitle(String status) {
  final normalized = status.toLowerCase();
  return switch (normalized) {
    ReplayStatuses.queued ||
    ReplayStatuses.processing => 'Replay is processing',
    ReplayStatuses.failed => 'Replay processing failed',
    ReplayStatuses.ready => 'Processing finished',
    ReplayStatuses.archived => 'Replay archived',
    _ => 'Replay status unavailable',
  };
}

String _processingCopy(ReplayRecord replay) {
  final status = replay.status.trim().toLowerCase();
  return switch (status) {
    ReplayStatuses.queued || ReplayStatuses.processing =>
      'Status is ${replay.status}. Playback stays off this route while processing continues.',
    ReplayStatuses.failed =>
      'Status is failed. This route does not start playback.',
    ReplayStatuses.ready =>
      'Status is ready. This route does not start playback.',
    ReplayStatuses.archived =>
      'Status is archived. This route does not start playback.',
    _ => 'Status is ${replay.status}. This route does not start playback.',
  };
}

String _lockedCopy(ReplayRecord replay) {
  final status = replay.status.trim().toLowerCase();
  return switch (status) {
    ReplayStatuses.queued || ReplayStatuses.processing =>
      'Status is ${replay.status}. Playback stays closed while processing continues. This route does not unlock the recording.',
    ReplayStatuses.failed =>
      'Status is failed. Playback stays closed. This route does not unlock the recording.',
    ReplayStatuses.archived =>
      'Status is archived. Playback stays closed on this route.',
    ReplayStatuses.ready =>
      'Status is ready. This route does not play the recording and does not offer an entitlement unlock.',
    _ =>
      'Status is ${replay.status}. Playback stays closed because this route does not grant access.',
  };
}
