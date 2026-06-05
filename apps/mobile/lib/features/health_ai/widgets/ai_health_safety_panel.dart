import 'package:flutter/material.dart';

enum AiHealthSafetyContext { nestReel, reportInterpretation }

enum AiConfidenceLevel { low, moderate, high }

class AiHealthSafetyPanel extends StatelessWidget {
  const AiHealthSafetyPanel({
    super.key,
    required this.context,
    required this.confidence,
    this.title,
    this.supportingText,
    this.professionalEscalationAvailable = true,
    this.onEscalate,
    this.escalationLabel,
    this.nonDiagnosticCopy,
    this.signals = const <String>[],
  });

  const AiHealthSafetyPanel.nestReel({
    super.key,
    required this.confidence,
    this.title,
    this.supportingText,
    this.professionalEscalationAvailable = true,
    this.onEscalate,
    this.escalationLabel,
    this.nonDiagnosticCopy,
    this.signals = const <String>[],
  }) : context = AiHealthSafetyContext.nestReel;

  const AiHealthSafetyPanel.reportInterpretation({
    super.key,
    required this.confidence,
    this.title,
    this.supportingText,
    this.professionalEscalationAvailable = true,
    this.onEscalate,
    this.escalationLabel,
    this.nonDiagnosticCopy,
    this.signals = const <String>[],
  }) : context = AiHealthSafetyContext.reportInterpretation;

  final AiHealthSafetyContext context;
  final double confidence;
  final String? title;
  final String? supportingText;
  final bool professionalEscalationAvailable;
  final VoidCallback? onEscalate;
  final String? escalationLabel;
  final String? nonDiagnosticCopy;
  final List<String> signals;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final normalized = _normalizedConfidence(confidence);
    final percent = (normalized * 100).round();
    final level = _confidenceLevel(normalized);
    final tone = _confidenceTone(level);
    final actionLabel =
        escalationLabel ?? _defaultEscalationLabel(this.context);

    return Semantics(
      container: true,
      label:
          '${_contextLabel(this.context)}: clinical safety support $percent percent, '
          '${_levelLabel(level).toLowerCase()}, this is not certainty, '
          'non-diagnostic guidance, '
          '${professionalEscalationAvailable ? 'professional escalation available' : 'professional escalation unavailable'}',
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
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _ContextIcon(context: this.context, color: tone.color),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          title ?? _defaultTitle(this.context),
                          style: theme.textTheme.titleSmall?.copyWith(
                            color: theme.colorScheme.onSurface,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          _contextLabel(this.context),
                          style: theme.textTheme.labelMedium?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  _ConfidencePill(percent: percent, tone: tone),
                ],
              ),
              const SizedBox(height: 12),
              _ConfidenceMeter(value: normalized, color: tone.color),
              const SizedBox(height: 8),
              Text(
                '${_levelLabel(level)} based on available context. '
                'This support level is not certainty.',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                  fontWeight: FontWeight.w700,
                ),
              ),
              if (supportingText != null) ...[
                const SizedBox(height: 10),
                Text(
                  supportingText!,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurface,
                  ),
                ),
              ],
              const SizedBox(height: 10),
              Text(
                nonDiagnosticCopy ?? _nonDiagnosticCopy(this.context),
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.onSurface,
                ),
              ),
              if (signals.isNotEmpty) ...[
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final signal in signals.take(3))
                      _SafetyPill(
                        label: signal,
                        icon: Icons.check_circle_outline,
                        color: theme.colorScheme.secondary,
                      ),
                  ],
                ),
              ],
              const SizedBox(height: 12),
              Divider(height: 1, color: theme.colorScheme.outlineVariant),
              const SizedBox(height: 12),
              _EscalationBlock(
                available: professionalEscalationAvailable,
                label: actionLabel,
                onEscalate: onEscalate,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ConfidenceTone {
  const _ConfidenceTone({required this.color, required this.icon});

  final Color color;
  final IconData icon;
}

class _ContextIcon extends StatelessWidget {
  const _ContextIcon({required this.context, required this.color});

  final AiHealthSafetyContext context;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(8),
      ),
      child: SizedBox.square(
        dimension: 40,
        child: Icon(_contextIcon(this.context), color: color, size: 22),
      ),
    );
  }
}

class _ConfidencePill extends StatelessWidget {
  const _ConfidencePill({required this.percent, required this.tone});

  final int percent;
  final _ConfidenceTone tone;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return DecoratedBox(
      decoration: BoxDecoration(
        color: tone.color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(tone.icon, color: tone.color, size: 15),
            const SizedBox(width: 5),
            Text(
              'Safety $percent%',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.labelMedium?.copyWith(
                color: tone.color,
                fontWeight: FontWeight.w900,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ConfidenceMeter extends StatelessWidget {
  const _ConfidenceMeter({required this.value, required this.color});

  final double value;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final background = Theme.of(context).colorScheme.surfaceContainerHighest;

    return ClipRRect(
      borderRadius: BorderRadius.circular(999),
      child: SizedBox(
        height: 8,
        child: Stack(
          fit: StackFit.expand,
          children: [
            ColoredBox(color: background),
            FractionallySizedBox(
              widthFactor: value,
              alignment: Alignment.centerLeft,
              child: ColoredBox(color: color),
            ),
          ],
        ),
      ),
    );
  }
}

class _SafetyPill extends StatelessWidget {
  const _SafetyPill({
    required this.label,
    required this.icon,
    required this.color,
  });

  final String label;
  final IconData icon;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return DecoratedBox(
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 14, color: color),
            const SizedBox(width: 5),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.labelSmall?.copyWith(
                  color: color,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _EscalationBlock extends StatelessWidget {
  const _EscalationBlock({
    required this.available,
    required this.label,
    required this.onEscalate,
  });

  final bool available;
  final String label;
  final VoidCallback? onEscalate;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = available
        ? const Color(0xFF0F766E)
        : theme.colorScheme.onSurfaceVariant;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(Icons.health_and_safety_outlined, color: color, size: 20),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                available
                    ? 'A licensed professional can review this before you act.'
                    : 'Professional review is not available from this surface yet.',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Tooltip(
          message: available ? label : 'Professional review unavailable',
          child: OutlinedButton.icon(
            onPressed: available ? onEscalate : null,
            style: OutlinedButton.styleFrom(
              foregroundColor: const Color(0xFF0F766E),
              minimumSize: const Size(44, 44),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(8),
              ),
            ),
            icon: Icon(
              available
                  ? Icons.medical_services_outlined
                  : Icons.lock_outline_rounded,
              size: 18,
            ),
            label: Text(
              available ? label : 'Professional review unavailable',
              overflow: TextOverflow.ellipsis,
              maxLines: 1,
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
          ),
        ),
      ],
    );
  }
}

double _normalizedConfidence(double confidence) {
  if (!confidence.isFinite) {
    return 0;
  }

  return confidence.clamp(0, 1).toDouble();
}

AiConfidenceLevel _confidenceLevel(double normalized) {
  if (normalized >= 0.8) {
    return AiConfidenceLevel.high;
  }

  if (normalized >= 0.5) {
    return AiConfidenceLevel.moderate;
  }

  return AiConfidenceLevel.low;
}

_ConfidenceTone _confidenceTone(AiConfidenceLevel level) {
  return switch (level) {
    AiConfidenceLevel.high => const _ConfidenceTone(
      color: Color(0xFF15803D),
      icon: Icons.verified_outlined,
    ),
    AiConfidenceLevel.moderate => const _ConfidenceTone(
      color: Color(0xFF0369A1),
      icon: Icons.info_outline,
    ),
    AiConfidenceLevel.low => const _ConfidenceTone(
      color: Color(0xFFB45309),
      icon: Icons.warning_amber_rounded,
    ),
  };
}

String _levelLabel(AiConfidenceLevel level) {
  return switch (level) {
    AiConfidenceLevel.high => 'High context support',
    AiConfidenceLevel.moderate => 'Moderate context support',
    AiConfidenceLevel.low => 'Limited context support',
  };
}

String _defaultTitle(AiHealthSafetyContext context) {
  return switch (context) {
    AiHealthSafetyContext.nestReel =>
      'Clinical safety context for this NestReel',
    AiHealthSafetyContext.reportInterpretation =>
      'Report interpretation safety',
  };
}

String _contextLabel(AiHealthSafetyContext context) {
  return switch (context) {
    AiHealthSafetyContext.nestReel => 'NestReel health safety',
    AiHealthSafetyContext.reportInterpretation =>
      'Report interpretation safety',
  };
}

String _nonDiagnosticCopy(AiHealthSafetyContext context) {
  return switch (context) {
    AiHealthSafetyContext.nestReel =>
      'Educational context only. This clinical safety support is not medical advice or a diagnosis.',
    AiHealthSafetyContext.reportInterpretation =>
      'Use this to prepare questions for a professional. It is not a diagnosis, treatment plan, or urgent-care decision.',
  };
}

String _defaultEscalationLabel(AiHealthSafetyContext context) {
  return switch (context) {
    AiHealthSafetyContext.nestReel => 'Ask a professional',
    AiHealthSafetyContext.reportInterpretation => 'Review with professional',
  };
}

IconData _contextIcon(AiHealthSafetyContext context) {
  return switch (context) {
    AiHealthSafetyContext.nestReel => Icons.play_circle_outline,
    AiHealthSafetyContext.reportInterpretation => Icons.description_outlined,
  };
}
