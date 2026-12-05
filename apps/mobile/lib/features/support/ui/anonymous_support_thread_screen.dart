import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/network/api_client.dart';
import '../../live/data/support_group_repository.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

/// Participant-safe read for an anonymous support thread.
///
/// Names, emails, and account ids are not rendered. There are no escalation actions.
class AnonymousSupportThreadScreen extends StatefulWidget {
  const AnonymousSupportThreadScreen({
    super.key,
    required this.threadId,
    this.repository,
    this.accountId,
  });

  final String threadId;
  final SupportGroupRepository? repository;
  final String? accountId;

  @override
  State<AnonymousSupportThreadScreen> createState() =>
      _AnonymousSupportThreadScreenState();
}

class _AnonymousSupportThreadScreenState
    extends State<AnonymousSupportThreadScreen> {
  final _message = TextEditingController();
  late Future<AnonymousThreadRead>? _future = _load();
  bool _posting = false;
  String? _notice;

  Future<AnonymousThreadRead>? _load() {
    final repository = widget.repository;
    final id = widget.threadId.trim();
    if (repository == null || id.isEmpty) {
      return null;
    }
    return repository.readAnonymousThread(id);
  }

  @override
  void dispose() {
    _message.dispose();
    super.dispose();
  }

  Future<void> _post() async {
    final repository = widget.repository;
    final id = widget.threadId.trim();
    final body = _message.text.trim();
    if (repository == null || id.isEmpty || body.isEmpty || _posting) {
      return;
    }
    setState(() {
      _posting = true;
      _notice = null;
    });
    try {
      final message = await repository.postAnonymousMessage(
        id,
        body: body,
        userId: widget.accountId,
      );
      if (!mounted) {
        return;
      }
      _message.clear();
      setState(() {
        _notice = message.body.isEmpty
            ? 'The message was sent.'
            : 'Sent as ${message.label}.';
        _future = _load();
      });
    } catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _notice = error is ApiRequestException
            ? 'The message could not be sent (${error.response.statusCode}).'
            : 'The message could not be sent.';
      });
    } finally {
      if (mounted) {
        setState(() => _posting = false);
      }
    }
  }

  Future<void> _openCommunityThread() async {
    final repository = widget.repository;
    if (repository == null || _posting) {
      return;
    }
    setState(() {
      _posting = true;
      _notice = null;
    });
    try {
      final receipt = await repository.openCommunitySupportThread();
      if (!mounted) {
        return;
      }
      final parts = <String>[
        if (receipt.anonymous == null)
          'The response did not say whether the thread is anonymous.'
        else if (receipt.anonymous!)
          'The thread is anonymous.'
        else
          'The thread was not marked anonymous.',
        if (receipt.participantNamesHidden == true) 'Names stay hidden.',
        if (receipt.messages.isEmpty)
          'This response did not include messages.',
      ];
      setState(() => _notice = parts.join(' '));
    } catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _notice = error is ApiRequestException
            ? 'A community thread could not be opened (${error.response.statusCode}).'
            : 'A community thread could not be opened.';
      });
    } finally {
      if (mounted) {
        setState(() => _posting = false);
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
          body: 'This anonymous thread needs a thread id.',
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
                title: 'Anonymous thread',
                line: 'Names and contact details stay hidden.',
              ),
              const SizedBox(height: 16),
              const LifeNestStatusMessage(
                title: 'Messages unavailable',
                body:
                    'The thread body stays hidden until a participant-safe anonymous read is connected.',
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
        child: FutureBuilder<AnonymousThreadRead>(
          future: _future,
          builder: (context, snapshot) {
            final loading = snapshot.connectionState != ConnectionState.done;
            final thread = snapshot.data;
            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                const LifeNestPageHeader(
                  title: 'Anonymous thread',
                  line: 'Names and contact details stay hidden.',
                ),
                const SizedBox(height: 16),
                LifeNestRecordCard(title: 'Thread scope', detail: id),
                const SizedBox(height: 12),
                if (loading)
                  const LifeNestStatusMessage(
                    title: 'Loading thread',
                    body: 'Waiting for the anonymous thread.',
                  )
                else if (snapshot.hasError)
                  LifeNestStatusMessage(
                    title: 'Thread could not be loaded',
                    body: snapshot.error is ApiRequestException
                        ? 'The anonymous thread could not be loaded (${(snapshot.error! as ApiRequestException).response.statusCode}).'
                        : 'The anonymous thread could not be loaded.',
                  )
                else if (thread == null || thread.messages.isEmpty)
                  const LifeNestStatusMessage(
                    title: 'No messages',
                    body: 'This thread has no anonymous messages.',
                  )
                else
                  for (final message in thread.messages)
                    LifeNestRecordCard(
                      title: message.label,
                      detail: message.body,
                    ),
                if (_notice != null) ...[
                  const SizedBox(height: 12),
                  LifeNestStatusMessage(title: 'Update', body: _notice!),
                ],
                const SizedBox(height: 16),
                TextField(
                  key: const ValueKey('anonymous-thread-message'),
                  controller: _message,
                  minLines: 2,
                  maxLines: 4,
                  style: const TextStyle(color: _ink),
                  decoration: const InputDecoration(
                    hintText: 'Write without a name',
                    filled: true,
                    fillColor: Colors.white,
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                FilledButton(
                  key: const ValueKey('anonymous-thread-send'),
                  style: FilledButton.styleFrom(
                    backgroundColor: _ink,
                    foregroundColor: _paper,
                  ),
                  onPressed: _posting ? null : _post,
                  child: Text(_posting ? 'Sending' : 'Send anonymously'),
                ),
                const SizedBox(height: 8),
                TextButton(
                  key: const ValueKey('anonymous-thread-community'),
                  style: TextButton.styleFrom(foregroundColor: _ink),
                  onPressed: _posting ? null : _openCommunityThread,
                  child: const Text('Open community support thread'),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}
