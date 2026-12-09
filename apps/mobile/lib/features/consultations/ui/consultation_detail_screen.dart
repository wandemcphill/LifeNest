import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/network/api_client.dart';
import '../../../core/storage/storage.dart';
import '../../auth/ui/security_pin_prompt.dart';
import '../data/care_record_source.dart';
import '../data/consultation_attachment_repository.dart';
import '../data/consultation_repository.dart';
import 'care_paper.dart';

class ConsultationDetailScreen extends StatefulWidget {
  const ConsultationDetailScreen({
    super.key,
    required this.consultationId,
    this.repository,
    this.attachments,
  });

  final String consultationId;
  final ConsultationRepository? repository;
  final ConsultationAttachmentRepository? attachments;

  @override
  State<ConsultationDetailScreen> createState() =>
      _ConsultationDetailScreenState();
}

class _ConsultationDetailScreenState extends State<ConsultationDetailScreen> {
  late Future<_DetailBoard> _future = _load();
  final _intake = TextEditingController();
  final _note = TextEditingController();
  final _tests = TextEditingController();
  final _attachment = TextEditingController();
  bool _acting = false;
  String? _message;

  @override
  void dispose() {
    _intake.dispose();
    _note.dispose();
    _tests.dispose();
    _attachment.dispose();
    super.dispose();
  }

  Future<_DetailBoard> _load() async {
    final repository = widget.repository;
    final id = widget.consultationId.trim();
    if (repository == null) {
      final booking =
          ConsultationRecord.demoById(id) ??
          ConsultationRecord.missing(
            id,
            source: CareRecordSource.offlineFallback,
            fallbackReason: 'demo_seed',
          );
      final prescriptions = PrescriptionRecord.demoCatalog
          .where((item) => item.consultationId == booking.id)
          .toList(growable: false);
      return _DetailBoard(booking: booking, prescriptions: _Slice(value: prescriptions));
    }

    final ConsultationRecord booking;
    try {
      booking = await repository.getConsultation(id);
    } catch (error) {
      return _DetailBoard(
        booking: ConsultationRecord.missing(
          id,
          source: CareRecordSource.live,
          fallbackReason: 'repository_unavailable',
        ),
        prescriptions: const _Slice(value: <PrescriptionRecord>[]),
        loadError: apiFailureText(
          error,
          fallback: 'This visit could not be loaded.',
        ),
      );
    }

    if (!booking.found) {
      return _DetailBoard(
        booking: booking,
        prescriptions: const _Slice(value: <PrescriptionRecord>[]),
      );
    }

    final prescriptions = await _slice(
      () => repository.listPrescriptions(booking.id),
    );
    final intake = await _slice(() => repository.listIntake(booking.id));
    final notes = await _slice(() => repository.listNotes(booking.id));
    final timeline = await _slice(() => repository.listTimeline(booking.id));
    final tests = await _slice(() => repository.listTests(booking.id));
    final attachmentRepository = widget.attachments;
    final attachments = attachmentRepository == null
        ? const _Slice(value: <ConsultationAttachmentSummary>[])
        : await _slice(
            () => attachmentRepository.listAttachments(booking.id),
          );
    return _DetailBoard(
      booking: booking,
      prescriptions: prescriptions,
      intake: intake,
      notes: notes,
      timeline: timeline,
      tests: tests,
      attachments: attachments,
    );
  }

  Future<_Slice<T>> _slice<T>(Future<T> Function() read) async {
    try {
      return _Slice(value: await read());
    } catch (error) {
      return _Slice(
        error: apiFailureText(error, fallback: 'That list could not be loaded.'),
      );
    }
  }

  Future<void> _act(Future<String?> Function() action) async {
    if (widget.repository == null || _acting) {
      return;
    }
    setState(() {
      _acting = true;
      _message = null;
    });
    try {
      final message = await action();
      if (!mounted) {
        return;
      }
      setState(() {
        _future = _load();
        _message = message ?? 'The visit record was updated.';
      });
    } catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _message = apiFailureText(error, fallback: 'That update could not be saved.');
      });
    } finally {
      if (mounted) {
        setState(() => _acting = false);
      }
    }
  }

  Future<String?> _securityPin(String purpose) {
    return askSecurityPin(context, purpose: purpose);
  }

  Future<void> _reschedule(ConsultationRecord booking) async {
    final scheduledFor = await showDialog<String>(
      context: context,
      builder: (context) => const _RescheduleDialog(),
    );
    if (!mounted || scheduledFor == null || scheduledFor.trim().isEmpty) {
      return;
    }
    await _act(() async {
      final updated = await widget.repository!.reschedule(
        booking.id,
        scheduledFor: scheduledFor.trim(),
      );
      return 'Rescheduled to ${updated.scheduledFor}.';
    });
  }

  Future<void> _issue(ConsultationRecord booking) async {
    final command = await showDialog<IssuePrescriptionCommand>(
      context: context,
      builder: (context) => _IssuePrescriptionDialog(
        prescribingProviderId: booking.professionalId,
      ),
    );
    if (!mounted || command == null) {
      return;
    }
    final pin = await _securityPin(
      'Enter your security PIN to issue this prescription.',
    );
    if (!mounted || pin == null) {
      return;
    }
    await _act(() async {
      final issued = await widget.repository!.issuePrescription(
        booking.id,
        command,
        pin: pin,
      );
      final status = issued.status.isEmpty ? 'returned' : issued.status;
      return 'Prescription ${issued.id} is $status.';
    });
  }

  Future<void> _upload(ConsultationRecord booking) async {
    final repository = widget.attachments;
    final note = _attachment.text.trim();
    final ownerId = booking.patientId.trim();
    if (repository == null) {
      return;
    }
    if (ownerId.isEmpty || note.isEmpty) {
      setState(() {
        _message = ownerId.isEmpty
            ? 'An owner id is required before an attachment can be uploaded.'
            : 'Write the attachment text before uploading.';
      });
      return;
    }
    final pin = await _securityPin(
      'Enter your security PIN to add this visit attachment.',
    );
    if (!mounted || pin == null) {
      return;
    }
    await _act(() async {
      final result = await repository.uploadAttachment(
        consultationId: booking.id,
        ownerId: ownerId,
        pin: pin,
        file: StorageUploadFile(
          bytes: Uint8List.fromList(utf8.encode(note)),
          filename: 'visit-note.txt',
          mimeType: 'text/plain',
        ),
        attachmentKind: 'document',
      );
      _attachment.clear();
      final id = ApiJsonId.read(result.attachment);
      return id.isEmpty
          ? 'The attachment route responded without an id.'
          : 'Attachment $id was uploaded.';
    });
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<_DetailBoard>(
      future: _future,
      builder: (context, snapshot) {
        final board = snapshot.data;
        final booking =
            board?.booking ??
            ConsultationRecord.missing(
              widget.consultationId,
              source: CareRecordSource.offlineFallback,
              fallbackReason: 'pending',
            );
        final loading =
            snapshot.connectionState != ConnectionState.done &&
            widget.repository != null;
        final live = widget.repository != null;
        final open = booking.found &&
            booking.status != 'cancelled' &&
            booking.status != 'completed';
        return CarePaperPage(
          pageKey: const Key('consultation-detail'),
          children: [
            const LifeNestPageHeader(
              title: 'Consultation detail',
              line: 'Status, time, and records attached to this visit.',
            ),
            const SizedBox(height: 16),
            if (board?.loadError != null)
              LifeNestStatusMessage(
                title: 'Visit unavailable',
                body: board!.loadError!,
              )
            else ...[
              if (!live) careSourceStatus(booking.source, loading: loading),
              if (live && loading)
                const LifeNestStatusMessage(
                  title: 'Loading visit',
                  body: 'Waiting for the consultation record.',
                ),
              if (!loading && !booking.found)
                LifeNestStatusMessage(
                  title: 'Visit unavailable',
                  body: 'Consultation ${widget.consultationId} could not be opened.',
                )
              else if (booking.found) ...[
                LifeNestRecordCard(
                  kicker: booking.status,
                  title: booking.title,
                  detail:
                      '${booking.scheduledFor} · ${booking.mode} · ${booking.deliveryType}',
                ),
                if ((booking.reason ?? '').isNotEmpty)
                  LifeNestSection(
                    title: 'Reason',
                    child: LifeNestRecordCard(
                      title: 'What you shared',
                      detail: booking.reason,
                    ),
                  ),
                LifeNestSection(
                  title: 'Payment',
                  child: LifeNestRecordCard(
                    title: booking.paymentStatus,
                    detail: '${booking.amount} ${booking.currency}',
                  ),
                ),
                if (booking.isVideo) ...[
                  const SizedBox(height: 12),
                  FilledButton(
                    style: careFilledButton,
                    onPressed: () => openCareRoute(
                      context,
                      '/consultations/${Uri.encodeComponent(booking.id)}/video-lobby',
                    ),
                    child: const Text('Open video lobby'),
                  ),
                ],
                if (live) ...[
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      if (booking.paymentStatus != 'paid' && open)
                        TextButton(
                          key: const ValueKey('consult-pay'),
                          style: careTextButton,
                          onPressed: _acting
                              ? null
                              : () => _act(() async {
                                  await widget.repository!.pay(booking.id);
                                  return null;
                                }),
                          child: const Text('Pay visit'),
                        ),
                      if (open)
                        TextButton(
                          key: const ValueKey('consult-start'),
                          style: careTextButton,
                          onPressed: _acting
                              ? null
                              : () async {
                                  final pin = await _securityPin(
                                    'Enter your security PIN to start this visit.',
                                  );
                                  if (!mounted || pin == null) {
                                    return;
                                  }
                                  await _act(() async {
                                    await widget.repository!.start(
                                      booking.id,
                                      pin: pin,
                                    );
                                    return null;
                                  });
                                },
                          child: const Text('Start visit'),
                        ),
                      if (open)
                        TextButton(
                          key: const ValueKey('consult-complete'),
                          style: careTextButton,
                          onPressed: _acting
                              ? null
                              : () async {
                                  final pin = await _securityPin(
                                    'Enter your security PIN to complete this visit.',
                                  );
                                  if (!mounted || pin == null) {
                                    return;
                                  }
                                  await _act(() async {
                                    await widget.repository!.complete(
                                      booking.id,
                                      pin: pin,
                                    );
                                    return null;
                                  });
                                },
                          child: const Text('Complete visit'),
                        ),
                      if (open)
                        TextButton(
                          key: const ValueKey('consult-reschedule'),
                          style: careTextButton,
                          onPressed: _acting ? null : () => _reschedule(booking),
                          child: const Text('Reschedule visit'),
                        ),
                      if (booking.status == 'booked')
                        TextButton(
                          style: careTextButton,
                          onPressed: _acting
                              ? null
                              : () => _act(() async {
                                  await widget.repository!.confirm(booking.id);
                                  return null;
                                }),
                          child: const Text('Confirm visit'),
                        ),
                      if (booking.status != 'cancelled' &&
                          booking.status != 'completed')
                        TextButton(
                          style: careTextButton,
                          onPressed: _acting
                              ? null
                              : () => _act(() async {
                                  await widget.repository!.cancel(booking.id);
                                  return null;
                                }),
                          child: const Text('Cancel visit'),
                        ),
                      if (booking.status != 'cancelled')
                        TextButton(
                          key: const ValueKey('consult-issue-prescription'),
                          style: careTextButton,
                          onPressed: _acting ? null : () => _issue(booking),
                          child: const Text('Issue prescription'),
                        ),
                    ],
                  ),
                ] else ...[
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    children: [
                      if (booking.status == 'booked')
                        TextButton(
                          style: careTextButton,
                          onPressed: null,
                          child: const Text('Confirm visit'),
                        ),
                      if (booking.status != 'cancelled' &&
                          booking.status != 'completed')
                        TextButton(
                          style: careTextButton,
                          onPressed: null,
                          child: const Text('Cancel visit'),
                        ),
                    ],
                  ),
                ],
              ],
            ],
            if (_message != null) ...[
              const SizedBox(height: 12),
              LifeNestStatusMessage(title: 'Update', body: _message!),
            ],
            _RecordSection<PrescriptionRecord>(
              title: 'Prescriptions',
              slice: board?.prescriptions,
              emptyTitle: 'No prescriptions',
              emptyBody: 'Issued prescriptions for this visit will appear here.',
              card: (prescription) => LifeNestRecordCard(
                kicker: prescription.status,
                title: prescription.id,
                detail: prescription.diagnosis,
                onTap: () => openCareRoute(
                  context,
                  '/consultations/prescriptions/${Uri.encodeComponent(prescription.id)}',
                ),
              ),
              trailing: live
                  ? (prescription) => prescription.status == 'cancelled'
                        ? null
                        : TextButton(
                            key: ValueKey('consult-cancel-rx-${prescription.id}'),
                            style: careTextButton,
                            onPressed: _acting
                                ? null
                                : () async {
                                    final pin = await _securityPin(
                                      'Enter your security PIN to cancel this prescription.',
                                    );
                                    if (!mounted || pin == null) {
                                      return;
                                    }
                                    await _act(() async {
                                    final updated = await widget.repository!
                                        .cancelPrescription(
                                          prescription.id,
                                          pin: pin,
                                        );
                                    final status = updated.status.isEmpty
                                        ? 'updated'
                                        : updated.status;
                                    return 'Prescription ${updated.id} is $status.';
                                  });
                                  },
                            child: const Text('Cancel prescription'),
                          )
                  : null,
            ),
            if (live && booking.found) ...[
              _RecordSection<ClinicalIntakeRecord>(
                title: 'Intake',
                slice: board?.intake,
                emptyTitle: 'No intake',
                emptyBody: 'Intake answers for this visit will appear here.',
                card: (item) => LifeNestRecordCard(
                  title: item.symptomSummary.isEmpty ? item.id : item.symptomSummary,
                  detail: item.createdAt,
                ),
              ),
              _Composer(
                fieldKey: const ValueKey('consult-intake'),
                controller: _intake,
                label: 'Symptom summary',
                buttonKey: const ValueKey('consult-save-intake'),
                buttonLabel: 'Save intake',
                enabled: !_acting,
                onSubmit: () async {
                  final text = _intake.text.trim();
                  if (text.isEmpty) {
                    return;
                  }
                  final pin = await _securityPin(
                    'Enter your security PIN to save intake.',
                  );
                  if (!mounted || pin == null) {
                    return;
                  }
                  await _act(() async {
                    await widget.repository!.recordIntake(
                      booking.id,
                      symptomSummary: text,
                      pin: pin,
                    );
                    _intake.clear();
                    return 'Intake was saved.';
                  });
                },
              ),
              _RecordSection<ClinicalNoteRecord>(
                title: 'Notes',
                slice: board?.notes,
                emptyTitle: 'No notes',
                emptyBody: 'Clinical notes for this visit will appear here.',
                card: (item) => LifeNestRecordCard(
                  kicker: item.noteType,
                  title: item.content.isEmpty ? item.id : item.content,
                  detail: item.createdAt,
                ),
              ),
              _Composer(
                fieldKey: const ValueKey('consult-note'),
                controller: _note,
                label: 'Note',
                buttonKey: const ValueKey('consult-save-note'),
                buttonLabel: 'Save note',
                enabled: !_acting,
                onSubmit: () async {
                  final text = _note.text.trim();
                  if (text.isEmpty) {
                    return;
                  }
                  final pin = await _securityPin(
                    'Enter your security PIN to save this note.',
                  );
                  if (!mounted || pin == null) {
                    return;
                  }
                  await _act(() async {
                    await widget.repository!.recordNote(
                      booking.id,
                      content: text,
                      pin: pin,
                    );
                    _note.clear();
                    return 'Note was saved.';
                  });
                },
              ),
              _RecordSection<ClinicalTimelineEvent>(
                title: 'Timeline',
                slice: board?.timeline,
                emptyTitle: 'No timeline events',
                emptyBody: 'Visit events will appear here when the timeline has them.',
                card: (item) => LifeNestRecordCard(
                  title: item.eventType.isEmpty ? item.id : item.eventType,
                  detail: item.createdAt,
                ),
              ),
              _RecordSection<LabTestOrderRecord>(
                title: 'Tests',
                slice: board?.tests,
                emptyTitle: 'No tests',
                emptyBody: 'Lab orders for this visit will appear here.',
                card: (item) => LifeNestRecordCard(
                  kicker: item.status,
                  title: item.tests.isEmpty ? item.id : item.tests.join(', '),
                  detail: item.createdAt,
                ),
              ),
              _Composer(
                fieldKey: const ValueKey('consult-tests'),
                controller: _tests,
                label: 'Tests',
                buttonKey: const ValueKey('consult-order-tests'),
                buttonLabel: 'Order tests',
                enabled: !_acting,
                onSubmit: () async {
                  final names = _tests.text
                      .split(',')
                      .map((item) => item.trim())
                      .where((item) => item.isNotEmpty)
                      .toList(growable: false);
                  if (names.isEmpty) {
                    return;
                  }
                  final pin = await _securityPin(
                    'Enter your security PIN to order these tests.',
                  );
                  if (!mounted || pin == null) {
                    return;
                  }
                  await _act(() async {
                    final order = await widget.repository!.orderTests(
                      booking.id,
                      tests: names,
                      pin: pin,
                    );
                    _tests.clear();
                    final status = order.status.isEmpty ? 'returned' : order.status;
                    return 'Test order ${order.id} is $status.';
                  });
                },
              ),
              _RecordSection<ConsultationAttachmentSummary>(
                title: 'Attachments',
                slice: board?.attachments,
                emptyTitle: 'No attachments',
                emptyBody: 'Uploaded files for this visit will appear here.',
                card: (item) => LifeNestRecordCard(
                  kicker: item.attachmentKind,
                  title: item.filename.isEmpty ? item.id : item.filename,
                  detail: item.id,
                ),
              ),
              if (widget.attachments != null)
                _Composer(
                  fieldKey: const ValueKey('consult-attachment'),
                  controller: _attachment,
                  label: 'Attachment text',
                  buttonKey: const ValueKey('consult-upload-attachment'),
                  buttonLabel: 'Upload attachment',
                  enabled: !_acting,
                  onSubmit: () => _upload(booking),
                ),
            ],
            const LifeNestSection(title: 'Note', child: _Note()),
          ],
        );
      },
    );
  }
}

class _DetailBoard {
  const _DetailBoard({
    required this.booking,
    required this.prescriptions,
    this.intake,
    this.notes,
    this.timeline,
    this.tests,
    this.attachments,
    this.loadError,
  });

  final ConsultationRecord booking;
  final _Slice<List<PrescriptionRecord>> prescriptions;
  final _Slice<List<ClinicalIntakeRecord>>? intake;
  final _Slice<List<ClinicalNoteRecord>>? notes;
  final _Slice<List<ClinicalTimelineEvent>>? timeline;
  final _Slice<List<LabTestOrderRecord>>? tests;
  final _Slice<List<ConsultationAttachmentSummary>>? attachments;
  final String? loadError;
}

class _Slice<T> {
  const _Slice({this.value, this.error});

  final T? value;
  final String? error;
}

class _RecordSection<T> extends StatelessWidget {
  const _RecordSection({
    required this.title,
    required this.emptyTitle,
    required this.emptyBody,
    required this.card,
    this.slice,
    this.trailing,
  });

  final String title;
  final String emptyTitle;
  final String emptyBody;
  final _Slice<List<T>>? slice;
  final Widget Function(T item) card;
  final Widget? Function(T item)? trailing;

  @override
  Widget build(BuildContext context) {
    final items = slice?.value ?? <T>[];
    return LifeNestSection(
      title: title,
      child: slice?.error != null
          ? LifeNestStatusMessage(title: '$title unavailable', body: slice!.error!)
          : items.isEmpty
          ? LifeNestStatusMessage(
              key: ValueKey('consult-empty-$title'),
              title: emptyTitle,
              body: emptyBody,
            )
          : Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (final item in items) ...[
                  card(item),
                  if (trailing?.call(item) != null) trailing!(item)!,
                  const SizedBox(height: 8),
                ],
              ],
            ),
    );
  }
}

class _Composer extends StatelessWidget {
  const _Composer({
    required this.fieldKey,
    required this.controller,
    required this.label,
    required this.buttonKey,
    required this.buttonLabel,
    required this.enabled,
    required this.onSubmit,
  });

  final Key fieldKey;
  final TextEditingController controller;
  final String label;
  final Key buttonKey;
  final String buttonLabel;
  final bool enabled;
  final VoidCallback onSubmit;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          TextField(
            key: fieldKey,
            controller: controller,
            style: const TextStyle(color: careInk),
            decoration: InputDecoration(
              labelText: label,
              filled: true,
              fillColor: Colors.white,
              border: const OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 8),
          TextButton(
            key: buttonKey,
            style: careTextButton,
            onPressed: enabled ? onSubmit : null,
            child: Text(buttonLabel),
          ),
        ],
      ),
    );
  }
}

class _RescheduleDialog extends StatefulWidget {
  const _RescheduleDialog();

  @override
  State<_RescheduleDialog> createState() => _RescheduleDialogState();
}

class _RescheduleDialogState extends State<_RescheduleDialog> {
  final _controller = TextEditingController();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Reschedule visit'),
      content: TextField(
        key: const ValueKey('consult-reschedule-input'),
        controller: _controller,
        decoration: const InputDecoration(labelText: 'Scheduled for'),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Close'),
        ),
        TextButton(
          key: const ValueKey('consult-reschedule-save'),
          onPressed: () => Navigator.of(context).pop(_controller.text.trim()),
          child: const Text('Save time'),
        ),
      ],
    );
  }
}

class _IssuePrescriptionDialog extends StatefulWidget {
  const _IssuePrescriptionDialog({required this.prescribingProviderId});

  final String prescribingProviderId;

  @override
  State<_IssuePrescriptionDialog> createState() =>
      _IssuePrescriptionDialogState();
}

class _IssuePrescriptionDialogState extends State<_IssuePrescriptionDialog> {
  final _medicine = TextEditingController();
  final _dosage = TextEditingController();
  final _diagnosis = TextEditingController();

  @override
  void dispose() {
    _medicine.dispose();
    _dosage.dispose();
    _diagnosis.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Issue prescription'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          TextField(
            key: const ValueKey('consult-rx-medicine'),
            controller: _medicine,
            decoration: const InputDecoration(labelText: 'Medicine'),
          ),
          TextField(
            key: const ValueKey('consult-rx-dosage'),
            controller: _dosage,
            decoration: const InputDecoration(labelText: 'Dosage'),
          ),
          TextField(
            key: const ValueKey('consult-rx-diagnosis'),
            controller: _diagnosis,
            decoration: const InputDecoration(labelText: 'Diagnosis'),
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Close'),
        ),
        TextButton(
          key: const ValueKey('consult-rx-save'),
          onPressed: () {
            final medicine = _medicine.text.trim();
            if (medicine.isEmpty) {
              return;
            }
            Navigator.of(context).pop(
              IssuePrescriptionCommand(
                prescribingProviderId: widget.prescribingProviderId,
                diagnosis: _diagnosis.text.trim(),
                items: <PrescriptionLine>[
                  PrescriptionLine(
                    medicineName: medicine,
                    dosage: _dosage.text.trim(),
                  ),
                ],
              ),
            );
          },
          child: const Text('Issue'),
        ),
      ],
    );
  }
}

class _Note extends StatelessWidget {
  const _Note();

  @override
  Widget build(BuildContext context) => careSafetyNote();
}

class ApiJsonId {
  static String read(Map<String, Object?> json) {
    final id = json['id'];
    return id == null ? '' : id.toString().trim();
  }
}
