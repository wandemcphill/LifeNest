import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/network/api_client.dart';
import '../data/messages_repository.dart';
import '../models/direct_message.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

class MessagesInboxScreen extends StatefulWidget {
  const MessagesInboxScreen({super.key, this.repository});

  final MessagesRepository? repository;

  @override
  State<MessagesInboxScreen> createState() => _MessagesInboxScreenState();
}

class _MessagesInboxScreenState extends State<MessagesInboxScreen> {
  final _recipient = TextEditingController();
  final _body = TextEditingController();
  Future<List<DirectMessageThreadSummary>>? _future;
  bool _opening = false;
  String? _notice;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant MessagesInboxScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository) {
      _load();
    }
  }

  @override
  void dispose() {
    _recipient.dispose();
    _body.dispose();
    super.dispose();
  }

  void _load() {
    final repository = widget.repository;
    _future = repository?.listInbox();
  }

  Future<void> _openThread() async {
    final repository = widget.repository;
    final recipientId = _recipient.text.trim();
    if (repository == null || recipientId.isEmpty || _opening) {
      return;
    }

    setState(() {
      _opening = true;
      _notice = null;
    });
    try {
      final thread = await repository.openThread(
        participantIds: <String>[recipientId],
        body: _body.text,
      );
      if (!mounted) {
        return;
      }
      _recipient.clear();
      _body.clear();
      setState(() {
        _future = repository.listInbox();
        _notice = thread.id.isEmpty
            ? 'The thread did not include an id.'
            : 'Thread ${thread.id} is open.';
      });
      if (thread.id.isNotEmpty) {
        await Navigator.of(
          context,
        ).pushNamed('/messages/${Uri.encodeComponent(thread.id)}');
      }
    } catch (error) {
      if (!mounted) {
        return;
      }
      setState(() => _notice = _failureBody(error));
    } finally {
      if (mounted) {
        setState(() => _opening = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: widget.repository == null
            ? ListView(
                padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
                children: const [
                  LifeNestPageHeader(
                    title: 'Messages',
                    line: 'Direct messages.',
                  ),
                  SizedBox(height: 16),
                  LifeNestStatusMessage(
                    title: 'Messages unavailable',
                    body:
                        'There is no message inbox to show. Threads are not listed here.',
                  ),
                ],
              )
            : FutureBuilder<List<DirectMessageThreadSummary>>(
                future: _future,
                builder: (context, snapshot) {
                  final loading =
                      snapshot.connectionState != ConnectionState.done;
                  final threads =
                      snapshot.data ?? const <DirectMessageThreadSummary>[];
                  return ListView(
                    padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
                    children: [
                      const LifeNestPageHeader(
                        title: 'Messages',
                        line: 'Direct messages.',
                      ),
                      const SizedBox(height: 16),
                      if (loading)
                        const LifeNestStatusMessage(
                          title: 'Loading messages',
                          body: 'Waiting for the inbox.',
                        )
                      else if (snapshot.hasError)
                        LifeNestStatusMessage(
                          title: _failureTitle(snapshot.error!),
                          body: _failureBody(snapshot.error!),
                        )
                      else if (threads.isEmpty)
                        const LifeNestStatusMessage(
                          title: 'No messages',
                          body:
                              'This inbox is empty. Direct messages appear here after a participant sends one.',
                        )
                      else
                        for (final thread in threads)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 12),
                            child: LifeNestRecordCard(
                              title: thread.hasUnread
                                  ? '${thread.title} (${thread.unreadCount} unread)'
                                  : thread.title,
                              detail:
                                  thread.lastMessage?.body ??
                                  'No messages yet.',
                              onTap: () async {
                                await Navigator.of(context).pushNamed(
                                  '/messages/${Uri.encodeComponent(thread.id)}',
                                );
                                if (!mounted) {
                                  return;
                                }
                                setState(_load);
                              },
                            ),
                          ),
                      if (_notice != null) ...[
                        const SizedBox(height: 12),
                        LifeNestStatusMessage(title: 'Update', body: _notice!),
                      ],
                      if (!loading && !snapshot.hasError) ...[
                        const SizedBox(height: 16),
                        TextField(
                          key: const ValueKey('direct-message-recipient'),
                          controller: _recipient,
                          style: const TextStyle(color: _ink),
                          decoration: const InputDecoration(
                            hintText: 'Participant id',
                            filled: true,
                            fillColor: Colors.white,
                            border: OutlineInputBorder(),
                          ),
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          key: const ValueKey('direct-message-open-body'),
                          controller: _body,
                          minLines: 2,
                          maxLines: 4,
                          style: const TextStyle(color: _ink),
                          decoration: const InputDecoration(
                            hintText: 'First message',
                            filled: true,
                            fillColor: Colors.white,
                            border: OutlineInputBorder(),
                          ),
                        ),
                        const SizedBox(height: 12),
                        FilledButton(
                          key: const ValueKey('direct-message-open'),
                          style: FilledButton.styleFrom(
                            backgroundColor: _ink,
                            foregroundColor: _paper,
                          ),
                          onPressed: _opening ? null : _openThread,
                          child: Text(_opening ? 'Opening' : 'Start thread'),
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
  return 'You are offline';
}

String _failureBody(Object error) {
  if (directMessagesUnauthorized(error)) {
    return 'Direct messages stay closed until this account is signed in.';
  }
  if (error is ApiRequestException) {
    return 'Messages could not be loaded (${error.response.statusCode}).';
  }
  return 'Messages could not be loaded. Nothing was invented in their place.';
}
