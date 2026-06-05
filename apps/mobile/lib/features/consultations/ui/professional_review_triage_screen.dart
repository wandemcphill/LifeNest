import 'package:flutter/material.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../data/professional_review_triage_repository.dart';

class ProfessionalReviewTriageScreen extends StatefulWidget {
  const ProfessionalReviewTriageScreen({
    super.key,
    required this.query,
    this.repository,
    this.initialResult,
  });

  final ProfessionalReviewTriageQuery query;
  final ProfessionalReviewTriageRepository? repository;
  final ProfessionalReviewTriageResult? initialResult;

  @override
  State<ProfessionalReviewTriageScreen> createState() =>
      _ProfessionalReviewTriageScreenState();
}

class _ProfessionalReviewTriageScreenState
    extends State<ProfessionalReviewTriageScreen> {
  Future<ProfessionalReviewTriageResult>? _resultFuture;

  @override
  void initState() {
    super.initState();
    _resultFuture = _loadTriage();
  }

  @override
  void didUpdateWidget(ProfessionalReviewTriageScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.query != widget.query ||
        oldWidget.initialResult != widget.initialResult) {
      _resultFuture = _loadTriage();
    }
  }

  Future<ProfessionalReviewTriageResult>? _loadTriage() {
    final repository = widget.repository;
    if (repository == null || widget.initialResult != null) {
      return null;
    }

    return repository.suggestSpecialist(widget.query);
  }

  void _retry() {
    setState(() {
      _resultFuture = _loadTriage();
    });
  }

  @override
  Widget build(BuildContext context) {
    final resultFuture = _resultFuture;
    if (resultFuture == null) {
      return _ProfessionalReviewTriageScaffold(
        query: widget.query,
        result: widget.initialResult,
      );
    }

    return FutureBuilder<ProfessionalReviewTriageResult>(
      future: resultFuture,
      builder: (context, snapshot) {
        return _ProfessionalReviewTriageScaffold(
          query: widget.query,
          result: snapshot.data ?? widget.initialResult,
          loading: snapshot.connectionState != ConnectionState.done,
          error: snapshot.hasError,
          onRetry: _retry,
        );
      },
    );
  }
}

class _ProfessionalReviewTriageScaffold extends StatelessWidget {
  const _ProfessionalReviewTriageScaffold({
    required this.query,
    this.result,
    this.loading = false,
    this.error = false,
    this.onRetry,
  });

  final ProfessionalReviewTriageQuery query;
  final ProfessionalReviewTriageResult? result;
  final bool loading;
  final bool error;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAF7),
      appBar: AppBar(title: const Text('Professional review triage')),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            final wide = constraints.maxWidth >= 820;
            final horizontalPadding = wide ? 32.0 : 18.0;

            return ListView(
              padding: EdgeInsets.fromLTRB(
                horizontalPadding,
                20,
                horizontalPadding,
                36,
              ),
              children: [
                _ProfessionalReviewHeader(
                  query: query,
                  result: result,
                  loading: loading,
                ),
                const SizedBox(height: 14),
                _ProfessionalReviewSafetyNotice(
                  copy:
                      result?.safetyCopy ?? professionalReviewTriageSafetyCopy,
                ),
                const SizedBox(height: 14),
                if (error)
                  LifeNestStatePanel.error(
                    title: 'Unable to prepare review triage',
                    body:
                        'Professional review triage needs a network response. Try again when the connection is ready.',
                    onAction: onRetry,
                  )
                else if (loading && result == null)
                  const LifeNestStatePanel(
                    icon: Icons.sync_outlined,
                    title: 'Preparing review path',
                    body:
                        'Only a short review reason is sent. Report files, extracted values, diagnosis guesses, and treatment guesses stay out of this request.',
                  )
                else if (result == null)
                  const LifeNestStatePanel.locked(
                    icon: Icons.health_and_safety_outlined,
                    title: 'Review path ready',
                    body:
                        'Connect the consultation triage repository to suggest an appropriate professional review type.',
                  )
                else
                  _SuggestedReviewTypeCard(query: query, result: result!),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _ProfessionalReviewHeader extends StatelessWidget {
  const _ProfessionalReviewHeader({
    required this.query,
    required this.result,
    required this.loading,
  });

  final ProfessionalReviewTriageQuery query;
  final ProfessionalReviewTriageResult? result;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Semantics(
      container: true,
      liveRegion: loading,
      label: 'Professional review triage, non-diagnostic',
      child: LifeNestSurfaceCard(
        backgroundColor: const Color(0xFFEFF6F3),
        borderColor: const Color(0xFFCFE7DD),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(
                    color: const Color(0xFF0F766E),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: const Icon(
                    Icons.health_and_safety_outlined,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Professional review triage',
                        style: theme.textTheme.titleLarge?.copyWith(
                          color: const Color(0xFF10201D),
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        _subtitle(result, loading),
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: const Color(0xFF4B5F58),
                          height: 1.35,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                const LifeNestStatusBadge(
                  label: 'Non-diagnostic',
                  icon: Icons.privacy_tip_outlined,
                  color: Color(0xFF0F766E),
                ),
                const LifeNestStatusBadge(
                  label: 'Review routing only',
                  icon: Icons.route_outlined,
                  color: Color(0xFF1A5F7A),
                ),
                if (query.source == 'report_interpretation')
                  const LifeNestStatusBadge(
                    label: 'AI report context',
                    icon: Icons.psychology_alt_outlined,
                    color: Color(0xFFB45309),
                  ),
                if (query.reportId != null)
                  const LifeNestStatusBadge(
                    label: 'Report context preserved',
                    icon: Icons.description_outlined,
                    color: Color(0xFFB45309),
                  ),
                if (query.district != null)
                  LifeNestStatusBadge(
                    label: query.district!,
                    icon: Icons.location_on_outlined,
                    color: const Color(0xFF1A5F7A),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  static String _subtitle(
    ProfessionalReviewTriageResult? result,
    bool loading,
  ) {
    if (loading && result == null) {
      return 'Choosing a safe professional review path from minimal context.';
    }

    if (result == null) {
      return 'Use this route to choose an appropriate professional review type before provider discovery.';
    }

    return 'Suggested review type: ${result.suggestedSpecialist}';
  }
}

class _ProfessionalReviewSafetyNotice extends StatelessWidget {
  const _ProfessionalReviewSafetyNotice({required this.copy});

  final String copy;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Semantics(
      container: true,
      label: 'Professional review safety notice. $copy',
      child: LifeNestSurfaceCard(
        backgroundColor: const Color(0xFFFFFBEB),
        borderColor: const Color(0xFFFDE68A),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Icon(Icons.privacy_tip_outlined, color: Color(0xFFB45309)),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                copy,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: const Color(0xFF4B5F58),
                  height: 1.35,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SuggestedReviewTypeCard extends StatelessWidget {
  const _SuggestedReviewTypeCard({required this.query, required this.result});

  final ProfessionalReviewTriageQuery query;
  final ProfessionalReviewTriageResult result;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final providerRoute = query.providerDiscoveryRouteFor(
      suggestedSpecialist: result.suggestedSpecialist,
    );

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  color: const Color(0xFF0F766E).withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: const Icon(
                  Icons.badge_outlined,
                  color: Color(0xFF0F766E),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Suggested review type',
                      style: theme.textTheme.labelLarge?.copyWith(
                        color: const Color(0xFF4B5F58),
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      result.suggestedSpecialist,
                      style: theme.textTheme.titleLarge?.copyWith(
                        color: const Color(0xFF10201D),
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'This is a routing suggestion for professional review, not a diagnosis or care plan.',
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: const Color(0xFF4B5F58),
                        height: 1.35,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          LifeNestButton(
            label: 'Find approved providers',
            icon: Icons.local_hospital_outlined,
            onPressed: () {
              Navigator.of(context).pushNamed(providerRoute);
            },
          ),
        ],
      ),
    );
  }
}
