import 'dart:async';

import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/network/api_client.dart';
import '../../auth/data/auth_session_controller.dart';
import '../../care_circle/data/care_circle_repository.dart';

import '../../medical/data/provider_marketplace_repository.dart';
import '../data/consultation_repository.dart';
import 'care_paper.dart';

class BookConsultationScreen extends StatefulWidget {
  const BookConsultationScreen({
    super.key,
    this.professionalId,
    this.patientId,
    this.repository,
    this.marketplaceRepository,
    this.apiClient,
    this.sessionStore,
    this.careCircleRepository,
    this.currentUserId,
  });

  final String? professionalId;
  final String? patientId;
  final ConsultationRepository? repository;
  final HealthcareProviderMarketplaceRepository? marketplaceRepository;
  final ApiClient? apiClient;
  final LifeNestAuthSessionStore? sessionStore;
  final CareCircleRepository? careCircleRepository;
  final String? currentUserId;

  @override
  State<BookConsultationScreen> createState() => _BookConsultationScreenState();
}

class _BookConsultationScreenState extends State<BookConsultationScreen> {
  late final TextEditingController _reason = TextEditingController();
  late final TextEditingController _address = TextEditingController();
  late final TextEditingController _professional = TextEditingController(
    text: _initialProfessionalId,
  );
  late Future<AvailabilitySnapshot> _availability = _load();
  ConsultationRepository? _authenticatedConsultations;
  final List<CareCircleAppointmentPatient> _appointmentPatients = [];
  String? _currentUserId;
  String? _selectedPatientId;
  bool _loadingPatientChoices = true;
  String? _patientChoiceError;
  String _mode = 'video';
  String _deliveryType = 'remote';
  int _selectedSlot = 0;
  bool _submitting = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    _currentUserId = widget.currentUserId ?? widget.patientId;
    _selectedPatientId = widget.patientId;
    unawaited(_loadAppointmentPatients());
  }

  String get _initialProfessionalId => widget.professionalId?.trim() ?? '';

  @override
  void dispose() {
    _reason.dispose();
    _address.dispose();
    _professional.dispose();
    super.dispose();
  }

  ConsultationRepository? get _repository =>
      _authenticatedConsultations ?? widget.repository;

  String get _selectedPatientName {
    for (final patient in _appointmentPatients) {
      if (patient.id == _selectedPatientId) return patient.displayName;
    }
    return 'your family member';
  }

  Future<AvailabilitySnapshot> _load() async {
    final repository = _repository;
    if (repository == null) {
      return AvailabilitySnapshot.unavailable(reason: 'repository_unavailable');
    }
    return repository.listAvailabilityWithFallback(
      professionalId: _professional.text.trim(),
      deliveryType: _deliveryType,
    );
  }

  Future<void> _loadAppointmentPatients() async {
    CareCircleRepository? repository = widget.careCircleRepository;
    var actorId = _currentUserId;
    if (repository == null &&
        widget.apiClient != null &&
        widget.sessionStore != null) {
      try {
        final session = await widget.sessionStore!.read();
        if (session != null && session.accessToken.trim().isNotEmpty) {
          actorId = session.user.id;
          widget.apiClient!.setBearerToken(session.accessToken);
          _authenticatedConsultations = ConsultationRepository(widget.apiClient!);
          repository = CareCircleRepository(widget.apiClient!);
        }
      } catch (_) {
        // The member can still book for their own account if the Care Circle
        // patient-choice endpoint is unavailable.
      }
    }

    if (repository == null) {
      if (!mounted) return;
      setState(() {
        _currentUserId = actorId;
        _loadingPatientChoices = false;
      });
      return;
    }

    try {
      final options = await repository.listAppointmentPatients();
      if (!mounted) return;
      final self = options.where((item) => item.relationship == 'self');
      final selfId = self.isNotEmpty ? self.first.id : actorId;
      final requestedId = _selectedPatientId;
      setState(() {
        _currentUserId = actorId ?? selfId;
        _appointmentPatients
          ..clear()
          ..addAll(options);
        _selectedPatientId = options.any((item) => item.id == requestedId)
            ? requestedId
            : selfId;
        _loadingPatientChoices = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _currentUserId = actorId;
        _loadingPatientChoices = false;
        _patientChoiceError =
            'Dependent booking choices could not be loaded. You can still book for yourself.';
        _selectedPatientId = actorId ?? widget.patientId;
      });
    }
  }

  Future<void> _book(List<ConsultationSlot> slots) async {
    final repository = _repository;
    final professionalId = _professional.text.trim();
    if (professionalId.isEmpty || professionalId.endsWith(':demo')) {
      setState(() => _message = 'Enter the professional for this visit.');
      return;
    }
    if (repository == null || slots.isEmpty || _submitting) {
      setState(() {
        _message = repository == null
            ? 'Booking needs a connected consultation service.'
            : 'Choose an open time first.';
      });
      return;
    }
    if (_deliveryType == 'home_visit' && _address.text.trim().length < 8) {
      setState(() => _message = 'Enter the complete address for the home visit.');
      return;
    }
    final selected = _selectedSlot >= 0 && _selectedSlot < slots.length
        ? slots[_selectedSlot]
        : null;
    if (selected == null || selected.status != 'available') {
      setState(() {
        _message = selected == null
            ? 'Choose an open time first.'
            : _slotConflictMessage(selected);
      });
      return;
    }
    final slot = selected;
    final patientId = _selectedPatientId ?? widget.patientId;
    final mode = _deliveryType == 'home_visit' ? 'in_person' : _mode;
    setState(() {
      _submitting = true;
      _message = null;
    });
    final marketplace = widget.marketplaceRepository;
    String? heldSlotId;
    try {
      if (marketplace != null) {
        final readiness = await marketplace.checkSlotHoldReadiness(
          HealthcareProviderSlotHoldReadinessRequest(
            professionalId: professionalId,
            scheduledFor: slot.startsAt,
            durationMinutes: _slotDurationMinutes(slot),
            mode: mode,
            deliveryType: _deliveryType,
          ),
        );
        if (!readiness.available) {
          if (!mounted) {
            return;
          }
          setState(() {
            _message = readiness.reason?.trim().isNotEmpty == true
                ? readiness.reason!
                : 'That time is not available for a slot hold.';
          });
          return;
        }
        final hold = await marketplace.createSlotHold(
          HealthcareProviderSlotHoldRequest(
            professionalId: professionalId,
            scheduledFor: slot.startsAt,
            patientId: patientId,
            durationMinutes: _slotDurationMinutes(slot),
            mode: mode,
            deliveryType: _deliveryType,
            homeVisitAddress: _deliveryType == 'home_visit'
                ? {'address': _address.text.trim(), 'country': 'Nigeria'}
                : null,
            idempotencyKey:
                'mobile-hold-$professionalId-${slot.startsAt}-${patientId ?? 'self'}',
          ),
        );
        final createdHoldId = hold.id.trim();
        if (createdHoldId.isEmpty) {
          if (!mounted) {
            return;
          }
          setState(() {
            _message = 'That time could not be held for booking.';
          });
          return;
        }
        heldSlotId = createdHoldId;
      }

      final booked = await repository.book(
        BookConsultationCommand(
          professionalId: professionalId,
          patientId: patientId,
          scheduledFor: slot.startsAt,
          durationMinutes: _slotDurationMinutes(slot) ?? 30,
          mode: mode,
          deliveryType: _deliveryType,
          homeVisitAddress: _deliveryType == 'home_visit'
              ? {'address': _address.text.trim(), 'country': 'Nigeria'}
              : null,
          reason: _reason.text,
          holdId: heldSlotId,
        ),
      );
      if (!mounted) {
        return;
      }
      final selectedPatientId = _selectedPatientId ?? widget.patientId;
      final currentUserId = _currentUserId ?? widget.currentUserId ?? widget.patientId;
      if (selectedPatientId != null &&
          currentUserId != null &&
          selectedPatientId != currentUserId) {
        setState(() {
          _message =
              'Appointment requested for ${_selectedPatientName}. You can follow its schedule in Family Care.';
        });
        return;
      }
      openCareRoute(
        context,
        '/consultations/${Uri.encodeComponent(booked.id)}',
      );
    } catch (error) {
      var releaseFailed = false;
      final holdToRelease = heldSlotId;
      if (holdToRelease != null && marketplace != null) {
        try {
          await marketplace.releaseSlotHold(
            holdToRelease,
            reason: 'booking_failed',
          );
        } catch (_) {
          releaseFailed = true;
        }
      }
      if (!mounted) {
        return;
      }
      final failure = _bookingFailureMessage(error);
      setState(() {
        _message = releaseFailed
            ? '$failure The time may stay held until it expires.'
            : failure;
      });
    } finally {
      if (mounted) {
        setState(() {
          _submitting = false;
        });
      }
    }
  }

  String _slotStatusLabel(ConsultationSlot slot) {
    if (slot.status == 'available') return 'Open';
    return _slotConflictMessage(slot);
  }

  String _slotDetail(ConsultationSlot slot) {
    final conflict = _slotConflictMessage(slot);
    if (slot.status == 'available') return slot.mode;
    return slot.mode.isEmpty ? conflict : '$conflict · ${slot.mode}';
  }

  String _slotConflictMessage(ConsultationSlot slot) {
    return switch (slot.reason) {
      'consultation_already_booked' => 'Already booked',
      'consultation_slot_held' => 'Held for another patient',
      null || '' => 'Not open for booking',
      _ => slot.reason!,
    };
  }

  String _bookingFailureMessage(Object error) {
    final text = apiFailureText(
      error,
      fallback: 'That visit could not be booked.',
    );
    final normalized = text.toLowerCase();
    if (normalized.contains('consultation_already_booked')) {
      return 'That time is already booked. Choose another open slot.';
    }
    if (normalized.contains('consultation_slot_held')) {
      return 'That time is held for another patient. Choose another open slot.';
    }
    return text;
  }

  int? _slotDurationMinutes(ConsultationSlot slot) {
    final start = DateTime.tryParse(slot.startsAt);
    final end = DateTime.tryParse(slot.endsAt);
    if (start == null || end == null) {
      return null;
    }
    final minutes = end.difference(start).inMinutes;
    return minutes > 0 ? minutes : null;
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<AvailabilitySnapshot>(
      future: _availability,
      builder: (context, snapshot) {
        final availability = snapshot.data ??
            AvailabilitySnapshot.unavailable(
              reason: snapshot.hasError
                  ? 'availability_unavailable'
                  : 'availability_pending',
            );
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
            if (_appointmentPatients.length > 1) ...[
              DropdownButtonFormField<String>(
                key: ValueKey('booking-patient-$_selectedPatientId'),
                initialValue: _selectedPatientId,
                decoration: const InputDecoration(
                  labelText: 'Booking for',
                  labelStyle: TextStyle(color: careInk),
                  helperText: 'Only patients you are authorized to book for appear here.',
                ),
                items: [
                  for (final patient in _appointmentPatients)
                    DropdownMenuItem<String>(
                      value: patient.id,
                      child: Text(
                        '${patient.displayName} · ${switch (patient.relationship) {
                          'self' => 'You',
                          'dependent' => 'Dependent',
                          _ => 'Caregiver access',
                        }}',
                      ),
                    ),
                ],
                onChanged: _submitting
                    ? null
                    : (patientId) => setState(() {
                          _selectedPatientId = patientId;
                          _message = null;
                        }),
              ),
              const SizedBox(height: 12),
            ] else if (_loadingPatientChoices) ...[
              const LinearProgressIndicator(),
              const SizedBox(height: 12),
            ],
            if (_patientChoiceError != null) ...[
              Text(
                _patientChoiceError!,
                style: const TextStyle(color: careMuted, fontSize: 12),
              ),
              const SizedBox(height: 12),
            ],
            TextField(
              key: const ValueKey('booking-professional'),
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
            Text('How should care be delivered?',
                style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              children: [
                for (final delivery in const [
                  ('remote', 'Online'),
                  ('facility', 'At a facility'),
                  ('home_visit', 'Home visit'),
                ])
                  ChoiceChip(
                    label: Text(delivery.$2),
                    selected: _deliveryType == delivery.$1,
                    onSelected: (_) => setState(() {
                      _deliveryType = delivery.$1;
                      if (_deliveryType == 'home_visit') _mode = 'in_person';
                      _availability = _load();
                      _selectedSlot = 0;
                    }),
                  ),
              ],
            ),
            if (_deliveryType == 'home_visit') ...[
              const SizedBox(height: 12),
              TextField(
                controller: _address,
                minLines: 2,
                maxLines: 3,
                style: const TextStyle(color: careInk),
                decoration: const InputDecoration(
                  labelText: 'Full home-visit address',
                  hintText: 'House number, street, area, city, state',
                  labelStyle: TextStyle(color: careInk),
                ),
              ),
              const SizedBox(height: 8),
              const Text(
                'Provide the address details the assigned provider needs to reach you.',
                style: TextStyle(color: careMuted),
              ),
            ],
            const SizedBox(height: 12),
            if (_deliveryType != 'home_visit')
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
                      kicker: slots[index].status == 'available' && _selectedSlot == index
                          ? 'Selected'
                          : _slotStatusLabel(slots[index]),
                      title: slots[index].startsAt,
                      detail: _slotDetail(slots[index]),
                      onTap: slots[index].status == 'available'
                          ? () => setState(() => _selectedSlot = index)
                          : null,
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
              onPressed: _submitting || _loadingPatientChoices
                  ? null
                  : () => _book(slots),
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
