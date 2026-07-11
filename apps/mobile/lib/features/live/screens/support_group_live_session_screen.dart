import 'dart:async';

import 'package:flutter/material.dart';

import '../data/support_group_repository.dart';

class SupportGroupLiveSessionScreen extends StatefulWidget {
  const SupportGroupLiveSessionScreen({
    super.key,
    required this.repository,
    required this.groupId,
    required this.currentUserId,
  });

  final SupportGroupRepository repository;
  final String groupId;
  final String currentUserId;

  @override
  State<SupportGroupLiveSessionScreen> createState() =>
      _SupportGroupLiveSessionScreenState();
}

class _SupportGroupLiveSessionScreenState
    extends State<SupportGroupLiveSessionScreen> {
  bool _loading = true;
  String? _error;
  SupportGroup? _group;
  Timer? _refreshTimer;

  @override
  void initState() {
    super.initState();
    _load();
    _refreshTimer = Timer.periodic(const Duration(seconds: 15), (_) => _load());
  }

  @override
  void dispose() {
    _refreshTimer?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    if (!mounted) return;
    setState(() {
      _loading = _group == null;
      _error = null;
    });
    try {
      final group = await widget.repository.getSupportGroup(widget.groupId);
      if (!mounted) return;
      setState(() => _group = group);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not load this live session. Please try again.',
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final group = _group;
    return Scaffold(
      appBar: AppBar(
        title: Text(group == null ? 'Live session' : '${group.title} · Live'),
      ),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
            ? _ErrorState(message: _error!, onRetry: _load)
            : group == null
            ? const SizedBox.shrink()
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Row(
                    children: [
                      const Icon(Icons.circle, size: 10, color: Colors.red),
                      const SizedBox(width: 6),
                      const Text('Live now'),
                      const Spacer(),
                      Chip(
                        label: Text(
                          '${group.participantCount} present',
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Text(
                    'Participants',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 8),
                  if (group.participants.isEmpty)
                    const Text('No one has joined yet.')
                  else
                    for (final participant in group.participants)
                      ListTile(
                        dense: true,
                        leading: const CircleAvatar(
                          child: Icon(Icons.person_outline),
                        ),
                        title: Text(
                          participant.nameHidden
                              ? participant.alias
                              : participant.displayName,
                        ),
                      ),
                  const Divider(height: 32),
                  Text(
                    'Live thread',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 8),
                  if (group.thread.isEmpty)
                    const Text('No messages yet.')
                  else
                    for (final message in group.thread)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 6),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              message.authorAlias,
                              style: const TextStyle(fontWeight: FontWeight.w700),
                            ),
                            Text(message.body),
                          ],
                        ),
                      ),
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
