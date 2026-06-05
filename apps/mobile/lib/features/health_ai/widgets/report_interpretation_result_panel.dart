import 'package:flutter/material.dart';
import 'package:lifenest_mobile/features/health_ai/models/report_interpretation.dart';
import 'package:lifenest_mobile/features/health_ai/widgets/ai_health_safety_panel.dart';

class ReportInterpretationResultPanel extends StatelessWidget {
  const ReportInterpretationResultPanel({
    super.key,
    required this.interpretation,
    this.onEscalate,
    this.onOpenProviderDiscovery,
    this.showDetails = true,
  });

  final ReportInterpretation interpretation;
  final VoidCallback? onEscalate;
  final ValueChanged<String>? onOpenProviderDiscovery;
  final bool showDetails;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final disclosure = interpretation.confidenceDisclosure;
    final showProfessionalNextSteps =
        interpretation.shouldOfferProfessionalReview;

    return Semantics(
      container: true,
      label:
          'Report interpretation safety summary, ${disclosure.label}, non-diagnostic, professional escalation route ${disclosure.escalationRouteHint}, provider discovery route ${disclosure.providerDiscoveryRouteHint}',
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: theme.colorScheme.surface,
          border: Border.all(color: theme.colorScheme.outlineVariant),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _PanelHeader(interpretation: interpretation),
              const SizedBox(height: 12),
              Text(
                interpretation.summary,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.onSurface,
                  height: 1.35,
                ),
              ),
              const SizedBox(height: 12),
              AiHealthSafetyPanel.reportInterpretation(
                confidence: disclosure.confidence,
                title: disclosure.label,
                nonDiagnosticCopy: disclosure.nonDiagnosticCopy,
                professionalEscalationAvailable:
                    disclosure.professionalEscalationAvailable,
                escalationLabel: disclosure.escalationLabel,
                signals: interpretation.displaySignals,
                onEscalate: onEscalate,
              ),
              if (showProfessionalNextSteps) ...[
                const SizedBox(height: 12),
                _RecommendedNextSteps(
                  disclosure: disclosure,
                  onEscalate: onEscalate,
                  onOpenProviderDiscovery: onOpenProviderDiscovery,
                ),
              ],
              if (showDetails) ...[
                if (interpretation.observations.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  _BulletSection(
                    title: 'Context notes',
                    values: interpretation.observations,
                  ),
                ],
                if (interpretation.suggestedQuestions.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  _BulletSection(
                    title: 'Questions for review',
                    values: interpretation.suggestedQuestions,
                  ),
                ],
                const SizedBox(height: 12),
                _EscalationHint(route: disclosure.escalationRouteHint),
                const SizedBox(height: 12),
                _ProviderDiscoveryHint(
                  hint: disclosure.providerDiscoveryHint,
                  route: disclosure.providerDiscoveryRouteHint,
                  onOpenProviderDiscovery: showProfessionalNextSteps
                      ? null
                      : onOpenProviderDiscovery,
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _PanelHeader extends StatelessWidget {
  const _PanelHeader({required this.interpretation});

  final ReportInterpretation interpretation;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final label = interpretation.sourceLabel ?? 'Report interpretation';

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        DecoratedBox(
          decoration: BoxDecoration(
            color: const Color(0xFF0F766E).withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(8),
          ),
          child: const SizedBox.square(
            dimension: 40,
            child: Icon(
              Icons.description_outlined,
              color: Color(0xFF0F766E),
              size: 22,
            ),
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.titleSmall?.copyWith(
                  color: theme.colorScheme.onSurface,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 3),
              Text(
                'Educational summary only',
                style: theme.textTheme.labelMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _BulletSection extends StatelessWidget {
  const _BulletSection({required this.title, required this.values});

  final String title;
  final List<String> values;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: theme.textTheme.labelLarge?.copyWith(
            color: theme.colorScheme.onSurface,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 8),
        for (final value in values.take(4))
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(
                  Icons.check_circle_outline,
                  color: theme.colorScheme.secondary,
                  size: 16,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    value,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                      height: 1.35,
                    ),
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

class _RecommendedNextSteps extends StatelessWidget {
  const _RecommendedNextSteps({
    required this.disclosure,
    this.onEscalate,
    this.onOpenProviderDiscovery,
  });

  final ReportInterpretationConfidenceDisclosure disclosure;
  final VoidCallback? onEscalate;
  final ValueChanged<String>? onOpenProviderDiscovery;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final escalationRoute = disclosure.escalationRouteHint;
    final providerDiscoveryRoute = disclosure.providerDiscoveryRouteHint;
    final normalizedConfidence = disclosure.confidence.isFinite
        ? disclosure.confidence.clamp(0, 1).toDouble()
        : 0.0;
    final percent = (normalizedConfidence * 100).round();
    final canEscalate =
        disclosure.professionalEscalationAvailable && onEscalate != null;

    return Semantics(
      container: true,
      label:
          'Recommended next steps, educational non-diagnostic report interpretation, '
          '${disclosure.label}, clinical safety support $percent percent and not certainty, '
          'professional review route $escalationRoute, approved provider discovery route $providerDiscoveryRoute',
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: const Color(0xFFEFF6F3),
          border: Border.all(color: const Color(0xFF99D8C7), width: 1.2),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(
                    Icons.health_and_safety_outlined,
                    color: Color(0xFF0F766E),
                    size: 20,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Recommended next steps',
                          style: theme.textTheme.titleSmall?.copyWith(
                            color: const Color(0xFF10201D),
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Use these options to get a professional review before acting on this educational summary.',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                            height: 1.35,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  Tooltip(
                    message: disclosure.professionalEscalationAvailable
                        ? 'Open professional review'
                        : 'Professional review unavailable',
                    child: FilledButton.icon(
                      onPressed: canEscalate ? onEscalate : null,
                      icon: const Icon(Icons.medical_services_outlined),
                      label: Text(
                        disclosure.professionalEscalationAvailable
                            ? disclosure.escalationLabel ??
                                  'Review with professional'
                            : 'Professional review unavailable',
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ),
                  Tooltip(
                    message: 'Find approved providers',
                    child: OutlinedButton.icon(
                      onPressed: onOpenProviderDiscovery == null
                          ? null
                          : () => onOpenProviderDiscovery!(
                              providerDiscoveryRoute,
                            ),
                      icon: const Icon(Icons.local_hospital_outlined),
                      label: const Text(
                        'Find approved providers',
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                'Provider discovery helps locate approved doctors or hospitals for review. It does not diagnose or decide urgency.',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                  height: 1.35,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ProviderDiscoveryHint extends StatelessWidget {
  const _ProviderDiscoveryHint({
    required this.hint,
    required this.route,
    this.onOpenProviderDiscovery,
  });

  final String hint;
  final String route;
  final ValueChanged<String>? onOpenProviderDiscovery;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Semantics(
      container: true,
      label: 'Provider discovery hint, $hint, route $route',
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: const Color(0xFFEFF6F3),
          border: Border.all(color: const Color(0xFFCFE7DD)),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(
                Icons.manage_search_outlined,
                color: Color(0xFF0F766E),
                size: 18,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      hint,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                        fontWeight: FontWeight.w700,
                        height: 1.35,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'Provider discovery route: $route',
                      style: theme.textTheme.labelSmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    if (onOpenProviderDiscovery != null) ...[
                      const SizedBox(height: 8),
                      Align(
                        alignment: Alignment.centerLeft,
                        child: OutlinedButton.icon(
                          onPressed: () => onOpenProviderDiscovery!(route),
                          icon: const Icon(Icons.local_hospital_outlined),
                          label: const Text('Find approved providers'),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _EscalationHint extends StatelessWidget {
  const _EscalationHint({required this.route});

  final String route;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Semantics(
      container: true,
      label: 'Professional escalation route, $route',
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: theme.colorScheme.surfaceContainerHighest,
          borderRadius: BorderRadius.circular(8),
        ),
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(
                Icons.medical_services_outlined,
                color: Color(0xFF0F766E),
                size: 18,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Escalation route: $route',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
