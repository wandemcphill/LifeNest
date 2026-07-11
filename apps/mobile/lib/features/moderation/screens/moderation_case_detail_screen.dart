import 'package:flutter/material.dart';

import '../data/moderation_repository.dart';

class ModerationCaseDetailScreen extends StatefulWidget {
  const ModerationCaseDetailScreen({
    super.key,
    required this.repository,
    required this.caseId,
  });

  final ModerationRepository repository;
  final String caseId;

  @override
  State<ModerationCaseDetailScreen> createState() =>
      _ModerationCaseDetailScreenState();
}

class _ModerationCaseDetailScreenState
    extends State<ModerationCaseDetailScreen> {
  bool _loading = true;
  String? _error;
  ModerationCase? _case;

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
      final result = await widget.repository.getCase(widget.caseId);
      if (!mounted) return;
      setState(() => _case = result);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not load this case. Please try again.',
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final item = _case;
    return Scaffold(
      appBar: AppBar(title: const Text('Moderation case')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
            ? _ErrorState(message: _error!, onRetry: _load)
            : item == null
            ? const SizedBox.shrink()
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      Chip(label: Text(item.status)),
                      Chip(label: Text(item.severity)),
                      Chip(label: Text(item.source)),
                      if (item.escalationRequired)
                        const Chip(
                          label: Text('Escalation required'),
                          backgroundColor: Color(0xFFFEE2E2),
                        ),
                      if (item.amplificationLocked)
                        const Chip(label: Text('Amplification locked')),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Text(item.type, style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 8),
                  Text(item.content),
                  const Divider(height: 32),
                  _DetailRow(label: 'Escalation status', value: item.escalationStatus),
                  _DetailRow(
                    label: 'Human review required',
                    value: item.humanReviewRequired ? 'Yes' : 'No',
                  ),
                  _DetailRow(label: 'Created', value: item.createdAt),
                  _DetailRow(label: 'Updated', value: item.updatedAt),
                  if (item.resolvedAt != null)
                    _DetailRow(label: 'Resolved', value: item.resolvedAt!),
                ],
              ),
      ),
    );
  }
}

class _DetailRow extends StatelessWidget {
  const _DetailRow({required this.label, required this.value});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Expanded(
            child: Text(label, style: const TextStyle(fontWeight: FontWeight.w600)),
          ),
          Expanded(child: Text(value, textAlign: TextAlign.right)),
        ],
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
