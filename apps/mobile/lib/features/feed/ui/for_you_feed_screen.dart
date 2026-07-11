import 'package:flutter/material.dart';

import '../data/feed_repository.dart';

/// The ranked, district-aware discovery feed from `GET /feed`. Unlike a
/// social "for you" feed this isn't per-user personalized server-side yet
/// (the backend ranks by a fixed priority score, not engagement/interest) --
/// but it's real, live data rather than the static placeholder this route
/// rendered before.
class ForYouFeedScreen extends StatefulWidget {
  const ForYouFeedScreen({super.key, required this.repository, this.userId});

  final FeedRepository repository;
  final String? userId;

  @override
  State<ForYouFeedScreen> createState() => _ForYouFeedScreenState();
}

class _ForYouFeedScreenState extends State<ForYouFeedScreen> {
  bool _loading = true;
  String? _error;
  List<FeedSection> _sections = const [];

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
      final result = await widget.repository.getFeed(userId: widget.userId);
      if (!mounted) return;
      setState(() => _sections = result.sections);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not load the feed. Please try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('For You')),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _load,
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _error != null
              ? _ErrorState(message: _error!, onRetry: _load)
              : _sections.every((section) => section.items.isEmpty)
              ? const _EmptyState()
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    for (final section in _sections)
                      if (section.items.isNotEmpty)
                        _FeedSectionView(section: section),
                  ],
                ),
        ),
      ),
    );
  }
}

class _FeedSectionView extends StatelessWidget {
  const _FeedSectionView({required this.section});

  final FeedSection section;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            section.title,
            style: Theme.of(
              context,
            ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 8),
          for (final item in section.items) _FeedItemCard(item: item),
        ],
      ),
    );
  }
}

class _FeedItemCard extends StatelessWidget {
  const _FeedItemCard({required this.item});

  final FeedItem item;

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: ListTile(
        leading: Icon(_iconFor(item.type)),
        title: Text(item.title),
        subtitle: Text(item.subtitle),
        trailing: Text(item.district),
        onTap: () => Navigator.of(context).pushNamed(item.route),
      ),
    );
  }

  IconData _iconFor(String type) {
    return switch (type) {
      'live_room' => Icons.podcasts_rounded,
      'support_group' => Icons.groups_outlined,
      'replay' => Icons.play_circle_outline_rounded,
      'professional' => Icons.medical_services_outlined,
      'storefront' => Icons.storefront_outlined,
      _ => Icons.article_outlined,
    };
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState();

  @override
  Widget build(BuildContext context) {
    return const Center(child: Text('Nothing to show yet.'));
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
