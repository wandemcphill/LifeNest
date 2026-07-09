import 'package:flutter/material.dart';

import '../data/prescription_routing_repository.dart';

/// Clinician-facing screen for the tail of the prescription lifecycle: review
/// the prescriptions written on a consultation and route an approved one to a
/// pharmacy. Routing is what puts a prescription into the pharmacy's dispensing
/// queue — the upstream half of the dispensing flow.
class PrescriptionRoutingScreen extends StatefulWidget {
  const PrescriptionRoutingScreen({
    super.key,
    required this.repository,
    required this.consultationId,
  });

  final PrescriptionRoutingRepository repository;
  final String consultationId;

  @override
  State<PrescriptionRoutingScreen> createState() =>
      _PrescriptionRoutingScreenState();
}

class _PrescriptionRoutingScreenState extends State<PrescriptionRoutingScreen> {
  bool _loading = true;
  String? _error;
  List<RoutablePrescription> _prescriptions = const [];
  final Map<String, TextEditingController> _pharmacyControllers = {};
  final Map<String, TextEditingController> _revisionControllers = {};
  String? _busyId;
  final Map<String, String> _rowError = {};

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    for (final controller in _pharmacyControllers.values) {
      controller.dispose();
    }
    for (final controller in _revisionControllers.values) {
      controller.dispose();
    }
    super.dispose();
  }

  TextEditingController _controllerFor(String id) =>
      _pharmacyControllers.putIfAbsent(id, () => TextEditingController());

  TextEditingController _revisionControllerFor(String id) =>
      _revisionControllers.putIfAbsent(id, () => TextEditingController());

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list =
          await widget.repository.listForConsultation(widget.consultationId);
      if (!mounted) return;
      setState(() => _prescriptions = list);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not load prescriptions. Please try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _route(RoutablePrescription prescription) async {
    final pharmacyId = _controllerFor(prescription.id).text.trim();
    if (pharmacyId.isEmpty) {
      setState(() => _rowError[prescription.id] =
          'Enter the destination pharmacy id.');
      return;
    }
    setState(() {
      _busyId = prescription.id;
      _rowError.remove(prescription.id);
    });
    try {
      await widget.repository
          .sendToPharmacy(prescription.id, pharmacyId: pharmacyId);
      await _load();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Prescription sent to pharmacy.')),
        );
      }
    } catch (_) {
      if (!mounted) return;
      setState(() =>
          _rowError[prescription.id] = 'Could not route. Please try again.');
    } finally {
      if (mounted) setState(() => _busyId = null);
    }
  }

  Future<void> _requestRevision(RoutablePrescription prescription) async {
    final reason = _revisionControllerFor(prescription.id).text.trim();
    setState(() {
      _busyId = prescription.id;
      _rowError.remove(prescription.id);
    });
    try {
      await widget.repository.requestRevision(
        prescription.id,
        reason: reason.isEmpty ? null : reason,
      );
      await _load();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Revision requested.')),
        );
      }
    } catch (_) {
      if (!mounted) return;
      setState(() => _rowError[prescription.id] =
          'Could not request a revision. Please try again.');
    } finally {
      if (mounted) setState(() => _busyId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final routable =
        _prescriptions.where((p) => p.isRoutable).toList(growable: false);
    final revisable = _prescriptions
        .where((p) => p.canRequestRevision)
        .toList(growable: false);
    final other = _prescriptions
        .where((p) => !p.isRoutable && !p.canRequestRevision)
        .toList(growable: false);

    return Scaffold(
      backgroundColor: const Color(0xFFF7F6F1),
      appBar: AppBar(
        title: const Text('Send to pharmacy'),
        backgroundColor: const Color(0xFFFDFCF7),
        foregroundColor: const Color(0xFF1F6E43),
      ),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
                ? _ErrorState(message: _error!, onRetry: _load)
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      const Text(
                        'Route an approved prescription to a pharmacy. Once sent, '
                        'the pharmacy sees it in their dispensing queue. Verify the '
                        'patient and pharmacy before sending — this is a regulated action.',
                        style: TextStyle(color: Color(0xFF5F6F69)),
                      ),
                      const SizedBox(height: 16),
                      _sectionTitle('Ready to route'),
                      if (routable.isEmpty)
                        _muted('Nothing to route yet. Approved prescriptions appear here.')
                      else
                        ...routable.map(_routableCard),
                      if (revisable.isNotEmpty) ...[
                        const SizedBox(height: 20),
                        _sectionTitle('Needs revision review'),
                        ...revisable.map(_revisableCard),
                      ],
                      const SizedBox(height: 20),
                      _sectionTitle('Other prescriptions'),
                      if (other.isEmpty)
                        _muted('No other prescriptions on this consultation.')
                      else
                        ...other.map(_historyRow),
                    ],
                  ),
      ),
    );
  }

  Widget _sectionTitle(String text) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Text(text,
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900)),
      );

  Widget _muted(String text) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: Text(text, style: const TextStyle(color: Color(0xFF8A938D))),
      );

  Widget _routableCard(RoutablePrescription prescription) {
    final busy = _busyId == prescription.id;
    final error = _rowError[prescription.id];
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFE7EBE7)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            prescription.medicines.isEmpty
                ? 'Prescription'
                : prescription.medicines.join(', '),
            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 4),
          Text('Patient ${_short(prescription.patientId)}',
              style: const TextStyle(color: Color(0xFF8A938D), fontSize: 12)),
          const SizedBox(height: 12),
          TextField(
            controller: _controllerFor(prescription.id),
            decoration: const InputDecoration(
              labelText: 'Destination pharmacy id',
              border: OutlineInputBorder(),
              isDense: true,
            ),
          ),
          if (error != null) ...[
            const SizedBox(height: 8),
            Text(error, style: const TextStyle(color: Color(0xFFB91C1C), fontSize: 12)),
          ],
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: FilledButton(
              onPressed: busy ? null : () => _route(prescription),
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFF1F6E43),
                padding: const EdgeInsets.symmetric(vertical: 12),
              ),
              child: busy
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                          strokeWidth: 2, color: Colors.white),
                    )
                  : const Text('Send to pharmacy'),
            ),
          ),
        ],
      ),
    );
  }

  Widget _revisableCard(RoutablePrescription prescription) {
    final busy = _busyId == prescription.id;
    final error = _rowError[prescription.id];
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFE7EBE7)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            prescription.medicines.isEmpty
                ? 'Prescription'
                : prescription.medicines.join(', '),
            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 4),
          Text('Patient ${_short(prescription.patientId)}',
              style: const TextStyle(color: Color(0xFF8A938D), fontSize: 12)),
          const SizedBox(height: 12),
          TextField(
            controller: _revisionControllerFor(prescription.id),
            decoration: const InputDecoration(
              labelText: 'What needs to change (optional)',
              border: OutlineInputBorder(),
              isDense: true,
            ),
          ),
          if (error != null) ...[
            const SizedBox(height: 8),
            Text(error, style: const TextStyle(color: Color(0xFFB91C1C), fontSize: 12)),
          ],
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton(
              onPressed: busy ? null : () => _requestRevision(prescription),
              child: busy
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text('Request revision'),
            ),
          ),
        ],
      ),
    );
  }

  Widget _historyRow(RoutablePrescription prescription) {
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: const Color(0xFFF1F4F1),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Row(
        children: [
          Expanded(
            child: Text(
              prescription.medicines.isEmpty
                  ? 'Prescription'
                  : prescription.medicines.join(', '),
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
          ),
          Text(
            _statusLabel(prescription.status),
            style: const TextStyle(color: Color(0xFF5F6F69), fontSize: 12),
          ),
        ],
      ),
    );
  }

  static String _short(String id) => id.length <= 8 ? id : id.substring(0, 8);

  static String _statusLabel(String status) {
    switch (status) {
      case 'sent_to_pharmacy':
        return 'Sent to pharmacy';
      case 'dispensed':
        return 'Dispensed';
      case 'pending_review':
      case 'clinician_review':
        return 'In review';
      case 'revision_requested':
        return 'Revision requested';
      case 'cancelled':
        return 'Cancelled';
      case 'rejected':
        return 'Rejected';
      default:
        return status.replaceAll('_', ' ');
    }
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
