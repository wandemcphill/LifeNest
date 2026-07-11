import 'package:flutter/material.dart';

import '../data/support_group_repository.dart';

class SupportGroupDetailScreen extends StatefulWidget {
  const SupportGroupDetailScreen({
    super.key,
    required this.repository,
    required this.groupId,
    required this.currentUserId,
  });

  final SupportGroupRepository repository;
  final String groupId;
  final String currentUserId;

  @override
  State<SupportGroupDetailScreen> createState() =>
      _SupportGroupDetailScreenState();
}

class _SupportGroupDetailScreenState extends State<SupportGroupDetailScreen> {
  bool _loading = true;
  String? _error;
  SupportGroup? _group;
  final TextEditingController _message = TextEditingController();
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _message.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final group = await widget.repository.getSupportGroup(widget.groupId);
      if (!mounted) return;
      setState(() => _group = group);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not load this support group. Please try again.',
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  bool get _isParticipant {
    final group = _group;
    if (group == null) return false;
    return group.participants.any((p) => p.userId == widget.currentUserId);
  }

  Future<void> _join() async {
    try {
      final result = await widget.repository.joinSupportGroup(
        widget.groupId,
        SupportParticipantCommand(userId: widget.currentUserId),
      );
      if (!mounted) return;
      setState(() => _group = result.group);
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not join this group. Please try again.')),
      );
    }
  }

  Future<void> _sendMessage() async {
    final body = _message.text.trim();
    if (body.isEmpty) return;
    setState(() => _sending = true);
    try {
      final result = await widget.repository.createThreadMessage(
        widget.groupId,
        SupportThreadMessageCommand(userId: widget.currentUserId, body: body),
      );
      if (!mounted) return;
      final group = _group;
      if (group != null) {
        setState(() {
          _group = SupportGroup(
            id: group.id,
            title: group.title,
            platform: group.platform,
            threadOnly: group.threadOnly,
            participantNamesHidden: group.participantNamesHidden,
            anonymousAliases: group.anonymousAliases,
            participants: group.participants,
            participantCount: group.participantCount,
            thread: [...group.thread, result.message],
            tipping: group.tipping,
            createdAt: group.createdAt,
          );
        });
      }
      _message.clear();
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Message could not be sent. Please try again.')),
      );
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final group = _group;
    return Scaffold(
      appBar: AppBar(title: Text(group?.title ?? 'Support Group')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
            ? _ErrorState(message: _error!, onRetry: _load)
            : group == null
            ? const SizedBox.shrink()
            : Column(
                children: [
                  Expanded(
                    child: ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        Row(
                          children: [
                            Chip(
                              label: Text(
                                '${group.participantCount} participant'
                                '${group.participantCount == 1 ? '' : 's'}',
                              ),
                            ),
                            if (group.threadOnly) ...[
                              const SizedBox(width: 8),
                              const Chip(label: Text('Thread only')),
                            ],
                            if (group.participantNamesHidden) ...[
                              const SizedBox(width: 8),
                              const Chip(label: Text('Names hidden')),
                            ],
                          ],
                        ),
                        const SizedBox(height: 16),
                        if (!_isParticipant)
                          FilledButton(
                            onPressed: _join,
                            child: const Text('Join group'),
                          ),
                        const Divider(height: 32),
                        Text(
                          'Thread',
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
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                  Text(message.body),
                                ],
                              ),
                            ),
                      ],
                    ),
                  ),
                  if (_isParticipant)
                    SafeArea(
                      top: false,
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: _message,
                                decoration: const InputDecoration(
                                  hintText: 'Write a message…',
                                  border: OutlineInputBorder(),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            IconButton(
                              onPressed: _sending ? null : _sendMessage,
                              icon: const Icon(Icons.send_rounded),
                            ),
                          ],
                        ),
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
