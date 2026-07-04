import 'package:flutter/material.dart';

import '../data/assistant_repository.dart';

/// "Ask LifeNest" — a grounded, safety-railed assistant. It never diagnoses; it
/// routes questions to internal tools and points you to the right surface. Every
/// answer carries the backend's defer-to-professional disclaimer.
class AskLifeNestScreen extends StatefulWidget {
  const AskLifeNestScreen({super.key, required this.repository});

  final AssistantRepository repository;

  @override
  State<AskLifeNestScreen> createState() => _AskLifeNestScreenState();
}

class _Turn {
  final bool fromUser;
  final String text;
  final AssistantReply? reply;

  const _Turn.user(this.text)
      : fromUser = true,
        reply = null;
  const _Turn.assistant(this.text, this.reply) : fromUser = false;
}

const _prompts = <String>[
  'Can I donate blood?',
  'I have a fever and headache',
  'How do I book a consultation?',
];

class _AskLifeNestScreenState extends State<AskLifeNestScreen> {
  final _controller = TextEditingController();
  final _scrollController = ScrollController();
  final List<_Turn> _turns = [];
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _controller.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  Future<void> _send(String raw) async {
    final message = raw.trim();
    if (message.isEmpty || _busy) {
      return;
    }
    setState(() {
      _turns.add(_Turn.user(message));
      _busy = true;
      _error = null;
      _controller.clear();
    });
    _scrollToEnd();
    try {
      final reply = await widget.repository.ask(message: message);
      setState(() {
        _turns.add(_Turn.assistant(reply.reply, reply));
        _busy = false;
      });
    } catch (error) {
      setState(() {
        _busy = false;
        _error = error.toString();
      });
    }
    _scrollToEnd();
  }

  void _scrollToEnd() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeOut,
        );
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Ask LifeNest')),
      body: Column(
        children: [
          Expanded(
            child: _turns.isEmpty
                ? _EmptyState(onPrompt: _send)
                : ListView.builder(
                    controller: _scrollController,
                    padding: const EdgeInsets.all(16),
                    itemCount: _turns.length + (_busy ? 1 : 0),
                    itemBuilder: (context, index) {
                      if (index >= _turns.length) {
                        return const _AssistantBubble(child: Text('Thinking…'));
                      }
                      final turn = _turns[index];
                      return turn.fromUser
                          ? _UserBubble(text: turn.text)
                          : _AssistantBubble(
                              child: _AssistantContent(reply: turn.reply!),
                            );
                    },
                  ),
          ),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Text(
                _error!,
                style: TextStyle(color: theme.colorScheme.error),
              ),
            ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _controller,
                      textInputAction: TextInputAction.send,
                      onSubmitted: _send,
                      decoration: const InputDecoration(
                        hintText: 'Ask about donating, care, or a health topic…',
                        border: OutlineInputBorder(),
                        isDense: true,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    onPressed: _busy ? null : () => _send(_controller.text),
                    icon: const Icon(Icons.send),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.onPrompt});

  final ValueChanged<String> onPrompt;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Icon(Icons.forum_outlined, size: 40, color: theme.colorScheme.primary),
        const SizedBox(height: 12),
        Text(
          'Ask me about blood donation, finding care, or understanding a health '
          'topic. I point you to the right place — I never diagnose.',
          style: theme.textTheme.bodyMedium,
        ),
        const SizedBox(height: 16),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: _prompts
              .map((prompt) => ActionChip(
                    label: Text(prompt),
                    onPressed: () => onPrompt(prompt),
                  ))
              .toList(),
        ),
      ],
    );
  }
}

class _AssistantContent extends StatelessWidget {
  const _AssistantContent({required this.reply});

  final AssistantReply reply;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(reply.reply),
        if (reply.suggestedActions.isNotEmpty) ...[
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: reply.suggestedActions
                .map((action) => Chip(
                      label: Text(action.label),
                      visualDensity: VisualDensity.compact,
                    ))
                .toList(),
          ),
        ],
        if (reply.disclaimers.isNotEmpty) ...[
          const SizedBox(height: 8),
          Text(
            reply.disclaimers.join(' '),
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ],
    );
  }
}

class _UserBubble extends StatelessWidget {
  const _UserBubble({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Align(
      alignment: Alignment.centerRight,
      child: Container(
        margin: const EdgeInsets.only(bottom: 10, left: 40),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          color: scheme.primary,
          borderRadius: const BorderRadius.only(
            topLeft: Radius.circular(12),
            topRight: Radius.circular(12),
            bottomLeft: Radius.circular(12),
            bottomRight: Radius.circular(2),
          ),
        ),
        child: Text(text, style: TextStyle(color: scheme.onPrimary)),
      ),
    );
  }
}

class _AssistantBubble extends StatelessWidget {
  const _AssistantBubble({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Align(
      alignment: Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(bottom: 10, right: 40),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          color: scheme.surfaceContainerHighest,
          borderRadius: const BorderRadius.only(
            topLeft: Radius.circular(12),
            topRight: Radius.circular(12),
            bottomLeft: Radius.circular(2),
            bottomRight: Radius.circular(12),
          ),
        ),
        child: child,
      ),
    );
  }
}
