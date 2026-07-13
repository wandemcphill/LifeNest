import 'package:flutter/material.dart';

import '../data/live_room_repository.dart';

/// Lets a room participant ask the host for stage access. Backed by
/// LiveRoomRepository.requestStage (POST /rooms/:id/stage-requests) -- the
/// host reviews and approves it separately (existing host controls in
/// LiveRoomHostScreen).
class RequestToSpeakScreen extends StatefulWidget {
  const RequestToSpeakScreen({
    super.key,
    required this.repository,
    required this.roomId,
    required this.userId,
  });

  final LiveRoomRepository repository;
  final String roomId;
  final String userId;

  @override
  State<RequestToSpeakScreen> createState() => _RequestToSpeakScreenState();
}

class _RequestToSpeakScreenState extends State<RequestToSpeakScreen> {
  bool _loading = true;
  bool _submitting = false;
  String? _error;
  LiveRoom? _room;
  LiveRoomRequestResult? _result;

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
      final room = await widget.repository.getRoom(widget.roomId);
      if (!mounted) return;
      setState(() => _room = room);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not load this room. Please try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _submit() async {
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final result = await widget.repository.requestStage(
        widget.roomId,
        LiveParticipantCommand(userId: widget.userId),
      );
      if (!mounted) return;
      setState(() => _result = result);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not send your request. Please try again.');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final room = _room;
    final result = _result;
    return Scaffold(
      appBar: AppBar(title: const Text('Request to speak')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null && room == null
                ? _ErrorState(message: _error!, onRetry: _load)
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (room != null) ...[
                        Text(
                          room.title,
                          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${room.participantCount} in the room',
                          style: const TextStyle(color: Color(0xFF8A938D)),
                        ),
                        const SizedBox(height: 20),
                      ],
                      if (result != null)
                        Card(
                          child: Padding(
                            padding: const EdgeInsets.all(20),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Row(
                                  children: [
                                    Icon(Icons.check_circle_rounded, color: Color(0xFF1F6E43)),
                                    SizedBox(width: 8),
                                    Text(
                                      'Request sent',
                                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  'Status: ${result.request.status}',
                                  style: const TextStyle(color: Color(0xFF8A938D)),
                                ),
                              ],
                            ),
                          ),
                        )
                      else ...[
                        const Text(
                          'The host will be notified. You can join the stage once they approve your request.',
                        ),
                        if (_error != null) ...[
                          const SizedBox(height: 8),
                          Text(_error!, style: const TextStyle(color: Color(0xFFB91C1C))),
                        ],
                        const SizedBox(height: 16),
                        SizedBox(
                          width: double.infinity,
                          child: FilledButton(
                            onPressed: _submitting ? null : _submit,
                            child: _submitting
                                ? const SizedBox(
                                    width: 20,
                                    height: 20,
                                    child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                                  )
                                : const Text('Request to speak'),
                          ),
                        ),
                      ],
                    ],
                  ),
      ),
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
