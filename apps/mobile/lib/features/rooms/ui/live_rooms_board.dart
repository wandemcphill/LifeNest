import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../live/data/live_room_repository.dart';
import '../../live/data/replay_repository.dart';
import '../../live/data/support_group_repository.dart';

enum LiveRoomsBoardFocus { all, liveRooms, supportGroups, replays }

class LiveRoomsBoard extends StatefulWidget {
  const LiveRoomsBoard({
    super.key,
    this.liveRoomRepository,
    this.supportGroupRepository,
    this.replayRepository,
    this.accountId,
    this.focus = LiveRoomsBoardFocus.all,
  });

  final LiveRoomRepository? liveRoomRepository;
  final SupportGroupRepository? supportGroupRepository;
  final ReplayRepository? replayRepository;
  final String? accountId;
  final LiveRoomsBoardFocus focus;

  @override
  State<LiveRoomsBoard> createState() => _LiveRoomsBoardState();
}

class _LiveRoomsBoardState extends State<LiveRoomsBoard> {
  late Future<_RoomsBoard> _board = _load();
  final _roomTitle = TextEditingController();
  final _groupTitle = TextEditingController();
  bool _acting = false;
  String? _actionMessage;

  @override
  void dispose() {
    _roomTitle.dispose();
    _groupTitle.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    setState(() {
      _board = _load();
    });
  }

  Future<void> _createRoom() async {
    final repository = widget.liveRoomRepository;
    final accountId = widget.accountId?.trim() ?? '';
    final title = _roomTitle.text.trim();
    if (repository == null || _acting) {
      return;
    }
    if (accountId.isEmpty || title.isEmpty) {
      setState(() {
        _actionMessage = accountId.isEmpty
            ? 'Creating a room needs a signed-in account.'
            : 'A room title is required.';
      });
      return;
    }
    setState(() => _acting = true);
    try {
      await repository.createRoom(
        CreateLiveRoomRequest(title: title, creatorId: accountId),
      );
      _roomTitle.clear();
      if (!mounted) {
        return;
      }
      setState(() => _actionMessage = 'Room created.');
      await _reload();
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() => _actionMessage = 'The room could not be created.');
    } finally {
      if (mounted) {
        setState(() => _acting = false);
      }
    }
  }

  Future<void> _joinRoom(String roomId) async {
    final repository = widget.liveRoomRepository;
    final accountId = widget.accountId?.trim() ?? '';
    if (repository == null || _acting) {
      return;
    }
    if (accountId.isEmpty) {
      setState(() {
        _actionMessage = 'Joining a room needs a signed-in account.';
      });
      return;
    }
    setState(() => _acting = true);
    try {
      await repository.joinRoom(
        roomId,
        LiveParticipantCommand(userId: accountId),
      );
      if (!mounted) {
        return;
      }
      setState(() => _actionMessage = 'Joined the room.');
      await _reload();
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() => _actionMessage = 'The room could not be joined.');
    } finally {
      if (mounted) {
        setState(() => _acting = false);
      }
    }
  }

  Future<void> _createGroup() async {
    final repository = widget.supportGroupRepository;
    final title = _groupTitle.text.trim();
    if (repository == null || _acting) {
      return;
    }
    if (title.isEmpty) {
      setState(() => _actionMessage = 'A support group title is required.');
      return;
    }
    setState(() => _acting = true);
    try {
      await repository.createSupportGroup(CreateSupportGroupRequest(title: title));
      _groupTitle.clear();
      if (!mounted) {
        return;
      }
      setState(() => _actionMessage = 'Support group created.');
      await _reload();
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() => _actionMessage = 'The support group could not be created.');
    } finally {
      if (mounted) {
        setState(() => _acting = false);
      }
    }
  }

  Future<void> _joinGroup(String groupId) async {
    final repository = widget.supportGroupRepository;
    final accountId = widget.accountId?.trim() ?? '';
    if (repository == null || _acting) {
      return;
    }
    if (accountId.isEmpty) {
      setState(() {
        _actionMessage = 'Joining a support group needs a signed-in account.';
      });
      return;
    }
    setState(() => _acting = true);
    try {
      await repository.joinSupportGroup(
        groupId,
        SupportParticipantCommand(userId: accountId),
      );
      if (!mounted) {
        return;
      }
      setState(() => _actionMessage = 'Joined the support group.');
      await _reload();
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() => _actionMessage = 'The support group could not be joined.');
    } finally {
      if (mounted) {
        setState(() => _acting = false);
      }
    }
  }

  Future<_RoomsBoard> _load() async {
    return _RoomsBoard(
      rooms: await _rooms(),
      groups: await _groups(),
      replays: await _replays(),
    );
  }

  Future<_Section<List<LiveRoom>>> _rooms() async {
    final repository = widget.liveRoomRepository;
    if (repository == null) {
      return const _Section(error: 'Rooms have no repository.');
    }
    try {
      return _Section(value: await repository.listRooms());
    } catch (_) {
      return const _Section(error: 'Live rooms could not be loaded.');
    }
  }

  Future<_Section<List<SupportGroup>>> _groups() async {
    final repository = widget.supportGroupRepository;
    if (repository == null) {
      return const _Section(error: 'Support groups have no repository.');
    }
    try {
      return _Section(value: await repository.listSupportGroups());
    } catch (_) {
      return const _Section(error: 'Support groups could not be loaded.');
    }
  }

  Future<_Section<List<ReplayRecord>>> _replays() async {
    final repository = widget.replayRepository;
    if (repository == null) {
      return const _Section(error: 'Replays have no repository.');
    }
    try {
      return _Section(value: await repository.listReplays());
    } catch (_) {
      return const _Section(error: 'Replays could not be loaded.');
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<_RoomsBoard>(
      future: _board,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Scaffold(
            backgroundColor: Color(0xFFF6F6F2),
            body: Center(child: CircularProgressIndicator()),
          );
        }
        final board = snapshot.data!;
        final header = switch (widget.focus) {
          LiveRoomsBoardFocus.liveRooms => (
            title: 'Live lobby',
            line: 'Live rooms that are open.',
          ),
          LiveRoomsBoardFocus.supportGroups => (
            title: 'Support directory',
            line: 'Support groups that are open.',
          ),
          LiveRoomsBoardFocus.replays => (
            title: 'Replay library',
            line: 'Replays that are listed.',
          ),
          LiveRoomsBoardFocus.all => (
            title: 'Rooms',
            line: 'Live rooms, support groups, and replays.',
          ),
        };
        return Scaffold(
          backgroundColor: const Color(0xFFF6F6F2),
          body: ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 112),
          children: [
            LifeNestPageHeader(title: header.title, line: header.line),
            if (_actionMessage != null) ...[
              const SizedBox(height: 12),
              LifeNestStatusMessage(title: 'Update', body: _actionMessage!),
            ],
            if (_shows(LiveRoomsBoardFocus.liveRooms))
              _section<LiveRoom>(
                title: 'Live rooms',
                section: board.rooms,
                leading: widget.liveRoomRepository == null
                    ? const <Widget>[]
                    : <Widget>[
                        TextField(
                          key: const ValueKey('create-live-room-title'),
                          controller: _roomTitle,
                          decoration: const InputDecoration(
                            labelText: 'Room title',
                            border: OutlineInputBorder(),
                          ),
                        ),
                        const SizedBox(height: 8),
                        FilledButton(
                          key: const ValueKey('create-live-room'),
                          onPressed: _acting ? null : _createRoom,
                          child: const Text('Create room'),
                        ),
                        const SizedBox(height: 8),
                      ],
                itemTitle: (room) => room.title,
                itemDetail: (room) =>
                    '${room.participantCount} in the room · ${room.visibility}',
                onJoin: widget.liveRoomRepository == null
                    ? null
                    : (room) => _joinRoom(room.id),
                onOpen: (room) {
                  Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => LiveRoomPage(
                        roomId: room.id,
                        repository: widget.liveRoomRepository,
                        accountId: widget.accountId,
                      ),
                    ),
                  );
                },
              ),
            if (_shows(LiveRoomsBoardFocus.supportGroups))
              _section<SupportGroup>(
                title: 'Support groups',
                section: board.groups,
                leading: widget.supportGroupRepository == null
                    ? const <Widget>[]
                    : <Widget>[
                        TextField(
                          key: const ValueKey('create-support-group-title'),
                          controller: _groupTitle,
                          decoration: const InputDecoration(
                            labelText: 'Support group title',
                            border: OutlineInputBorder(),
                          ),
                        ),
                        const SizedBox(height: 8),
                        FilledButton(
                          key: const ValueKey('create-support-group'),
                          onPressed: _acting ? null : _createGroup,
                          child: const Text('Create support group'),
                        ),
                        const SizedBox(height: 8),
                      ],
                itemTitle: (group) => group.title,
                itemDetail: (group) => '${group.participantCount} in the group',
                onJoin: widget.supportGroupRepository == null
                    ? null
                    : (group) => _joinGroup(group.id),
                onOpen: (group) {
                  Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => SupportGroupPage(
                        groupId: group.id,
                        repository: widget.supportGroupRepository,
                        accountId: widget.accountId,
                      ),
                    ),
                  );
                },
              ),
            if (_shows(LiveRoomsBoardFocus.replays))
              _section<ReplayRecord>(
                title: 'Replays',
                section: board.replays,
                itemTitle: (replay) => replay.title,
                itemDetail: (replay) => replay.status,
                onOpen: (replay) {
                  Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => ReplayDetailPage(
                        replayId: replay.id,
                        repository: widget.replayRepository,
                      ),
                    ),
                  );
                },
              ),
          ],
          ),
        );
      },
    );
  }

  bool _shows(LiveRoomsBoardFocus section) {
    return widget.focus == LiveRoomsBoardFocus.all || widget.focus == section;
  }

  Widget _section<T>({
    required String title,
    required _Section<List<T>> section,
    required String Function(T item) itemTitle,
    String Function(T item)? itemDetail,
    void Function(T item)? onOpen,
    void Function(T item)? onJoin,
    List<Widget> leading = const <Widget>[],
  }) {
    final items = section.value;
    return LifeNestSection(
      title: title,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ...leading,
          if (section.error != null)
            LifeNestStatusMessage(
              title: '$title unavailable',
              body: section.error!,
            )
          else if (items == null || items.isEmpty)
            LifeNestStatusMessage(
              title: 'No $title',
              body: 'Nothing is open in this list.',
            )
          else
            for (final item in items) ...[
              LifeNestRecordCard(
                title: itemTitle(item),
                detail: itemDetail?.call(item),
                onTap: onOpen == null ? null : () => onOpen(item),
              ),
              if (onJoin != null)
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    key: ValueKey('join-${itemTitle(item)}'),
                    onPressed: _acting ? null : () => onJoin(item),
                    child: const Text('Join'),
                  ),
                ),
            ],
        ],
      ),
    );
  }
}

class _RoomsBoard {
  const _RoomsBoard({
    required this.rooms,
    required this.groups,
    required this.replays,
  });

  final _Section<List<LiveRoom>> rooms;
  final _Section<List<SupportGroup>> groups;
  final _Section<List<ReplayRecord>> replays;
}

class _Section<T> {
  const _Section({this.value, this.error});

  final T? value;
  final String? error;
}

class LiveRoomPage extends StatefulWidget {
  const LiveRoomPage({
    super.key,
    required this.roomId,
    this.repository,
    this.accountId,
  });

  final String roomId;
  final LiveRoomRepository? repository;
  final String? accountId;

  @override
  State<LiveRoomPage> createState() => _LiveRoomPageState();
}

class _LiveRoomPageState extends State<LiveRoomPage> {
  late Future<LiveRoom> _room = _load();
  late Future<_Section<List<ReplayRecord>>> _roomReplays = _loadRoomReplays();
  final _message = TextEditingController();
  bool _posting = false;
  bool _requesting = false;
  bool _joining = false;

  Future<void> _join() async {
    final repository = widget.repository;
    final accountId = widget.accountId?.trim() ?? '';
    if (repository == null || _joining) {
      return;
    }
    if (accountId.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Joining a room needs a signed-in account.')),
      );
      return;
    }
    setState(() => _joining = true);
    try {
      await repository.joinRoom(
        widget.roomId,
        LiveParticipantCommand(userId: accountId),
      );
      await _reload();
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('The room could not be joined.')),
      );
    } finally {
      if (mounted) {
        setState(() => _joining = false);
      }
    }
  }

  Future<LiveRoom> _load() {
    final repository = widget.repository;
    if (repository == null || widget.roomId.isEmpty) {
      return Future.error(StateError('missing room'));
    }
    return repository.getRoom(widget.roomId);
  }

  Future<_Section<List<ReplayRecord>>> _loadRoomReplays() async {
    final repository = widget.repository;
    if (repository == null || widget.roomId.isEmpty) {
      return const _Section(error: 'Room replays have no repository.');
    }
    try {
      return _Section(value: await repository.listRoomReplays(widget.roomId));
    } catch (_) {
      return const _Section(error: 'Room replays could not be loaded.');
    }
  }

  Future<void> _reload() async {
    setState(() {
      _room = _load();
      _roomReplays = _loadRoomReplays();
    });
  }

  Future<void> _post() async {
    final repository = widget.repository;
    final accountId = widget.accountId?.trim() ?? '';
    final body = _message.text.trim();
    if (repository == null || accountId.isEmpty || body.isEmpty) {
      return;
    }

    setState(() {
      _posting = true;
    });
    try {
      await repository.createThreadMessage(
        widget.roomId,
        LiveThreadMessageCommand(userId: accountId, body: body),
      );
      _message.clear();
      await _reload();
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('The room message could not be sent.')),
      );
    } finally {
      if (mounted) {
        setState(() {
          _posting = false;
        });
      }
    }
  }

  Future<void> _raiseHand() async {
    final repository = widget.repository;
    final accountId = widget.accountId?.trim() ?? '';
    if (repository == null || accountId.isEmpty) {
      return;
    }

    setState(() {
      _requesting = true;
    });
    try {
      await repository.raiseHand(
        widget.roomId,
        LiveParticipantCommand(userId: accountId),
      );
      await _reload();
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('The room request could not be sent.')),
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
  void dispose() {
    _message.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF6F6F2),
      body: FutureBuilder<LiveRoom>(
        future: _room,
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
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
            children: [
              LifeNestPageHeader(title: room.title, line: room.visibility),
              const SizedBox(height: 16),
              LifeNestSection(
                title: 'Room status',
                child: Column(
                  children: [
                    LifeNestRecordCard(
                      title: '${room.participantCount} in the room',
                      detail: '${room.mode} · ${room.platform}',
                    ),
                    LifeNestRecordCard(
                      title: '${room.stage.speakerIds.length} speakers live',
                      detail:
                          '${room.stage.pendingRequestCount} pending requests · host ${room.stage.ownerId}',
                    ),
                    if (room.requests.isNotEmpty)
                      for (final request in room.requests)
                        LifeNestRecordCard(
                          title: request.type,
                          detail: '${request.status} · ${request.userId}',
                        ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              LifeNestSection(
                title: 'Participants',
                child: Column(
                  children: [
                    for (final participant in room.participants)
                      LifeNestRecordCard(
                        title: participant.displayName,
                        detail: participant.role,
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              if (widget.accountId?.trim().isNotEmpty == true) ...[
                LifeNestSection(
                  title: 'Actions',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      TextField(
                        controller: _message,
                        minLines: 2,
                        maxLines: 4,
                        decoration: const InputDecoration(
                          hintText: 'Share a room check-in',
                          border: OutlineInputBorder(),
                        ),
                      ),
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 10,
                        runSpacing: 10,
                        children: [
                          FilledButton(
                            onPressed: _posting ? null : _post,
                            child: Text(
                              _posting ? 'Sending...' : 'Post message',
                            ),
                          ),
                          OutlinedButton(
                            key: const ValueKey('live-room-join'),
                            onPressed: _joining ? null : _join,
                            child: Text(_joining ? 'Joining...' : 'Join room'),
                          ),
                          OutlinedButton(
                            onPressed: _requesting ? null : _raiseHand,
                            child: Text(
                              _requesting ? 'Requesting...' : 'Raise hand',
                            ),
                          ),
                          OutlinedButton(
                            onPressed: () => Navigator.of(
                              context,
                            ).pushNamed('/live/rooms/${widget.roomId}/tips'),
                            child: const Text('Appreciate'),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
              ],
              LifeNestSection(
                title: 'Thread',
                child: room.thread.isEmpty
                    ? const LifeNestStatusMessage(
                        title: 'No messages',
                        body: 'This room has no thread yet.',
                      )
                    : Column(
                        children: [
                          for (final message in room.thread)
                            LifeNestRecordCard(
                              title: message.authorAlias.isEmpty
                                  ? 'Member'
                                  : message.authorAlias,
                              detail: message.body,
                            ),
                        ],
                      ),
              ),
              const SizedBox(height: 16),
              FutureBuilder<_Section<List<ReplayRecord>>>(
                future: _roomReplays,
                builder: (context, replaySnapshot) {
                  if (replaySnapshot.connectionState != ConnectionState.done) {
                    return const LifeNestSection(
                      title: 'Room replays',
                      child: Center(child: CircularProgressIndicator()),
                    );
                  }
                  final section =
                      replaySnapshot.data ??
                      const _Section<List<ReplayRecord>>(
                        error: 'Room replays could not be loaded.',
                      );
                  if (section.error != null) {
                    return LifeNestSection(
                      title: 'Room replays',
                      child: LifeNestStatusMessage(
                        title: 'Replays unavailable',
                        body: section.error!,
                      ),
                    );
                  }
                  final replays = section.value ?? const <ReplayRecord>[];
                  return LifeNestSection(
                    title: 'Room replays',
                    child: replays.isEmpty
                        ? const LifeNestStatusMessage(
                            title: 'No replays',
                            body: 'This room has no replays yet.',
                          )
                        : Column(
                            children: [
                              for (final replay in replays)
                                ListTile(
                                  contentPadding: EdgeInsets.zero,
                                  title: Text(replay.title),
                                  subtitle: Text('${replay.status} · ${replay.id}'),
                                  onTap: () => Navigator.of(context).pushNamed(
                                    '/replays/${replay.id}',
                                  ),
                                ),
                            ],
                          ),
                  );
                },
              ),
            ],
          );
        },
      ),
    );
  }
}

class SupportGroupPage extends StatefulWidget {
  const SupportGroupPage({
    super.key,
    required this.groupId,
    this.repository,
    this.accountId,
    this.liveSession = false,
  });

  final String groupId;
  final SupportGroupRepository? repository;
  final String? accountId;

  /// Detail (S034) stays false. The live-session route (S036) sets this true.
  final bool liveSession;

  @override
  State<SupportGroupPage> createState() => _SupportGroupPageState();
}

class _SupportGroupPageState extends State<SupportGroupPage> {
  late Future<SupportGroup> _group = _load();
  final _message = TextEditingController();
  bool _posting = false;
  bool _joining = false;

  Future<void> _join() async {
    final repository = widget.repository;
    final accountId = widget.accountId?.trim() ?? '';
    if (repository == null || _joining) {
      return;
    }
    if (accountId.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Joining a support group needs a signed-in account.'),
        ),
      );
      return;
    }
    setState(() => _joining = true);
    try {
      await repository.joinSupportGroup(
        widget.groupId,
        SupportParticipantCommand(userId: accountId),
      );
      await _reload();
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('The support group could not be joined.')),
      );
    } finally {
      if (mounted) {
        setState(() => _joining = false);
      }
    }
  }

  Future<SupportGroup> _load() {
    final repository = widget.repository;
    if (repository == null || widget.groupId.isEmpty) {
      return Future.error(StateError('missing group'));
    }
    return repository.getSupportGroup(widget.groupId);
  }

  Future<void> _reload() async {
    setState(() {
      _group = _load();
    });
  }

  Future<void> _post() async {
    final repository = widget.repository;
    final accountId = widget.accountId?.trim() ?? '';
    final body = _message.text.trim();
    if (repository == null || accountId.isEmpty || body.isEmpty) {
      return;
    }

    setState(() {
      _posting = true;
    });
    try {
      await repository.createThreadMessage(
        widget.groupId,
        SupportThreadMessageCommand(userId: accountId, body: body),
      );
      _message.clear();
      await _reload();
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('The group message could not be sent.')),
      );
    } finally {
      if (mounted) {
        setState(() {
          _posting = false;
        });
      }
    }
  }

  @override
  void dispose() {
    _message.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF6F6F2),
      body: FutureBuilder<SupportGroup>(
        future: _group,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError || snapshot.data == null) {
            return const LifeNestStatusMessage(
              title: 'Support group unavailable',
              body: 'This support group could not be loaded.',
            );
          }

          final group = snapshot.data!;
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
            children: [
              LifeNestPageHeader(
                title: group.title,
                line: widget.liveSession ? 'Live session' : 'Support group',
              ),
              const SizedBox(height: 16),
              if (widget.liveSession) ...[
                LifeNestSection(
                  key: const ValueKey('support-group-live-session'),
                  title: 'Live session',
                  child: LifeNestRecordCard(
                    title: group.threadOnly
                        ? 'Thread only'
                        : 'Live session listed',
                    detail: group.threadOnly
                        ? 'This group does not list a live session.'
                        : '${group.participantCount} in the group · ${group.platform}',
                  ),
                ),
                const SizedBox(height: 16),
              ],
              LifeNestSection(
                title: 'Group status',
                child: Column(
                  children: [
                    LifeNestRecordCard(
                      title: '${group.participantCount} in the group',
                      detail: group.threadOnly
                          ? 'Thread only'
                          : 'Live session available',
                    ),
                    LifeNestRecordCard(
                      title: group.anonymousAliases
                          ? 'Aliases stay visible'
                          : 'Names stay visible',
                      detail: group.platform,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              Align(
                alignment: Alignment.centerLeft,
                child: OutlinedButton(
                  key: const ValueKey('support-group-join'),
                  onPressed: _joining ? null : _join,
                  child: Text(_joining ? 'Joining...' : 'Join group'),
                ),
              ),
              const SizedBox(height: 16),
              if (widget.accountId?.trim().isNotEmpty == true) ...[
                LifeNestSection(
                  title: 'Post to the thread',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      TextField(
                        controller: _message,
                        minLines: 2,
                        maxLines: 4,
                        decoration: const InputDecoration(
                          hintText: 'Share a support update',
                          border: OutlineInputBorder(),
                        ),
                      ),
                      const SizedBox(height: 12),
                      FilledButton(
                        onPressed: _posting ? null : _post,
                        child: Text(_posting ? 'Sending...' : 'Post message'),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
              ],
              LifeNestSection(
                title: 'Participants',
                child: Column(
                  children: [
                    for (final participant in group.participants)
                      LifeNestRecordCard(
                        title: participant.alias,
                        detail: participant.nameHidden
                            ? 'Name hidden'
                            : participant.displayName,
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              LifeNestSection(
                title: 'Thread',
                child: group.thread.isEmpty
                    ? const LifeNestStatusMessage(
                        title: 'No thread yet',
                        body:
                            'Messages in this support group will appear here.',
                      )
                    : Column(
                        children: [
                          for (final message in group.thread)
                            LifeNestRecordCard(
                              title: message.authorAlias,
                              detail: message.body,
                            ),
                        ],
                      ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class ReplayDetailPage extends StatefulWidget {
  const ReplayDetailPage({super.key, required this.replayId, this.repository});

  final String replayId;
  final ReplayRepository? repository;

  @override
  State<ReplayDetailPage> createState() => _ReplayDetailPageState();
}

class _ReplayDetailPageState extends State<ReplayDetailPage> {
  late Future<ReplayRecord> _replay = _load();
  late Future<_Section<List<ReplayJob>>> _jobs = _loadJobs();
  bool _processing = false;
  bool _archiving = false;
  bool _workerProcessing = false;

  Future<ReplayRecord> _load() {
    final repository = widget.repository;
    if (repository == null || widget.replayId.isEmpty) {
      return Future.error(StateError('missing replay'));
    }
    return repository.getReplay(widget.replayId);
  }

  Future<_Section<List<ReplayJob>>> _loadJobs() async {
    final repository = widget.repository;
    if (repository == null || widget.replayId.isEmpty) {
      return const _Section(error: 'Replay jobs have no repository.');
    }
    try {
      final jobs = await repository.listReplayJobs();
      return _Section(
        value: jobs
            .where((job) => job.replayId == widget.replayId)
            .toList(growable: false),
      );
    } catch (_) {
      return const _Section(error: 'Replay jobs could not be loaded.');
    }
  }

  Future<void> _reload() async {
    setState(() {
      _replay = _load();
      _jobs = _loadJobs();
    });
  }

  Future<void> _process() async {
    final repository = widget.repository;
    if (repository == null) {
      return;
    }
    setState(() {
      _processing = true;
    });
    try {
      await repository.processReplay(widget.replayId);
      await _reload();
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('The replay could not be processed.')),
      );
    } finally {
      if (mounted) {
        setState(() {
          _processing = false;
        });
      }
    }
  }

  Future<void> _workerProcess() async {
    final repository = widget.repository;
    if (repository == null) {
      return;
    }
    setState(() {
      _workerProcessing = true;
    });
    try {
      await repository.workerProcessReplay(widget.replayId);
      await _reload();
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('The replay worker process could not be started.'),
        ),
      );
    } finally {
      if (mounted) {
        setState(() {
          _workerProcessing = false;
        });
      }
    }
  }

  Future<void> _archive() async {
    final repository = widget.repository;
    if (repository == null) {
      return;
    }
    setState(() {
      _archiving = true;
    });
    try {
      await repository.archiveReplay(widget.replayId);
      await _reload();
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('The replay could not be archived.')),
      );
    } finally {
      if (mounted) {
        setState(() {
          _archiving = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF6F6F2),
      body: FutureBuilder<ReplayRecord>(
        future: _replay,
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

          final replay = snapshot.data!;
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
            children: [
              LifeNestPageHeader(title: replay.title, line: 'Replay detail'),
              const SizedBox(height: 16),
              LifeNestSection(
                title: 'Replay status',
                child: Column(
                  children: [
                    LifeNestRecordCard(
                      title: replay.status,
                      detail: 'Room ${replay.roomId} · ${replay.platform}',
                    ),
                    LifeNestRecordCard(
                      title: replay.qualities.isEmpty
                          ? 'No quality labels yet'
                          : replay.qualities.join(', '),
                      detail: replay.readyAt ?? replay.updatedAt,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              FutureBuilder<_Section<List<ReplayJob>>>(
                future: _jobs,
                builder: (context, jobsSnapshot) {
                  if (jobsSnapshot.connectionState != ConnectionState.done) {
                    return const LifeNestSection(
                      title: 'Replay jobs',
                      child: Center(child: CircularProgressIndicator()),
                    );
                  }
                  final section =
                      jobsSnapshot.data ??
                      const _Section<List<ReplayJob>>(
                        error: 'Replay jobs could not be loaded.',
                      );
                  if (section.error != null) {
                    return LifeNestSection(
                      title: 'Replay jobs',
                      child: LifeNestStatusMessage(
                        title: 'Jobs unavailable',
                        body: section.error!,
                      ),
                    );
                  }
                  final jobs = section.value ?? const <ReplayJob>[];
                  return LifeNestSection(
                    title: 'Replay jobs',
                    child: jobs.isEmpty
                        ? const LifeNestStatusMessage(
                            title: 'No jobs',
                            body:
                                'No replay jobs were returned for this replay.',
                          )
                        : Column(
                            children: [
                              for (final job in jobs)
                                LifeNestRecordCard(
                                  title: '${job.status} · ${job.attempts} attempts',
                                  detail: job.error == null || job.error!.isEmpty
                                      ? '${job.id} · ${job.updatedAt}'
                                      : '${job.id} · ${job.error}',
                                ),
                            ],
                          ),
                  );
                },
              ),
              const SizedBox(height: 16),
              LifeNestSection(
                title: 'Actions',
                child: Wrap(
                  spacing: 10,
                  runSpacing: 10,
                  children: [
                    FilledButton(
                      onPressed: _processing ? null : _process,
                      child: Text(
                        _processing ? 'Processing...' : 'Process replay',
                      ),
                    ),
                    OutlinedButton(
                      onPressed: _workerProcessing ? null : _workerProcess,
                      child: Text(
                        _workerProcessing
                            ? 'Worker processing...'
                            : 'Worker process',
                      ),
                    ),
                    OutlinedButton(
                      onPressed: _archiving ? null : _archive,
                      child: Text(
                        _archiving ? 'Archiving...' : 'Archive replay',
                      ),
                    ),
                    OutlinedButton(
                      onPressed: () => Navigator.of(
                        context,
                      ).pushNamed('/live/rooms/${replay.roomId}/tips'),
                      child: const Text('Appreciate'),
                    ),
                    OutlinedButton(
                      onPressed: () => Navigator.of(
                        context,
                      ).pushNamed('/live/rooms/${replay.roomId}'),
                      child: const Text('Open room'),
                    ),
                  ],
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class LiveReconnectScreen extends StatefulWidget {
  const LiveReconnectScreen({super.key, this.repository});

  final LiveRoomRepository? repository;

  @override
  State<LiveReconnectScreen> createState() => _LiveReconnectScreenState();
}

class _LiveReconnectScreenState extends State<LiveReconnectScreen> {
  late Future<List<LiveRoom>> _rooms = _load();

  Future<List<LiveRoom>> _load() async {
    final repository = widget.repository;
    if (repository == null) {
      return const <LiveRoom>[];
    }
    return repository.listRooms();
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<LiveRoom>>(
      future: _rooms,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        final rooms = snapshot.data ?? const <LiveRoom>[];
        return ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: [
            const LifeNestPageHeader(
              title: 'Reconnect',
              line:
                  'Return to rooms that were already open on this member path.',
            ),
            const SizedBox(height: 16),
            if (rooms.isEmpty)
              const LifeNestStatusMessage(
                title: 'No live rooms to reconnect',
                body: 'Open rooms will appear here if the connection drops.',
              )
            else
              for (final room in rooms)
                LifeNestRecordCard(
                  title: room.title,
                  detail: '${room.participantCount} in the room',
                  onTap: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => LiveRoomPage(
                          roomId: room.id,
                          repository: widget.repository,
                        ),
                      ),
                    );
                  },
                ),
          ],
        );
      },
    );
  }
}
