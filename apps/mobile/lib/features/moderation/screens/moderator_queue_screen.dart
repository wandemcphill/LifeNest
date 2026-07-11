import 'package:flutter/material.dart';

import '../data/moderation_repository.dart';

const _pendingStatuses = <String>{
  'open',
  'in_review',
  'escalated',
  'crisis_escalated',
  'medical_escalated',
};

class ModeratorQueueScreen extends StatefulWidget {
  const ModeratorQueueScreen({super.key, required this.repository});

  final ModerationRepository repository;

  @override
  State<ModeratorQueueScreen> createState() => _ModeratorQueueScreenState();
}

class _ModeratorQueueScreenState extends State<ModeratorQueueScreen> {
  bool _loading = true;
  String? _error;
  List<ModerationCase> _cases = const [];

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
      final cases = await widget.repository.listCases();
      if (!mounted) return;
      setState(
        () => _cases = cases
            .where((c) => _pendingStatuses.contains(c.status))
            .toList(growable: false),
      );
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not load the moderation queue. Please try again.',
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Moderator queue')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
            ? _ErrorState(message: _error!, onRetry: _load)
            : _cases.isEmpty
            ? const Center(child: Text('Nothing pending review.'))
            : RefreshIndicator(
                onRefresh: _load,
                child: ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: _cases.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 8),
                  itemBuilder: (context, index) {
                    final item = _cases[index];
                    return Card(
                      child: ListTile(
                        title: Text(item.type),
                        subtitle: Text(
                          '${item.status} · ${item.severity}',
                        ),
                        trailing: item.escalationRequired
                            ? const Icon(
                                Icons.priority_high,
                                color: Color(0xFFB91C1C),
                              )
                            : null,
                        onTap: () => Navigator.of(context).pushNamed(
                          '/moderation/cases/${item.id}',
                        ),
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
