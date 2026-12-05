import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../discovery/data/marketplace_discovery_repository.dart';
import '../../feed/data/nestreel_repository.dart';
import '../../live/data/live_room_repository.dart';

class HomeFeedShell extends StatefulWidget {
  const HomeFeedShell({
    super.key,
    required this.activeDistrict,
    this.onDistrictSelected,
    this.nestReelRepository,
    this.discoveryRepository,
    this.liveRoomRepository,
    this.accountId,
    this.scrollable = true,
  });

  final LifeNestDistrict activeDistrict;
  final ValueChanged<LifeNestDistrict>? onDistrictSelected;
  final NestReelRepository? nestReelRepository;
  final MarketplaceDiscoveryRepository? discoveryRepository;
  final LiveRoomRepository? liveRoomRepository;
  final String? accountId;
  final bool scrollable;

  @override
  State<HomeFeedShell> createState() => _HomeFeedShellState();
}

class _HomeFeedShellState extends State<HomeFeedShell> {
  late Future<_HomeBoard> _board;
  final Set<String> _saved = <String>{};

  @override
  void initState() {
    super.initState();
    _board = _load();
  }

  @override
  void didUpdateWidget(HomeFeedShell oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.activeDistrict.id != widget.activeDistrict.id ||
        oldWidget.nestReelRepository != widget.nestReelRepository) {
      _board = _load();
    }
  }

  Future<_HomeBoard> _load() async {
    final stories = await _stories();
    final rooms = await _rooms();
    final prompts = await _prompts();
    return _HomeBoard(stories: stories, rooms: rooms, prompts: prompts);
  }

  Future<_Load<List<NestReelFeedItem>>> _stories() async {
    final repository = widget.nestReelRepository;
    if (repository == null) {
      return const _Load(error: 'Home has no story repository.');
    }
    try {
      final response = await repository.fetchFeed(
        category: widget.activeDistrict.id,
      );
      return _Load(value: response.items);
    } catch (_) {
      return const _Load(error: 'Stories could not be loaded.');
    }
  }

  Future<_Load<List<LiveRoom>>> _rooms() async {
    final repository = widget.liveRoomRepository;
    if (repository == null) {
      return const _Load(value: <LiveRoom>[]);
    }
    try {
      final rooms = await repository.listRooms();
      return _Load(
        value: rooms
            .where(
              (room) =>
                  room.title.toLowerCase().contains(widget.activeDistrict.id) ||
                  room.visibility.isNotEmpty,
            )
            .take(6)
            .toList(growable: false),
      );
    } catch (_) {
      return const _Load(error: 'Rooms could not be loaded.');
    }
  }

  Future<_Load<List<MarketplaceDiscoveryCard>>> _prompts() async {
    final repository = widget.discoveryRepository;
    if (repository == null) {
      return const _Load(value: <MarketplaceDiscoveryCard>[]);
    }
    try {
      final response = await repository.search(
        MarketplaceDiscoveryQuery(
          query: widget.activeDistrict.label,
          district: widget.activeDistrict.id,
          limit: 8,
        ),
      );
      return _Load(value: response.results);
    } catch (_) {
      return const _Load(error: 'Practitioners could not be loaded.');
    }
  }

  Future<void> _save(NestReelFeedItem item) async {
    final repository = widget.nestReelRepository;
    if (repository == null) {
      return;
    }
    final result = await repository.recordAction(
      item.id,
      action: 'save',
      userId: widget.accountId,
      attempt: NestReelActionAttempt.create(reelId: item.id, action: 'save'),
    );
    if (!mounted || !result.accepted) {
      return;
    }
    setState(() => _saved.add(item.id));
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<_HomeBoard>(
      future: _board,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        final board = snapshot.data;
        if (board == null) {
          return const LifeNestStatusMessage(
            title: 'Home is empty',
            body: 'The home board did not return a record.',
          );
        }
        final children = <Widget>[
          LifeNestPageHeader(
            title: widget.activeDistrict.label,
            line: widget.activeDistrict.summary,
          ),
          if (board.stories.error != null)
            LifeNestStatusMessage(
              title: 'Stories unavailable',
              body: board.stories.error!,
            )
          else if (board.stories.value!.isEmpty)
            const LifeNestStatusMessage(
              title: 'No stories yet',
              body: 'This district has no stories to save.',
            )
          else
            LifeNestMasonry(
              children: [
                for (final item in board.stories.value!)
                  LifeNestQuestionCard(
                    prompt: item.title,
                    answer: item.caption,
                    credential: item.creator.displayName,
                    saved: _saved.contains(item.id),
                    onSave: () => _save(item),
                  ),
              ],
            ),
          LifeNestModuleShelf(
            title: 'Rooms',
            children: [
              if (board.rooms.error != null)
                LifeNestStatusMessage(
                  title: 'Rooms unavailable',
                  body: board.rooms.error!,
                )
              else if (board.rooms.value!.isEmpty)
                const LifeNestStatusMessage(
                  title: 'No rooms yet',
                  body: 'This district has no rooms open.',
                )
              else
                for (final room in board.rooms.value!)
                  LifeNestRecordCard(
                    title: room.title,
                    detail: '${room.roomNumber}',
                  ),
            ],
          ),
          LifeNestModuleShelf(
            title: 'Practitioners',
            children: [
              if (board.prompts.error != null)
                LifeNestStatusMessage(
                  title: 'Practitioners unavailable',
                  body: board.prompts.error!,
                )
              else if (board.prompts.value!.isEmpty)
                const LifeNestStatusMessage(
                  title: 'No practitioners yet',
                  body: 'This district has no practitioners to show.',
                )
              else
                for (final card in board.prompts.value!)
                  LifeNestRecordCard(
                    title: card.title,
                    detail: card.subtitle ?? card.kind,
                  ),
            ],
          ),
          Card(
            margin: EdgeInsets.zero,
            elevation: 0,
            color: const Color(0xFFEAF3F1),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
            ),
            child: ListTile(
              leading: const CircleAvatar(
                backgroundColor: Color(0xFFD3E8E3),
                child: Icon(Icons.diversity_3_rounded, color: Color(0xFF167D72)),
              ),
              title: const Text(
                'Family Care',
                style: TextStyle(fontWeight: FontWeight.w900),
              ),
              subtitle: const Text(
                'Invite trusted people to help coordinate appointments and care.',
              ),
              trailing: const Icon(Icons.chevron_right_rounded),
              onTap: () => Navigator.of(context).pushNamed('/care-circle'),
            ),
          ),
        ];
        if (!widget.scrollable) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: children,
          );
        }
        return ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 112),
          children: children,
        );
      },
    );
  }
}

class DistrictStartBoard extends StatelessWidget {
  const DistrictStartBoard({super.key, required this.onDistrictSelected});

  final ValueChanged<LifeNestDistrict> onDistrictSelected;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 20, 16, 112),
      children: [
        const LifeNestPageHeader(
          title: 'Districts',
          line: 'Open one to start. You can use more than one.',
        ),
        const SizedBox(height: 16),
        for (final district in DistrictRegistry.districts)
          LifeNestDistrictCard(
            key: ValueKey('district-start-${district.id}'),
            label: district.label,
            subtitle: district.subtitle,
            summary: district.summary,
            accent: Color(district.primaryColorValue),
            locked: district.id == DistrictRegistry.nextGen.id,
            onTap: () => onDistrictSelected(district),
          ),
      ],
    );
  }
}

class DistrictBoard extends StatelessWidget {
  const DistrictBoard({
    super.key,
    required this.activeDistrict,
    required this.onDistrictSelected,
    this.nestReelRepository,
    this.discoveryRepository,
    this.liveRoomRepository,
    this.accountId,
  });

  final LifeNestDistrict activeDistrict;
  final ValueChanged<LifeNestDistrict> onDistrictSelected;
  final NestReelRepository? nestReelRepository;
  final MarketplaceDiscoveryRepository? discoveryRepository;
  final LiveRoomRepository? liveRoomRepository;
  final String? accountId;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 20, 16, 112),
      children: [
        const LifeNestPageHeader(
          title: 'Districts',
          line: 'Switch the place you are in.',
        ),
        const SizedBox(height: 16),
        for (final district in DistrictRegistry.districts)
          LifeNestDistrictCard(
            key: ValueKey('district-tile-${district.id}'),
            label: district.label,
            subtitle: district.subtitle,
            summary: district.summary,
            accent: Color(district.primaryColorValue),
            selected: district.id == activeDistrict.id,
            locked: district.id == DistrictRegistry.nextGen.id,
            onTap: () => onDistrictSelected(district),
          ),
        const SizedBox(height: 12),
        HomeFeedShell(
          activeDistrict: activeDistrict,
          nestReelRepository: nestReelRepository,
          discoveryRepository: discoveryRepository,
          liveRoomRepository: liveRoomRepository,
          accountId: accountId,
          scrollable: false,
        ),
      ],
    );
  }
}

class _HomeBoard {
  const _HomeBoard({
    required this.stories,
    required this.rooms,
    required this.prompts,
  });

  final _Load<List<NestReelFeedItem>> stories;
  final _Load<List<LiveRoom>> rooms;
  final _Load<List<MarketplaceDiscoveryCard>> prompts;
}

class _Load<T> {
  const _Load({this.value, this.error});

  final T? value;
  final String? error;
}
