import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/network/api_client.dart';
import '../data/messages_repository.dart';
import '../models/direct_message.dart';

const _paper = Color(0xFFF6F6F2);
const _ink = Color(0xFF18181B);

class DirectMessageThreadScreen extends StatefulWidget {
  const DirectMessageThreadScreen({
    super.key,
    required this.threadId,
    this.repository,
  });

  final String threadId;
  final MessagesRepository? repository;

  @override
  State<DirectMessageThreadScreen> createState() =>
      _DirectMessageThreadScreenState();
}

class _DirectMessageThreadScreenState extends State<DirectMessageThreadScreen> {
  final _body = TextEditingController();
  late Future<DirectMessageThread>? _future = _load();
  bool _sending = false;
  String? _notice;

  @override
  void didUpdateWidget(covariant DirectMessageThreadScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.threadId != widget.threadId ||
        oldWidget.repository != widget.repository) {
      _future = _load();
    }
  }

  @override
  void dispose() {
    _body.dispose();
    super.dispose();
  }

  Future<DirectMessageThread>? _load() {
    final repository = widget.repository;
    final id = widget.threadId.trim();
    if (repository == null || id.isEmpty) {
      return null;
    }
    return () async {
      final thread = await repository.getThread(id);
      if (thread.unreadCount > 0) {
        try {
          return await repository.markRead(id);
        } catch (_) {
          return thread;
        }
      }
      return thread;
    }();
  }

  Future<void> _send() async {
    final repository = widget.repository;
    final id = widget.threadId.trim();
    final body = _body.text.trim();
    if (repository == null || id.isEmpty || body.isEmpty || _sending) {
      return;
    }

    setState(() {
      _sending = true;
      _notice = null;
    });
    try {
      final message = await repository.sendMessage(threadId: id, body: body);
      if (!mounted) {
        return;
      }
      _body.clear();
      setState(() {
        _notice = message.body.isEmpty
            ? 'The message was sent.'
            : 'Sent from ${message.senderId}.';
        _future = _load();
      });
    } catch (error) {
      if (!mounted) {
        return;
      }
      setState(() => _notice = _failureBody(error));
    } finally {
      if (mounted) {
        setState(() => _sending = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final id = widget.threadId.trim();
    if (id.isEmpty) {
      return const Scaffold(
        backgroundColor: _paper,
        body: LifeNestStatusMessage(
          title: 'Thread unavailable',
          body: 'This direct message needs a thread id.',
        ),
      );
    }

    if (widget.repository == null) {
      return Scaffold(
        backgroundColor: _paper,
        body: DefaultTextStyle.merge(
          style: const TextStyle(color: _ink),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
            children: [
              const LifeNestPageHeader(
                title: 'Direct message',
                line: 'Participants and messages come from the inbox.',
              ),
              const SizedBox(height: 16),
              const LifeNestStatusMessage(
                title: 'Messages unavailable',
                body:
                    'This thread stays closed until a direct message repository is connected.',
              ),
              const SizedBox(height: 12),
              LifeNestRecordCard(title: 'Thread scope', detail: id),
            ],
          ),
        ),
      );
    }

    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: FutureBuilder<DirectMessageThread>(
          future: _future,
          builder: (context, snapshot) {
            final loading = snapshot.connectionState != ConnectionState.done;
            final thread = snapshot.data;
            final messages = thread?.messages ?? const <DirectMessage>[];
            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                LifeNestPageHeader(
                  title: 'Direct message',
                  line: thread == null || thread.participantIds.isEmpty
                      ? 'Participants stay limited to this thread.'
                      : thread.title,
                ),
                const SizedBox(height: 16),
                if (loading)
                  const LifeNestStatusMessage(
                    title: 'Loading messages',
                    body: 'Waiting for this thread.',
                  )
                else if (snapshot.hasError)
                  LifeNestStatusMessage(
                    title: _failureTitle(snapshot.error!),
                    body: _failureBody(snapshot.error!),
                  )
                else if (messages.isEmpty)
                  const LifeNestStatusMessage(
                    title: 'No messages',
                    body: 'This thread has no messages yet.',
                  )
                else
                  for (final message in messages)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: LifeNestRecordCard(
                        title: message.body,
                        detail: '${message.senderId} · ${message.createdAt}',
                      ),
                    ),
                if (_notice != null) ...[
                  const SizedBox(height: 12),
                  LifeNestStatusMessage(title: 'Update', body: _notice!),
                ],
                if (!loading && !snapshot.hasError) ...[
                  const SizedBox(height: 16),
                  TextField(
                    key: const ValueKey('direct-message-body'),
                    controller: _body,
                    minLines: 2,
                    maxLines: 4,
                    style: const TextStyle(color: _ink),
                    decoration: const InputDecoration(
                      hintText: 'Write a message',
                      filled: true,
                      fillColor: Colors.white,
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  FilledButton(
                    key: const ValueKey('direct-message-send'),
                    style: FilledButton.styleFrom(
                      backgroundColor: _ink,
                      foregroundColor: _paper,
                    ),
                    onPressed: _sending ? null : _send,
                    child: Text(_sending ? 'Sending' : 'Send'),
                  ),
                ],
              ],
            );
          },
        ),
      ),
    );
  }
}

String _failureTitle(Object error) {
  if (directMessagesUnauthorized(error)) {
    return 'Sign in required';
  }
  if (directMessagesMissing(error)) {
    return 'Thread unavailable';
  }
  return 'You are offline';
}

String _failureBody(Object error) {
  if (directMessagesUnauthorized(error)) {
    return 'Direct messages stay closed until this account is signed in.';
  }
  if (directMessagesMissing(error)) {
    return 'This direct message thread was not found for the signed-in account.';
  }
  if (error is ApiRequestException) {
    return 'Messages could not be loaded (${error.response.statusCode}).';
  }
  return 'Messages could not be loaded. Nothing was invented in their place.';
}
