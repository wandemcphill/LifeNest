import 'package:flutter/material.dart';

import '../data/creator_content_repository.dart';

class CreatorContentManagerScreen extends StatefulWidget {
  const CreatorContentManagerScreen({super.key, required this.repository});

  final CreatorContentRepository repository;

  @override
  State<CreatorContentManagerScreen> createState() =>
      _CreatorContentManagerScreenState();
}

class _CreatorContentManagerScreenState
    extends State<CreatorContentManagerScreen> {
  bool _loading = true;
  String? _error;
  List<CreatorContentItem> _items = const [];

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
      final items = await widget.repository.listContent();
      if (!mounted) return;
      setState(() => _items = items);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not load your content. Please try again.',
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _createDraft() async {
    final draft = await showDialog<_DraftFormResult>(
      context: context,
      builder: (context) => const _DraftFormDialog(),
    );
    if (draft == null) return;

    try {
      await widget.repository.createContent(
        CreatorContentDraftCommand(title: draft.title, body: draft.body),
      );
      await _load();
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not create the draft.')),
      );
    }
  }

  Future<void> _publish(CreatorContentItem item) async {
    try {
      await widget.repository.publishContent(item.id);
      await _load();
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Could not publish.')));
    }
  }

  Future<void> _archive(CreatorContentItem item) async {
    try {
      await widget.repository.archiveContent(item.id);
      await _load();
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Could not archive.')));
    }
  }

  Future<void> _delete(CreatorContentItem item) async {
    try {
      await widget.repository.deleteContent(item.id);
      await _load();
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Could not delete draft.')));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Content manager'),
        actions: [
          IconButton(
            onPressed: _createDraft,
            icon: const Icon(Icons.add_rounded),
            tooltip: 'New draft',
          ),
        ],
      ),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
            ? _ErrorState(message: _error!, onRetry: _load)
            : _items.isEmpty
            ? const Center(child: Text('No content yet. Start a draft.'))
            : RefreshIndicator(
                onRefresh: _load,
                child: ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: _items.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 8),
                  itemBuilder: (context, index) {
                    final item = _items[index];
                    return Card(
                      child: ListTile(
                        title: Text(item.title),
                        subtitle: Text(
                          item.isScheduled && item.scheduledFor != null
                              ? '${item.status} · ${item.scheduledFor}'
                              : item.status,
                        ),
                        trailing: PopupMenuButton<String>(
                          onSelected: (action) {
                            switch (action) {
                              case 'publish':
                                _publish(item);
                              case 'archive':
                                _archive(item);
                              case 'delete':
                                _delete(item);
                            }
                          },
                          itemBuilder: (context) => [
                            if (!item.isPublished && !item.isArchived)
                              const PopupMenuItem(
                                value: 'publish',
                                child: Text('Publish now'),
                              ),
                            if (!item.isArchived)
                              const PopupMenuItem(
                                value: 'archive',
                                child: Text('Archive'),
                              ),
                            if (item.isDraft)
                              const PopupMenuItem(
                                value: 'delete',
                                child: Text('Delete'),
                              ),
                          ],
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

class _DraftFormResult {
  const _DraftFormResult({required this.title, required this.body});
  final String title;
  final String body;
}

class _DraftFormDialog extends StatefulWidget {
  const _DraftFormDialog();

  @override
  State<_DraftFormDialog> createState() => _DraftFormDialogState();
}

class _DraftFormDialogState extends State<_DraftFormDialog> {
  final _title = TextEditingController();
  final _body = TextEditingController();

  @override
  void dispose() {
    _title.dispose();
    _body.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('New draft'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          TextField(
            controller: _title,
            decoration: const InputDecoration(labelText: 'Title'),
          ),
          const SizedBox(height: 8),
          TextField(
            controller: _body,
            decoration: const InputDecoration(labelText: 'Body'),
            maxLines: 4,
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: () {
            Navigator.of(context).pop(
              _DraftFormResult(title: _title.text, body: _body.text),
            );
          },
          child: const Text('Create'),
        ),
      ],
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
