import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../auth/ui/security_pin_prompt.dart';
import '../data/care_record_source.dart';
import '../data/consultation_repository.dart';
import 'care_paper.dart';

class PrescriptionDetailScreen extends StatefulWidget {
  const PrescriptionDetailScreen({
    super.key,
    required this.prescriptionId,
    this.repository,
  });

  final String prescriptionId;
  final ConsultationRepository? repository;

  @override
  State<PrescriptionDetailScreen> createState() =>
      _PrescriptionDetailScreenState();
}

class _PrescriptionDetailScreenState extends State<PrescriptionDetailScreen> {
  late Future<PrescriptionRecord> _future = _load();
  bool _cancelling = false;
  String? _actionMessage;

  Future<PrescriptionRecord> _load() async {
    final repository = widget.repository;
    final id = widget.prescriptionId.trim();
    if (repository == null) {
      return PrescriptionRecord.demoById(id) ??
          PrescriptionRecord.missing(
            id,
            source: CareRecordSource.offlineFallback,
            fallbackReason: 'demo_seed',
          );
    }
    return repository.findPrescriptionById(id);
  }

  bool _canCancel(PrescriptionRecord prescription) {
    if (widget.repository == null || !prescription.found) return false;
    final status = prescription.status.trim().toLowerCase();
    return status.isNotEmpty &&
        status != 'cancelled' &&
        status != 'canceled' &&
        status != 'unavailable';
  }

  Future<void> _cancelPrescription(PrescriptionRecord current) async {
    final repository = widget.repository;
    if (repository == null || _cancelling || !_canCancel(current)) return;
    final pin = await askSecurityPin(
      context,
      purpose: 'Enter your security PIN to cancel this prescription.',
    );
    if (!mounted || pin == null) {
      return;
    }
    setState(() {
      _cancelling = true;
      _actionMessage = null;
    });
    try {
      final updated = await repository.cancelPrescription(current.id, pin: pin);
      if (!mounted) return;
      setState(() {
        _future = Future.value(updated);
        _cancelling = false;
        _actionMessage = 'Prescription marked cancelled on Nest.';
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _cancelling = false;
        _actionMessage =
            'Cancel did not complete. The written record is unchanged.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<PrescriptionRecord>(
      future: _future,
      builder: (context, snapshot) {
        final prescription = snapshot.data ??
            PrescriptionRecord.missing(
              widget.prescriptionId,
              source: CareRecordSource.offlineFallback,
              fallbackReason: 'pending',
            );
        final loading = snapshot.connectionState != ConnectionState.done &&
            widget.repository != null;
        final canCancel = _canCancel(prescription);
        return CarePaperPage(
          pageKey: const Key('prescription-detail'),
          children: [
            const LifeNestPageHeader(
              title: 'Prescription detail',
              line:
                  'Read from consultation prescription lists. Cancel uses the Nest cancel contract when the record is still active. There is no separate sign endpoint today.',
            ),
            const SizedBox(height: 16),
            careSourceStatus(prescription.source, loading: loading),
            const SizedBox(height: 16),
            if (!prescription.found)
              LifeNestStatusMessage(
                title: 'No matching prescription',
                body:
                    'No prescription with id ${widget.prescriptionId} was found while scanning consultation prescription lists.',
              )
            else ...[
              LifeNestRecordCard(
                kicker: prescription.status,
                title: prescription.id,
                detail: prescription.issuedAt,
              ),
              if (prescription.diagnosis.isNotEmpty)
                LifeNestSection(
                  title: 'Record note',
                  child: LifeNestRecordCard(
                    title: prescription.diagnosis,
                    detail: prescription.notes,
                  ),
                ),
              LifeNestSection(
                title: 'Items',
                child: careRecordColumn(
                  [
                    for (final item in prescription.items)
                      LifeNestRecordCard(
                        title: item.medicineName,
                        detail: [
                          item.dosage,
                          item.frequency,
                          item.duration,
                          item.instructions,
                        ].where((part) => part.isNotEmpty).join(' · '),
                      ),
                  ],
                  emptyTitle: 'No items',
                  emptyBody: 'This prescription has no listed items.',
                ),
              ),
              if (canCancel) ...[
                const SizedBox(height: 16),
                FilledButton(
                  key: const Key('prescription-cancel'),
                  style: careFilledButton,
                  onPressed: _cancelling
                      ? null
                      : () => _cancelPrescription(prescription),
                  child: Text(_cancelling ? 'Cancelling…' : 'Cancel prescription'),
                ),
              ],
              if (_actionMessage != null) ...[
                const SizedBox(height: 12),
                LifeNestStatusMessage(
                  title: 'Lifecycle update',
                  body: _actionMessage!,
                ),
              ],
              if (prescription.consultationId.isNotEmpty) ...[
                const SizedBox(height: 12),
                TextButton(
                  style: careTextButton,
                  onPressed: () => openCareRoute(
                    context,
                    '/consultations/${Uri.encodeComponent(prescription.consultationId)}',
                  ),
                  child: const Text('Open consultation'),
                ),
              ],
            ],
            const LifeNestSection(
              title: 'Note',
              child: LifeNestStatusMessage(
                title: 'Follow the written record',
                body:
                    'Use the prescriber and pharmacist label. Issuing stays on Nest; this screen cancels only when the cancel contract accepts the request.',
              ),
            ),
          ],
        );
      },
    );
  }
}
