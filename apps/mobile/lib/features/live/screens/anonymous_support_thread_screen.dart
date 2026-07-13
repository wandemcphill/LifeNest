import 'package:flutter/material.dart';

import '../data/support_group_repository.dart';

/// Anonymous variant of the support group thread -- posts go through
/// SupportGroupRepository.createAnonymousMessage (POST
/// /support-groups/:id/anonymous-messages), which the backend force-flags
/// anonymous regardless of the caller's identity. No join step: anonymous
/// participation doesn't require appearing in the named participant list.
class AnonymousSupportThreadScreen extends StatefulWidget {
  const AnonymousSupportThreadScreen({
    super.key,
    required this.repository,
    required this.threadId,
    required this.userId,
  });

  final SupportGroupRepository repository;
  final String threadId;
  final String userId;

  @override
  State<AnonymousSupportThreadScreen> createState() =>
      _AnonymousSupportThreadScreenState();
}

class _AnonymousSupportThreadScreenState
    extends State<AnonymousSupportThreadScreen> {
  bool _loading = true;
  bool _sending = false;
  String? _error;
  SupportGroup? _group;
  final TextEditingController _message = TextEditingController();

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
      final group = await widget.repository.getSupportGroup(widget.threadId);
      if (!mounted) return;
      setState(() => _group = group);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not load this thread. Please try again.',
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _sendMessage() async {
    final body = _message.text.trim();
    if (body.isEmpty) return;
    setState(() => _sending = true);
    try {
      final result = await widget.repository.createAnonymousMessage(
        widget.threadId,
        SupportThreadMessageCommand(userId: widget.userId, body: body),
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
        const SnackBar(
          content: Text('Message could not be sent. Please try again.'),
        ),
      );
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final group = _group;
    return Scaffold(
      appBar: AppBar(title: const Text('Anonymous support thread')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null && group == null
                ? _ErrorState(message: _error!, onRetry: _load)
                : group == null
                    ? const SizedBox.shrink()
                    : Column(
                        children: [
                          const Padding(
                            padding: EdgeInsets.fromLTRB(16, 12, 16, 0),
                            child: Row(
                              children: [
                                Icon(Icons.visibility_off_outlined, size: 16),
                                SizedBox(width: 6),
                                Text(
                                  'Your identity is hidden. Posts show only an alias.',
                                  style: TextStyle(fontSize: 12),
                                ),
                              ],
                            ),
                          ),
                          Expanded(
                            child: ListView(
                              padding: const EdgeInsets.all(16),
                              children: [
                                if (group.thread.isEmpty)
                                  const Text('No messages yet.')
                                else
                                  for (final message in group.thread)
                                    Padding(
                                      padding: const EdgeInsets.symmetric(
                                        vertical: 6,
                                      ),
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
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
                                        hintText: 'Write anonymously…',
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
