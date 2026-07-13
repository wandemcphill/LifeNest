import 'package:flutter/material.dart';

import '../data/live_room_repository.dart';

/// Shown after a dropped connection: lists currently live rooms so the user
/// can rejoin one. There's no single "the room I was in" concept server-side
/// (no session/presence store keyed by user+room survives a disconnect), so
/// this surfaces the live room list rather than guessing -- the user picks
/// the room to reconnect to.
class LiveReconnectScreen extends StatefulWidget {
  const LiveReconnectScreen({
    super.key,
    required this.repository,
    required this.userId,
  });

  final LiveRoomRepository repository;
  final String userId;

  @override
  State<LiveReconnectScreen> createState() => _LiveReconnectScreenState();
}

class _LiveReconnectScreenState extends State<LiveReconnectScreen> {
  bool _loading = true;
  String? _error;
  List<LiveRoom> _rooms = const [];
  String? _rejoiningRoomId;
  String? _reconnectedRoomTitle;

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
      final rooms = await widget.repository.listRooms();
      if (!mounted) return;
      setState(() => _rooms = rooms);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not load live rooms. Please try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _reconnect(LiveRoom room) async {
    setState(() {
      _rejoiningRoomId = room.id;
      _error = null;
    });
    try {
      final result = await widget.repository.joinRoom(
        room.id,
        LiveParticipantCommand(userId: widget.userId),
      );
      if (!mounted) return;
      setState(() {
        _reconnectedRoomTitle = result.room.title;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not reconnect. Please try again.');
    } finally {
      if (mounted) setState(() => _rejoiningRoomId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final reconnectedTitle = _reconnectedRoomTitle;
    return Scaffold(
      appBar: AppBar(title: const Text('Reconnect')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : reconnectedTitle != null
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.wifi_rounded, color: Color(0xFF1F6E43), size: 40),
                          const SizedBox(height: 12),
                          Text(
                            'Reconnected to $reconnectedTitle',
                            textAlign: TextAlign.center,
                            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
                          ),
                        ],
                      ),
                    ),
                  )
                : _error != null && _rooms.isEmpty
                    ? _ErrorState(message: _error!, onRetry: _load)
                    : RefreshIndicator(
                        onRefresh: _load,
                        child: _rooms.isEmpty
                            ? ListView(
                                children: const [
                                  Padding(
                                    padding: EdgeInsets.symmetric(vertical: 80),
                                    child: Center(child: Text('No live rooms right now.')),
                                  ),
                                ],
                              )
                            : ListView.builder(
                                padding: const EdgeInsets.all(16),
                                itemCount: _rooms.length,
                                itemBuilder: (context, index) {
                                  final room = _rooms[index];
                                  final rejoining = _rejoiningRoomId == room.id;
                                  return Card(
                                    margin: const EdgeInsets.only(bottom: 8),
                                    child: ListTile(
                                      title: Text(room.title),
                                      subtitle: Text('${room.participantCount} in the room'),
                                      trailing: rejoining
                                          ? const SizedBox(
                                              width: 20,
                                              height: 20,
                                              child: CircularProgressIndicator(strokeWidth: 2),
                                            )
                                          : const Icon(Icons.chevron_right),
                                      onTap: rejoining ? null : () => _reconnect(room),
                                    ),
                                  );
                                },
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
