import 'package:flutter/material.dart';

import '../data/marketplace_discovery_repository.dart';

/// Backed by GET /discovery/topics/:topicId -- a thin wrapper around the
/// discovery-core marketplace search that treats the topic id as a free-text
/// query and returns matching cards, since no standalone topic entity
/// exists in the backend.
class TopicDetailScreen extends StatefulWidget {
  const TopicDetailScreen({
    super.key,
    required this.repository,
    required this.topicId,
  });

  final MarketplaceDiscoveryRepository repository;
  final String topicId;

  @override
  State<TopicDetailScreen> createState() => _TopicDetailScreenState();
}

class _TopicDetailScreenState extends State<TopicDetailScreen> {
  bool _loading = true;
  String? _error;
  TopicDetail? _topic;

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
      final topic = await widget.repository.getTopicDetail(widget.topicId);
      if (!mounted) return;
      setState(() => _topic = topic);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not load this topic. Please try again.',
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final topic = _topic;
    return Scaffold(
      appBar: AppBar(title: Text(topic?.title ?? 'Topic')),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _load,
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _error != null && topic == null
                  ? _ErrorState(message: _error!, onRetry: _load)
                  : topic == null
                      ? const SizedBox.shrink()
                      : ListView(
                          padding: const EdgeInsets.all(16),
                          children: [
                            Text(
                              topic.description,
                              style: const TextStyle(color: Color(0xFF8A938D)),
                            ),
                            const SizedBox(height: 16),
                            if (topic.relatedCards.isEmpty)
                              const Text('No related results yet.')
                            else
                              for (final card in topic.relatedCards)
                                Card(
                                  margin: const EdgeInsets.only(bottom: 8),
                                  child: ListTile(
                                    title: Text(card.title),
                                    subtitle: card.subtitle != null
                                        ? Text(card.subtitle!)
                                        : null,
                                    trailing: card.trust.verified
                                        ? const Icon(
                                            Icons.verified_rounded,
                                            color: Color(0xFF1F6E43),
                                          )
                                        : null,
                                  ),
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
