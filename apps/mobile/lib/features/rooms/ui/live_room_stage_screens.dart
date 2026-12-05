import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../live/data/live_room_repository.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

/// Host queue for stage requests. Review uses [LiveRoomRepository.reviewStageRequest].
class LiveRoomHostScreen extends StatefulWidget {
  const LiveRoomHostScreen({
    super.key,
    required this.roomId,
    this.repository,
    this.accountId,
  });

  final String roomId;
  final LiveRoomRepository? repository;
  final String? accountId;

  @override
  State<LiveRoomHostScreen> createState() => _LiveRoomHostScreenState();
}

class _LiveRoomHostScreenState extends State<LiveRoomHostScreen> {
  late Future<LiveRoom>? _room = _load();
  String? _reviewingId;

  Future<LiveRoom>? _load() {
    final repository = widget.repository;
    final roomId = widget.roomId.trim();
    if (repository == null || roomId.isEmpty) {
      return null;
    }
    return repository.getRoom(roomId);
  }

  Future<void> _review(LiveRoomRequest request, bool approved) async {
    final repository = widget.repository;
    final accountId = widget.accountId?.trim() ?? '';
    final roomId = widget.roomId.trim();
    if (repository == null ||
        accountId.isEmpty ||
        roomId.isEmpty ||
        request.id.trim().isEmpty) {
      return;
    }

    setState(() {
      _reviewingId = request.id;
    });
    try {
      await repository.reviewStageRequest(
        roomId,
        request.id,
        ReviewStageRequestCommand(creatorId: accountId, approved: approved),
      );
      if (!mounted) {
        return;
      }
      setState(() {
        _room = _load();
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('The stage request could not be reviewed.'),
        ),
      );
    } finally {
      if (mounted) {
        setState(() {
          _reviewingId = null;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final roomFuture = _room;
    if (roomFuture == null) {
      return const Scaffold(
        backgroundColor: _paper,
        body: LifeNestStatusMessage(
          title: 'Room unavailable',
          body: 'This host route needs a room id and a live room repository.',
        ),
      );
    }

    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: FutureBuilder<LiveRoom>(
          future: roomFuture,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snapshot.hasError || snapshot.data == null) {
              return const LifeNestStatusMessage(
                title: 'Room unavailable',
                body: 'This room could not be loaded.',
              );
            }

            final room = snapshot.data!;
            final accountId = widget.accountId?.trim() ?? '';
            final pending = room.requests
                .where((request) => request.status.toLowerCase() == 'pending')
                .toList(growable: false);

            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                LifeNestPageHeader(title: room.title, line: 'Host'),
                const SizedBox(height: 16),
                LifeNestRecordCard(
                  title: '${room.stage.speakerIds.length} speakers live',
                  detail:
                      '${room.stage.pendingRequestCount} pending requests · host ${room.stage.ownerId}',
                ),
                const SizedBox(height: 8),
                const LifeNestStatusMessage(
                  title: 'Stage review only',
                  body:
                      'Approve and decline use the stage-request queue. Mute, end-room, and broadcast controls are not on this screen.',
                ),
                LifeNestSection(
                  title: 'Requests',
                  child: room.requests.isEmpty
                      ? const LifeNestStatusMessage(
                          title: 'No stage requests',
                          body: 'This room has no stage requests.',
                        )
                      : Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            if (accountId.isEmpty)
                              const LifeNestStatusMessage(
                                title: 'Review needs an account',
                                body:
                                    'Stage requests are visible. Approve and decline stay off until a signed-in account is present.',
                              ),
                            for (final request in room.requests) ...[
                              LifeNestRecordCard(
                                title: request.type.isEmpty
                                    ? 'Stage request'
                                    : request.type,
                                detail: '${request.status} · ${request.userId}',
                              ),
                              if (accountId.isNotEmpty &&
                                  request.status.toLowerCase() == 'pending')
                                Padding(
                                  padding: const EdgeInsets.only(bottom: 12),
                                  child: Wrap(
                                    spacing: 10,
                                    runSpacing: 10,
                                    children: [
                                      OutlinedButton(
                                        style: OutlinedButton.styleFrom(
                                          foregroundColor: _ink,
                                        ),
                                        onPressed: _reviewingId == null
                                            ? () => _review(request, true)
                                            : null,
                                        child: Text(
                                          _reviewingId == request.id
                                              ? 'Reviewing...'
                                              : 'Approve',
                                        ),
                                      ),
                                      OutlinedButton(
                                        style: OutlinedButton.styleFrom(
                                          foregroundColor: _ink,
                                        ),
                                        onPressed: _reviewingId == null
                                            ? () => _review(request, false)
                                            : null,
                                        child: const Text('Decline'),
                                      ),
                                    ],
                                  ),
                                ),
                            ],
                            if (accountId.isNotEmpty && pending.isEmpty)
                              const LifeNestStatusMessage(
                                title: 'No pending stage requests',
                                body: 'Nothing is waiting for a host decision.',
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

/// Participant request to speak. Sends [LiveRoomRepository.requestStage].
class RequestToSpeakScreen extends StatefulWidget {
  const RequestToSpeakScreen({
    super.key,
    required this.roomId,
    this.repository,
    this.accountId,
  });

  final String roomId;
  final LiveRoomRepository? repository;
  final String? accountId;

  @override
  State<RequestToSpeakScreen> createState() => _RequestToSpeakScreenState();
}

class _RequestToSpeakScreenState extends State<RequestToSpeakScreen> {
  late Future<LiveRoom>? _room = _load();
  bool _requesting = false;

  Future<LiveRoom>? _load() {
    final repository = widget.repository;
    final roomId = widget.roomId.trim();
    if (repository == null || roomId.isEmpty) {
      return null;
    }
    return repository.getRoom(roomId);
  }

  Future<void> _requestStage() async {
    final repository = widget.repository;
    final accountId = widget.accountId?.trim() ?? '';
    final roomId = widget.roomId.trim();
    if (repository == null || accountId.isEmpty || roomId.isEmpty) {
      return;
    }

    setState(() {
      _requesting = true;
    });
    try {
      await repository.requestStage(
        roomId,
        LiveParticipantCommand(userId: accountId),
      );
      if (!mounted) {
        return;
      }
      setState(() {
        _room = _load();
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('The stage request could not be sent.')),
      );
    } finally {
      if (mounted) {
        setState(() {
          _requesting = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final roomFuture = _room;
    if (roomFuture == null) {
      return const Scaffold(
        backgroundColor: _paper,
        body: LifeNestStatusMessage(
          title: 'Room unavailable',
          body: 'Request to speak needs a room id and a live room repository.',
        ),
      );
    }

    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: FutureBuilder<LiveRoom>(
          future: roomFuture,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snapshot.hasError || snapshot.data == null) {
              return const LifeNestStatusMessage(
                title: 'Room unavailable',
                body: 'This room could not be loaded.',
              );
            }

            final room = snapshot.data!;
            final accountId = widget.accountId?.trim() ?? '';
            final mine = accountId.isEmpty
                ? const <LiveRoomRequest>[]
                : room.requests
                      .where((request) => request.userId == accountId)
                      .toList(growable: false);

            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                LifeNestPageHeader(title: room.title, line: 'Request to speak'),
                const SizedBox(height: 16),
                LifeNestRecordCard(
                  title: '${room.stage.pendingRequestCount} pending',
                  detail: room.visibility,
                ),
                const SizedBox(height: 12),
                if (accountId.isEmpty)
                  const LifeNestStatusMessage(
                    title: 'Request needs an account',
                    body:
                        'A signed-in member is required before a stage request can be sent.',
                  )
                else
                  OutlinedButton(
                    style: OutlinedButton.styleFrom(foregroundColor: _ink),
                    onPressed: _requesting ? null : _requestStage,
                    child: Text(
                      _requesting ? 'Requesting...' : 'Request to speak',
                    ),
                  ),
                const SizedBox(height: 16),
                LifeNestSection(
                  title: 'Your requests',
                  child: mine.isEmpty
                      ? const LifeNestStatusMessage(
                          title: 'No stage request yet',
                          body:
                              'Requests you send for this room will appear here.',
                        )
                      : Column(
                          children: [
                            for (final request in mine)
                              LifeNestRecordCard(
                                title: request.type.isEmpty
                                    ? 'Stage request'
                                    : request.type,
                                detail: request.status,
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
