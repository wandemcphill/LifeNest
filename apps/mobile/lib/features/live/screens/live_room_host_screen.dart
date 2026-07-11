import 'package:flutter/material.dart';

import '../data/live_room_repository.dart';

/// Host controls for a live room: pending stage requests (approve/decline)
/// and the current speaker roster. Reviewing a request refreshes the room
/// from the server rather than mutating local state, since approval also
/// moves the participant onto the stage server-side.
class LiveRoomHostScreen extends StatefulWidget {
  const LiveRoomHostScreen({
    super.key,
    required this.repository,
    required this.roomId,
    required this.hostUserId,
  });

  final LiveRoomRepository repository;
  final String roomId;
  final String hostUserId;

  @override
  State<LiveRoomHostScreen> createState() => _LiveRoomHostScreenState();
}

class _LiveRoomHostScreenState extends State<LiveRoomHostScreen> {
  bool _loading = true;
  String? _error;
  LiveRoom? _room;
  final Set<String> _reviewing = {};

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

  Future<void> _review(String requestId, bool approved) async {
    setState(() => _reviewing.add(requestId));
    try {
      await widget.repository.reviewStageRequest(
        widget.roomId,
        requestId,
        ReviewStageRequestCommand(
          creatorId: widget.hostUserId,
          approved: approved,
        ),
      );
      await _load();
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not update this request.')),
      );
    } finally {
      if (mounted) setState(() => _reviewing.remove(requestId));
    }
  }

  @override
  Widget build(BuildContext context) {
    final room = _room;
    return Scaffold(
      appBar: AppBar(title: Text(room?.title ?? 'Room host')),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _load,
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _error != null
              ? _ErrorState(message: _error!, onRetry: _load)
              : room == null
              ? const SizedBox.shrink()
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    Row(
                      children: [
                        Chip(
                          label: Text(
                            '${room.participantCount} listening',
                          ),
                        ),
                        const SizedBox(width: 8),
                        Chip(
                          label: Text('${room.stage.speakerIds.length} on stage'),
                        ),
                      ],
                    ),
                    const Divider(height: 32),
                    Text(
                      'Stage requests',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    if (room.requests.where((r) => r.status == 'pending').isEmpty)
                      const Text('No pending requests.')
                    else
                      for (final request in room.requests.where(
                        (r) => r.status == 'pending',
                      ))
                        Card(
                          margin: const EdgeInsets.only(bottom: 8),
                          child: ListTile(
                            title: Text(request.userId),
                            subtitle: Text('${request.type} request'),
                            trailing: _reviewing.contains(request.id)
                                ? const SizedBox(
                                    width: 20,
                                    height: 20,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                    ),
                                  )
                                : Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      IconButton(
                                        icon: const Icon(
                                          Icons.check_circle_outline_rounded,
                                          color: Color(0xFF1F6E43),
                                        ),
                                        onPressed: () =>
                                            _review(request.id, true),
                                      ),
                                      IconButton(
                                        icon: const Icon(
                                          Icons.cancel_outlined,
                                          color: Color(0xFFB91C1C),
                                        ),
                                        onPressed: () =>
                                            _review(request.id, false),
                                      ),
                                    ],
                                  ),
                          ),
                        ),
                    const Divider(height: 32),
                    Text(
                      'On stage',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    for (final participant in room.participants.where(
                      (p) => room.stage.speakerIds.contains(p.userId),
                    ))
                      ListTile(
                        leading: const Icon(Icons.mic_rounded),
                        title: Text(participant.displayName),
                        subtitle: Text(participant.role),
                      ),
                  ],
                ),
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
