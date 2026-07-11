import 'package:flutter/material.dart';

import '../data/replay_repository.dart';

/// Detail / processing / locked are all the same underlying replay resource
/// at different lifecycle stages, not different screens -- this adapts its
/// body to `ReplayRecord.status` rather than the route it was reached from
/// (S039/S040/S041 all point here).
class ReplayDetailScreen extends StatefulWidget {
  const ReplayDetailScreen({
    super.key,
    required this.repository,
    required this.replayId,
  });

  final ReplayRepository repository;
  final String replayId;

  @override
  State<ReplayDetailScreen> createState() => _ReplayDetailScreenState();
}

class _ReplayDetailScreenState extends State<ReplayDetailScreen> {
  bool _loading = true;
  String? _error;
  ReplayRecord? _replay;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final replay = await widget.repository.getReplay(widget.replayId);
      if (!mounted) return;
      setState(() => _replay = replay);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not load this replay. Please try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final replay = _replay;
    return Scaffold(
      appBar: AppBar(title: Text(replay?.title ?? 'Replay')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
            ? _ErrorState(message: _error!, onRetry: _load)
            : replay == null
            ? const SizedBox.shrink()
            : RefreshIndicator(onRefresh: _load, child: _body(replay)),
      ),
    );
  }

  Widget _body(ReplayRecord replay) {
    switch (replay.status) {
      case ReplayStatuses.queued:
      case ReplayStatuses.processing:
        return _StatusPane(
          icon: Icons.hourglass_top_rounded,
          title: 'Processing your replay',
          body: 'We\'re preparing the recording. This usually takes a few '
              'minutes -- pull to refresh.',
        );
      case ReplayStatuses.failed:
        return _StatusPane(
          icon: Icons.error_outline_rounded,
          title: 'Processing failed',
          body: 'This replay could not be processed. Please try recording '
              'again.',
        );
      case ReplayStatuses.archived:
        return _StatusPane(
          icon: Icons.archive_outlined,
          title: 'Archived',
          body: 'This replay has been archived and is no longer playable.',
        );
      default:
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Card(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (replay.sourceUrl != null)
                      Container(
                        height: 180,
                        decoration: BoxDecoration(
                          color: Colors.black87,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: const Center(
                          child: Icon(
                            Icons.play_circle_fill_rounded,
                            color: Colors.white,
                            size: 56,
                          ),
                        ),
                      ),
                    const SizedBox(height: 16),
                    if (replay.durationSeconds != null)
                      Text('Duration: ${_formatDuration(replay.durationSeconds!)}'),
                    Text('Qualities: ${replay.qualities.join(', ')}'),
                    if (replay.readyAt != null) Text('Ready: ${replay.readyAt}'),
                  ],
                ),
              ),
            ),
          ],
        );
    }
  }

  String _formatDuration(int seconds) {
    final minutes = seconds ~/ 60;
    final remaining = seconds % 60;
    return '$minutes:${remaining.toString().padLeft(2, '0')}';
  }
}

class _StatusPane extends StatelessWidget {
  const _StatusPane({
    required this.icon,
    required this.title,
    required this.body,
  });

  final IconData icon;
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(24),
      children: [
        const SizedBox(height: 40),
        Icon(icon, size: 48),
        const SizedBox(height: 16),
        Text(
          title,
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 8),
        Text(body, textAlign: TextAlign.center),
      ],
    );
  }
}

class _ErrorState extends StatelessWidget {
  const _ErrorState({required this.message, required this.onRetry});
  final String message;
  final Future<void> Function() onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(message, style: const TextStyle(color: Color(0xFFB91C1C))),
          const SizedBox(height: 12),
          TextButton(onPressed: () => onRetry(), child: const Text('Retry')),
        ],
      ),
    );
  }
}
