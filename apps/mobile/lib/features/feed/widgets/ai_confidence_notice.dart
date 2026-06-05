import 'package:flutter/material.dart';

import '../data/nestreel_repository.dart';

class NestReelAiConfidenceNotice extends StatelessWidget {
  const NestReelAiConfidenceNotice({
    super.key,
    required this.confidence,
    this.professionalEscalationAvailable = true,
    this.onEscalate,
    this.signals = const <String>[],
    this.metadata,
  });

  factory NestReelAiConfidenceNotice.fromMetadata({
    Key? key,
    required NestReelAiConfidenceMetadata metadata,
    VoidCallback? onEscalate,
  }) {
    return NestReelAiConfidenceNotice(
      key: key,
      confidence: metadata.confidence,
      professionalEscalationAvailable: metadata.professionalEscalationAvailable,
      onEscalate: onEscalate,
      signals: metadata.signals,
      metadata: metadata,
    );
  }

  final double confidence;
  final bool professionalEscalationAvailable;
  final VoidCallback? onEscalate;
  final List<String> signals;
  final NestReelAiConfidenceMetadata? metadata;

  @override
  Widget build(BuildContext context) {
    final disclosure = metadata;
    final professionalReviewAvailable =
        disclosure?.professionalEscalationAvailable ??
        professionalEscalationAvailable;
    final visibleSignals = (disclosure?.signals ?? signals)
        .take(3)
        .toList(growable: false);
    final theme = Theme.of(context);

    return Semantics(
      container: true,
      label:
          'NestReel care context notice, educational only, professional review ${professionalReviewAvailable ? 'available' : 'unavailable'}',
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: const Color(0xFFF7FAF8),
          border: Border.all(color: const Color(0xFFCFE7DD)),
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
                          'Care context',
                          style: theme.textTheme.titleSmall?.copyWith(
                            color: const Color(0xFF10201D),
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          'Educational content only. A clinician can help review personal concerns.',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: const Color(0xFF4B5F58),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              if (visibleSignals.isNotEmpty) ...[
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final signal in visibleSignals)
                      _CareContextChip(label: signal),
                  ],
                ),
              ],
              if (professionalReviewAvailable && onEscalate != null) ...[
                const SizedBox(height: 10),
                TextButton.icon(
                  onPressed: onEscalate,
                  icon: const Icon(Icons.medical_services_outlined),
                  label: const Text('Request professional review'),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _CareContextChip extends StatelessWidget {
  const _CareContextChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: const Color(0xFFF1F5F2),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
        child: Text(
          label,
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
            color: const Color(0xFF4B5F58),
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
    );
  }
}
