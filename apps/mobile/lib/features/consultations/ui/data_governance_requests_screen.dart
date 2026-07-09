import 'package:flutter/material.dart';

import '../data/clinical_data_governance_repository.dart';

/// Data-subject rights: request a copy of your clinical record, or request
/// its deletion, and see the status of requests you've already filed. This
/// only files the request — a human reviews and actions it; there is no
/// instant export/delete here, and the panel says so.
class DataGovernanceRequestsScreen extends StatefulWidget {
  const DataGovernanceRequestsScreen({
    super.key,
    required this.repository,
    required this.patientId,
  });

  final ClinicalDataGovernanceRepository repository;
  final String patientId;

  @override
  State<DataGovernanceRequestsScreen> createState() =>
      _DataGovernanceRequestsScreenState();
}

class _DataGovernanceRequestsScreenState
    extends State<DataGovernanceRequestsScreen> {
  bool _loading = true;
  String? _error;
  List<ClinicalDataGovernanceRequest> _requests = const [];
  bool _filing = false;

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
      final requests = await widget.repository.listRequests(widget.patientId);
      if (!mounted) return;
      setState(() => _requests = requests);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not load your requests. Please try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _file({required bool deletion}) async {
    final reason = await _promptReason(deletion: deletion);
    if (reason == null || !mounted) {
      // User cancelled — an empty (but non-null) string still proceeds
      // without a reason.
      return;
    }
    setState(() => _filing = true);
    try {
      if (deletion) {
        await widget.repository.requestDeletion(
          widget.patientId,
          reason: reason,
        );
      } else {
        await widget.repository.requestExport(
          widget.patientId,
          reason: reason,
        );
      }
      await _load();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              deletion
                  ? 'Deletion request filed. Our team will review it.'
                  : 'Export request filed. Our team will review it.',
            ),
          ),
        );
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not file the request. Please try again.')),
        );
      }
    } finally {
      if (mounted) setState(() => _filing = false);
    }
  }

  Future<String?> _promptReason({required bool deletion}) {
    final controller = TextEditingController();
    return showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(deletion ? 'Request data deletion' : 'Request a data export'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              deletion
                  ? 'This asks LifeNest to delete your clinical record. A team member reviews every request before anything is removed — some records may be retained where required by law.'
                  : 'This asks LifeNest to prepare a copy of your clinical record. A team member reviews and processes every request.',
            ),
            const SizedBox(height: 12),
            TextField(
              controller: controller,
              decoration: const InputDecoration(
                labelText: 'Reason (optional)',
                border: OutlineInputBorder(),
              ),
              maxLines: 2,
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () =>
                Navigator.of(dialogContext).pop(controller.text.trim()),
            child: Text(deletion ? 'Request deletion' : 'Request export'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Your data requests')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : RefreshIndicator(
                onRefresh: _load,
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    const Text(
                      'Request a copy of your clinical record, or request it be '
                      'deleted. Every request is reviewed by a person before it is '
                      'actioned.',
                    ),
                    const SizedBox(height: 16),
                    if (_error != null) ...[
                      Text(_error!, style: const TextStyle(color: Colors.red)),
                      const SizedBox(height: 12),
                    ],
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        FilledButton.icon(
                          onPressed: _filing ? null : () => _file(deletion: false),
                          icon: const Icon(Icons.download_outlined),
                          label: const Text('Request a copy of my data'),
                        ),
                        OutlinedButton.icon(
                          onPressed: _filing ? null : () => _file(deletion: true),
                          icon: const Icon(Icons.delete_outline),
                          label: const Text('Request deletion of my data'),
                        ),
                      ],
                    ),
                    const SizedBox(height: 24),
                    Text(
                      'History',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    if (_requests.isEmpty)
                      const Padding(
                        padding: EdgeInsets.symmetric(vertical: 8),
                        child: Text('No requests filed yet.'),
                      )
                    else
                      for (final request in _requests)
                        Card(
                          margin: const EdgeInsets.only(bottom: 8),
                          child: ListTile(
                            leading: Icon(
                              request.requestType == 'delete'
                                  ? Icons.delete_outline
                                  : Icons.download_outlined,
                            ),
                            title: Text(
                              request.requestType == 'delete'
                                  ? 'Deletion request'
                                  : 'Export request',
                            ),
                            subtitle: Text(
                              _statusLabel(request.status) +
                                  (request.reason.isNotEmpty
                                      ? '\n${request.reason}'
                                      : ''),
                            ),
                            isThreeLine: request.reason.isNotEmpty,
                          ),
                        ),
                  ],
                ),
              ),
      ),
    );
  }

  static String _statusLabel(String status) {
    switch (status) {
      case 'pending_review':
        return 'Pending review';
      case 'approved':
        return 'Approved';
      case 'completed':
        return 'Completed';
      case 'rejected':
        return 'Rejected';
      default:
        return status.replaceAll('_', ' ');
    }
  }
}
