import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../data/care_record_source.dart';
import '../data/consultation_repository.dart';
import 'care_paper.dart';

class ConsultationDirectoryScreen extends StatefulWidget {
  const ConsultationDirectoryScreen({
    super.key,
    this.repository,
    this.patientId,
  });

  final ConsultationRepository? repository;
  final String? patientId;

  @override
  State<ConsultationDirectoryScreen> createState() =>
      _ConsultationDirectoryScreenState();
}

class _ConsultationDirectoryScreenState extends State<ConsultationDirectoryScreen> {
  late Future<_DirectoryBoard> _future = _load();

  Future<_DirectoryBoard> _load() async {
    final repository = widget.repository;
    if (repository == null) {
      return _DirectoryBoard.demo();
    }
    final professionals = await repository.listProfessionalsWithFallback();
    final bookings = await repository.listConsultationsWithFallback(
      patientId: widget.patientId,
    );
    final offline = professionals.source.isOffline || bookings.source.isOffline;
    return _DirectoryBoard(
      professionals: professionals.professionals,
      bookings: bookings.bookings,
      source: offline ? CareRecordSource.offlineFallback : CareRecordSource.live,
    );
  }

  void _reload() {
    setState(() {
      _future = _load();
    });
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<_DirectoryBoard>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.hasError && widget.repository != null) {
          return CarePaperPage(
            pageKey: const Key('consultation-directory'),
            children: [
              const LifeNestPageHeader(
                title: 'Consultation directory',
                line: 'The directory could not be loaded.',
              ),
              TextButton(onPressed: _reload, child: const Text('Retry')),
            ],
          );
        }
        final board = snapshot.data ??
            (widget.repository == null ? _DirectoryBoard.demo() : _DirectoryBoard.empty());
        final loading = snapshot.connectionState != ConnectionState.done &&
            widget.repository != null;
        return CarePaperPage(
          pageKey: const Key('consultation-directory'),
          children: [
            const LifeNestPageHeader(
              title: 'Consultation directory',
              line: 'Approved professionals and the visits already on your record.',
            ),
            const SizedBox(height: 16),
            careSourceStatus(board.source, loading: loading),
            if (!loading && board.source.isOffline)
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton(
                  onPressed: _reload,
                  style: careTextButton,
                  child: const Text('Retry'),
                ),
              ),
            LifeNestSection(
              title: 'Professionals',
              child: careRecordColumn(
                [
                  for (final professional in board.professionals)
                    LifeNestRecordCard(
                      kicker: professional.verificationStatus,
                      title: professional.displayName,
                      detail: professional.specialtyLine,
                      onTap: () => openCareRoute(
                        context,
                        '/professionals/${Uri.encodeComponent(professional.id)}',
                      ),
                    ),
                ],
                emptyTitle: 'No professionals',
                emptyBody: 'No approved professionals are listed right now.',
              ),
            ),
            LifeNestSection(
              title: 'Your visits',
              child: careRecordColumn(
                [
                  for (final booking in board.bookings)
                    LifeNestRecordCard(
                      kicker: booking.status,
                      title: booking.title,
                      detail: '${booking.scheduledFor} · ${booking.mode}',
                      onTap: () => openCareRoute(
                        context,
                        '/consultations/${Uri.encodeComponent(booking.id)}',
                      ),
                    ),
                ],
                emptyTitle: 'No visits',
                emptyBody: 'Booked consultations will appear here.',
              ),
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

class _DirectoryBoard {
  const _DirectoryBoard({
    required this.professionals,
    required this.bookings,
    required this.source,
  });

  final List<ProfessionalSummary> professionals;
  final List<ConsultationRecord> bookings;
  final CareRecordSource source;

  factory _DirectoryBoard.demo() {
    return const _DirectoryBoard(
      professionals: ProfessionalSummary.demoCatalog,
      bookings: ConsultationRecord.demoCatalog,
      source: CareRecordSource.offlineFallback,
    );
  }

  factory _DirectoryBoard.empty() {
    return const _DirectoryBoard(
      professionals: <ProfessionalSummary>[],
      bookings: <ConsultationRecord>[],
      source: CareRecordSource.live,
    );
  }
}
