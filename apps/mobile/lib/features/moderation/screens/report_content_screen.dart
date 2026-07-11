import 'package:flutter/material.dart';

import '../data/moderation_repository.dart';

class ReportContentRequest {
  const ReportContentRequest({this.targetId, this.targetType});

  final String? targetId;
  final String? targetType;

  static ReportContentRequest fromLocation(String? routeLocation) {
    if (routeLocation == null || routeLocation.isEmpty) {
      return const ReportContentRequest();
    }

    final uri = Uri.tryParse(routeLocation);
    if (uri == null) {
      return const ReportContentRequest();
    }

    return ReportContentRequest(
      targetId: uri.queryParameters['targetId'],
      targetType: uri.queryParameters['targetType'],
    );
  }
}

class ReportContentScreen extends StatefulWidget {
  const ReportContentScreen({
    super.key,
    required this.repository,
    this.request = const ReportContentRequest(),
  });

  final ModerationRepository repository;
  final ReportContentRequest request;

  @override
  State<ReportContentScreen> createState() => _ReportContentScreenState();
}

const _reportReasons = <String>[
  'Spam',
  'Harassment or bullying',
  'Medical misinformation',
  'Unsafe or harmful advice',
  'Something else',
];

class _ReportContentScreenState extends State<ReportContentScreen> {
  final _details = TextEditingController();
  String _reason = _reportReasons.first;
  bool _submitting = false;
  ModerationReportResult? _result;
  String? _error;

  @override
  void dispose() {
    _details.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final result = await widget.repository.reportContent(
        ModerationReportCommand(
          reason: _reason,
          content: _details.text.trim().isEmpty ? null : _details.text.trim(),
          targetId: widget.request.targetId,
          targetType: widget.request.targetType,
        ),
      );
      if (!mounted) return;
      setState(() => _result = result);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not submit this report. Please try again.',
      );
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final result = _result;
    return Scaffold(
      appBar: AppBar(title: const Text('Report content')),
      body: SafeArea(
        child: result != null
            ? _SubmittedState(result: result)
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Text(
                    'What is wrong with this content?',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 12),
                  for (final reason in _reportReasons)
                    ListTile(
                      title: Text(reason),
                      trailing: _reason == reason
                          ? const Icon(Icons.check_circle, color: Color(0xFF15803D))
                          : const Icon(Icons.radio_button_unchecked),
                      onTap: () => setState(() => _reason = reason),
                    ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _details,
                    maxLines: 4,
                    decoration: const InputDecoration(
                      labelText: 'Additional details (optional)',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 16),
                  if (_error != null)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Text(
                        _error!,
                        style: const TextStyle(color: Color(0xFFB91C1C)),
                      ),
                    ),
                  FilledButton(
                    onPressed: _submitting ? null : _submit,
                    child: _submitting
                        ? const SizedBox(
                            width: 20,
                            height: 20,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Text('Submit report'),
                  ),
                ],
              ),
      ),
    );
  }
}

class _SubmittedState extends StatelessWidget {
  const _SubmittedState({required this.result});
  final ModerationReportResult result;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.check_circle_outline,
              size: 48,
              color: Color(0xFF15803D),
            ),
            const SizedBox(height: 16),
            Text(
              'Report submitted',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 8),
            Text(result.publicGuidance, textAlign: TextAlign.center),
          ],
        ),
      ),
    );
  }
}
