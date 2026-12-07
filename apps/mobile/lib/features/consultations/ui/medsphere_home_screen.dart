import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/network/lifenest_api_contracts.dart';
import '../data/care_record_source.dart';
import '../data/consultation_repository.dart';
import '../data/facility_directory_repository.dart';
import 'care_paper.dart';
import 'content_detail_screen.dart';

class MedsphereHomeScreen extends StatefulWidget {
  const MedsphereHomeScreen({
    super.key,
    this.consultations,
    this.facilities,
    this.content,
  });

  final ConsultationRepository? consultations;
  final FacilityDirectoryRepository? facilities;
  final ContentDetailRepository? content;

  @override
  State<MedsphereHomeScreen> createState() => _MedsphereHomeScreenState();
}

class _MedsphereHomeScreenState extends State<MedsphereHomeScreen> {
  late Future<_MedsphereBoard> _future = _load();

  Future<_MedsphereBoard> _load() async {
    final consultations = widget.consultations;
    final facilities = widget.facilities;
    final content = widget.content;
    if (consultations == null && facilities == null && content == null) {
      return _MedsphereBoard.demo();
    }

    final professionals = consultations == null
        ? ProfessionalListSnapshot.demo()
        : await consultations.listProfessionalsWithFallback();
    final places = facilities == null
        ? FacilityDirectorySnapshot.demo()
        : await facilities.listWithFallback();
    final notes = content == null
        ? ContentListSnapshot.demo()
        : await content.listDistrictWithFallback(LifeNestDistrictCodes.medSphere);
    final offline =
        professionals.source.isOffline ||
        places.source.isOffline ||
        notes.source.isOffline;
    return _MedsphereBoard(
      professionals: professionals.professionals,
      facilities: places.facilities,
      notes: notes.articles,
      source: offline ? CareRecordSource.offlineFallback : CareRecordSource.live,
    );
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<_MedsphereBoard>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return CarePaperPage(
            pageKey: const Key('medsphere-home'),
            children: const [
              LifeNestPageHeader(
                title: 'MedSphere',
                line: 'This district could not be loaded.',
              ),
            ],
          );
        }
        final connected =
            widget.consultations != null ||
            widget.facilities != null ||
            widget.content != null;
        final board = snapshot.data ??
            (connected ? _MedsphereBoard.empty() : _MedsphereBoard.demo());
        final loading =
            snapshot.connectionState != ConnectionState.done && connected;
        return CarePaperPage(
          pageKey: const Key('medsphere-home'),
          children: [
            const LifeNestPageHeader(
              title: 'MedSphere',
              line: 'Professionals, facilities, and notes for care in this district.',
            ),
            const SizedBox(height: 16),
            careSourceStatus(board.source, loading: loading),
            LifeNestSection(
              title: 'Open',
              child: careRecordColumn(
                [
                  LifeNestRecordCard(
                    kicker: 'Professionals',
                    title: 'Consultation directory',
                    detail: 'Approved professionals and your visits.',
                    onTap: () => openCareRoute(context, '/consultations'),
                  ),
                  LifeNestRecordCard(
                    kicker: 'Places',
                    title: 'Facility directory',
                    detail: 'Hospitals, laboratories, and pharmacies.',
                    onTap: () => openCareRoute(context, '/healthcare/facilities'),
                  ),
                ],
                emptyTitle: 'Nothing to open',
                emptyBody: 'Directory links are unavailable.',
              ),
            ),
            LifeNestSection(
              title: 'Professionals',
              child: careRecordColumn(
                [
                  for (final professional in board.professionals.take(3))
                    LifeNestRecordCard(
                      kicker: professional.specialtyLine,
                      title: professional.displayName,
                      detail: professional.district,
                      onTap: () => openCareRoute(
                        context,
                        '/professionals/${Uri.encodeComponent(professional.id)}',
                      ),
                    ),
                ],
                emptyTitle: 'No professionals yet',
                emptyBody: 'Approved professionals will appear here.',
              ),
            ),
            LifeNestSection(
              title: 'Facilities',
              child: careRecordColumn(
                [
                  for (final facility in board.facilities.take(3))
                    LifeNestRecordCard(
                      kicker: facility.kind.label,
                      title: facility.name,
                      detail: facility.address.isEmpty
                          ? facility.status
                          : facility.address,
                      onTap: () => openCareRoute(
                        context,
                        carePath(
                          '/healthcare/facilities/${Uri.encodeComponent(facility.id)}',
                          {'kind': facility.kind.wireName},
                        ),
                      ),
                    ),
                ],
                emptyTitle: 'No facilities yet',
                emptyBody: 'Approved facilities will appear here.',
              ),
            ),
            LifeNestSection(
              title: 'Notes',
              child: careRecordColumn(
                [
                  for (final note in board.notes.take(3))
                    LifeNestRecordCard(
                      kicker: note.district,
                      title: note.title,
                      detail: note.subtitle,
                      onTap: () => openCareRoute(
                        context,
                        '/content/${Uri.encodeComponent(note.id)}',
                      ),
                    ),
                ],
                emptyTitle: 'No notes yet',
                emptyBody: 'District notes will appear here.',
              ),
            ),
            const LifeNestSection(title: 'Note', child: _Safety()),
          ],
        );
      },
    );
  }
}

class _Safety extends StatelessWidget {
  const _Safety();

  @override
  Widget build(BuildContext context) {
    return careSafetyNote();
  }
}

class _MedsphereBoard {
  const _MedsphereBoard({
    required this.professionals,
    required this.facilities,
    required this.notes,
    required this.source,
  });

  final List<ProfessionalSummary> professionals;
  final List<FacilityRecord> facilities;
  final List<ContentArticle> notes;
  final CareRecordSource source;

  factory _MedsphereBoard.demo() {
    return _MedsphereBoard(
      professionals: ProfessionalSummary.demoCatalog,
      facilities: FacilityRecord.demoCatalog,
      notes: ContentArticle.demoCatalog,
      source: CareRecordSource.offlineFallback,
    );
  }

  factory _MedsphereBoard.empty() {
    return const _MedsphereBoard(
      professionals: <ProfessionalSummary>[],
      facilities: <FacilityRecord>[],
      notes: <ContentArticle>[],
      source: CareRecordSource.live,
    );
  }
}
