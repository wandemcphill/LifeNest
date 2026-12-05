import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../data/consultation_repository.dart';
import 'care_paper.dart';

class BookConsultationScreen extends StatefulWidget {
  const BookConsultationScreen({
    super.key,
    this.professionalId,
    this.patientId,
    this.repository,
  });

  final String? professionalId;
  final String? patientId;
  final ConsultationRepository? repository;

  @override
  State<BookConsultationScreen> createState() => _BookConsultationScreenState();
}

class _BookConsultationScreenState extends State<BookConsultationScreen> {
  late final TextEditingController _reason = TextEditingController();
  late final TextEditingController _professional = TextEditingController(
    text: _initialProfessionalId,
  );
  late Future<AvailabilitySnapshot> _availability = _load();
  String _mode = 'video';
  int _selectedSlot = 0;
  bool _submitting = false;
  String? _message;

  String get _initialProfessionalId {
    final id = widget.professionalId?.trim() ?? '';
    return id.isEmpty ? 'prof-amara' : id;
  }

  @override
  void dispose() {
    _reason.dispose();
    _professional.dispose();
    super.dispose();
  }

  Future<AvailabilitySnapshot> _load() async {
    final repository = widget.repository;
    if (repository == null) {
      return AvailabilitySnapshot.demo(professionalId: _professional.text);
    }
    return repository.listAvailabilityWithFallback(
      professionalId: _professional.text.trim(),
    );
  }

  Future<void> _book(List<ConsultationSlot> slots) async {
    final repository = widget.repository;
    if (repository == null || slots.isEmpty || _submitting) {
      setState(() {
        _message = repository == null
            ? 'Booking needs a connected consultation service.'
            : 'Choose an open time first.';
      });
      return;
    }
    final slot = slots[_selectedSlot.clamp(0, slots.length - 1)];
    setState(() {
      _submitting = true;
      _message = null;
    });
    try {
      final booked = await repository.book(
        BookConsultationCommand(
          professionalId: _professional.text.trim(),
          patientId: widget.patientId,
          scheduledFor: slot.startsAt,
          mode: _mode,
          reason: _reason.text,
        ),
      );
      if (!mounted) {
        return;
      }
      openCareRoute(
        context,
        '/consultations/${Uri.encodeComponent(booked.id)}',
      );
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _message = 'That visit could not be booked.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _submitting = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<AvailabilitySnapshot>(
      future: _availability,
      builder: (context, snapshot) {
        final availability = snapshot.data ??
            AvailabilitySnapshot.demo(professionalId: _professional.text);
        final loading = snapshot.connectionState != ConnectionState.done &&
            widget.repository != null;
        final slots = availability.slots;
        return CarePaperPage(
          pageKey: const Key('book-consultation'),
          children: [
            const LifeNestPageHeader(
              title: 'Book consultation',
              line: 'Hold a time with a professional. Payment stays on the visit record.',
            ),
            const SizedBox(height: 16),
            careSourceStatus(availability.source, loading: loading),
            const SizedBox(height: 16),
            TextField(
              controller: _professional,
              style: const TextStyle(color: careInk),
              decoration: const InputDecoration(
                labelText: 'Professional',
                labelStyle: TextStyle(color: careInk),
              ),
              onSubmitted: (_) {
                setState(() {
                  _availability = _load();
                  _selectedSlot = 0;
                });
              },
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _reason,
              style: const TextStyle(color: careInk),
              decoration: const InputDecoration(
                labelText: 'Reason for the visit',
                labelStyle: TextStyle(color: careInk),
              ),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              children: [
                for (final mode in const ['video', 'audio', 'chat', 'in_person'])
                  ChoiceChip(
                    label: Text(mode),
                    selected: _mode == mode,
                    onSelected: (_) => setState(() => _mode = mode),
                  ),
              ],
            ),
            LifeNestSection(
              title: 'Open times',
              child: careRecordColumn(
                [
                  for (var index = 0; index < slots.length; index++)
                    LifeNestRecordCard(
                      kicker: _selectedSlot == index ? 'Selected' : slots[index].status,
                      title: slots[index].startsAt,
                      detail: slots[index].mode,
                      onTap: () => setState(() => _selectedSlot = index),
                    ),
                ],
                emptyTitle: 'No open times',
                emptyBody: 'No availability was returned for this professional.',
              ),
            ),
            if (_message != null) ...[
              const SizedBox(height: 12),
              LifeNestStatusMessage(title: 'Booking', body: _message!),
            ],
            const SizedBox(height: 16),
            FilledButton(
              style: careFilledButton,
              onPressed: _submitting ? null : () => _book(slots),
              child: Text(_submitting ? 'Booking' : 'Request this time'),
            ),
            const LifeNestSection(title: 'Note', child: _Note()),
          ],
        );
      },
    );
  }
}

class _Note extends StatelessWidget {
  const _Note();

  @override
  Widget build(BuildContext context) => careSafetyNote();
}
