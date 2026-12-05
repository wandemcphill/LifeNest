import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../data/consultation_repository.dart';
import 'care_paper.dart';

class ProfessionalProfileScreen extends StatefulWidget {
  const ProfessionalProfileScreen({
    super.key,
    required this.professionalId,
    this.repository,
  });

  final String professionalId;
  final ConsultationRepository? repository;

  @override
  State<ProfessionalProfileScreen> createState() =>
      _ProfessionalProfileScreenState();
}

class _ProfessionalProfileScreenState extends State<ProfessionalProfileScreen> {
  late Future<ProfessionalSummary> _future = _load();

  Future<ProfessionalSummary> _load() async {
    final repository = widget.repository;
    final id = widget.professionalId.trim();
    if (repository == null) {
      return ProfessionalSummary.demoById(id) ??
          ProfessionalSummary.missing(
            id,
            source: ProfessionalSummary.demoCatalog.first.source,
            fallbackReason: 'demo_seed',
          );
    }
    return repository.getProfessionalWithFallback(id);
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<ProfessionalSummary>(
      future: _future,
      builder: (context, snapshot) {
        final professional = snapshot.data ??
            ProfessionalSummary.missing(
              widget.professionalId,
              source: ProfessionalSummary.demoCatalog.first.source,
              fallbackReason: 'pending',
            );
        final loading = snapshot.connectionState != ConnectionState.done &&
            widget.repository != null;
        return CarePaperPage(
          pageKey: const Key('professional-profile'),
          children: [
            const LifeNestPageHeader(
              title: 'Professional profile',
              line: 'Credentials and visit options published for this professional.',
            ),
            const SizedBox(height: 16),
            careSourceStatus(professional.source, loading: loading),
            const SizedBox(height: 16),
            if (!professional.found)
              const LifeNestStatusMessage(
                title: 'Profile unavailable',
                body: 'This professional could not be opened.',
              )
            else ...[
              LifeNestRecordCard(
                kicker: professional.verificationStatus,
                title: professional.displayName,
                detail: professional.specialtyLine,
              ),
              LifeNestSection(
                title: 'Practice',
                child: LifeNestRecordCard(
                  title: professional.role,
                  detail: [
                    if (professional.district.isNotEmpty) professional.district,
                    if (professional.remoteConsultations) 'Video visits',
                    if (professional.homeVisits) 'Home visits',
                    if ((professional.carePhilosophy ?? '').isNotEmpty)
                      professional.carePhilosophy!,
                  ].join(' · '),
                ),
              ),
              const SizedBox(height: 16),
              FilledButton(
                style: careFilledButton,
                onPressed: () => openCareRoute(
                  context,
                  carePath('/consultations/book', {
                    'professionalId': professional.id,
                  }),
                ),
                child: const Text('Book consultation'),
              ),
            ],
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
