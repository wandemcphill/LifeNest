import 'package:flutter/material.dart';

import '../data/creator_content_repository.dart';

class CreatorSchedulingScreen extends StatefulWidget {
  const CreatorSchedulingScreen({super.key, required this.repository});

  final CreatorContentRepository repository;

  @override
  State<CreatorSchedulingScreen> createState() =>
      _CreatorSchedulingScreenState();
}

class _CreatorSchedulingScreenState extends State<CreatorSchedulingScreen> {
  bool _loading = true;
  String? _error;
  List<CreatorContentItem> _drafts = const [];
  List<CreatorContentItem> _scheduled = const [];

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
      final drafts = await widget.repository.listContent(status: 'draft');
      final scheduled = await widget.repository.listContent(
        status: 'scheduled',
      );
      if (!mounted) return;
      setState(() {
        _drafts = drafts;
        _scheduled = scheduled;
      });
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not load your schedule. Please try again.',
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _schedule(CreatorContentItem item) async {
    final picked = await showDatePicker(
      context: context,
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 365)),
      initialDate: DateTime.now().add(const Duration(days: 1)),
    );
    if (picked == null || !mounted) return;

    try {
      await widget.repository.scheduleContent(
        item.id,
        picked.toUtc().toIso8601String(),
      );
      await _load();
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not schedule this draft.')),
      );
    }
  }

  Future<void> _unschedule(CreatorContentItem item) async {
    try {
      await widget.repository.unscheduleContent(item.id);
      await _load();
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Could not unschedule.')));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Scheduling')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
            ? _ErrorState(message: _error!, onRetry: _load)
            : RefreshIndicator(
                onRefresh: _load,
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    Text(
                      'Scheduled',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    if (_scheduled.isEmpty)
                      const Text('Nothing scheduled yet.')
                    else
                      for (final item in _scheduled)
                        Card(
                          child: ListTile(
                            title: Text(item.title),
                            subtitle: Text('Publishes ${item.scheduledFor}'),
                            trailing: TextButton(
                              onPressed: () => _unschedule(item),
                              child: const Text('Unschedule'),
                            ),
                          ),
                        ),
                    const Divider(height: 32),
                    Text(
                      'Drafts ready to schedule',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    if (_drafts.isEmpty)
                      const Text('No drafts to schedule.')
                    else
                      for (final item in _drafts)
                        Card(
                          child: ListTile(
                            title: Text(item.title),
                            trailing: TextButton(
                              onPressed: () => _schedule(item),
                              child: const Text('Schedule'),
                            ),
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
