import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_spark.dart';
import 'package:lifenest_design_system/tokens/lifenest_color_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_spacing_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_typography_tokens.dart';

import '../../../core/config/lifenest_district_theme.dart';
import '../../../core/widgets/lifenest_primitives.dart';

/// ThriveMen district home: cobalt lane (clinical restraint for mens health).
class ThriveMenHome extends StatelessWidget {
  const ThriveMenHome({super.key});

  @override
  Widget build(BuildContext context) {
    final district = context.lifeNestDistrictTheme;

    return Scaffold(
      backgroundColor: LifeNestColors.paper,
      body: CustomScrollView(
        slivers: [
          // Hero header with lane gradient + Spark
          SliverAppBar(
            expandedHeight: 200,
            flexibleSpace: FlexibleSpaceBar(
              background: Container(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: district.gradientStops,
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                ),
                child: Center(
                  child: LifeNestSpark(
                    state: LifeNestSparkState.idle,
                    size: 80,
                    color: Color(district.gradientStops.first.value),
                  ),
                ),
              ),
            ),
            backgroundColor: LifeNestColors.paper,
            elevation: 0,
          ),

          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.all(LifeNestSpace.lg),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Title
                  Text('ThriveMen', style: LifeNestType.h1),
                  Text('Mental & physical wellbeing', style: LifeNestType.bodyM),
                  const SizedBox(height: LifeNestSpace.x4),

                  // Today's focus (Breathe motion for wellness lanes)
                  Text('Today\'s focus', style: LifeNestType.h3),
                  const SizedBox(height: LifeNestSpace.lg),
                  _FocusCard(
                    title: 'Morning meditation',
                    subtitle: '10 minutes',
                    color: district.primary,
                  ),
                  const SizedBox(height: LifeNestSpace.x4),

                  // Collections
                  Text('Collections', style: LifeNestType.h3),
                  const SizedBox(height: LifeNestSpace.lg),
                  _CollectionCard(title: 'Mental Health', color: district.primary),
                  const SizedBox(height: LifeNestSpace.lg),
                  _CollectionCard(title: 'Fitness', color: district.primaryDark),
                  const SizedBox(height: LifeNestSpace.lg),
                  _CollectionCard(title: 'Fatherhood', color: district.accent),
                  const SizedBox(height: LifeNestSpace.lg),
                  _CollectionCard(title: 'Nutrition', color: district.secondaryAccent),
                  const SizedBox(height: LifeNestSpace.x4),

                  // Verified guides
                  Text('Verified guides', style: LifeNestType.h3),
                  const SizedBox(height: LifeNestSpace.lg),
                  _VerifiedGuide(name: 'Dr. Tunde Bello'),
                  const SizedBox(height: LifeNestSpace.lg),
                  _VerifiedGuide(name: 'Coach Chidiebere'),
                  const SizedBox(height: LifeNestSpace.x4),

                  // Safety note (clinical restraint)
                  LifeNestSurfaceCard(
                    padding: const EdgeInsets.all(LifeNestSpace.lg),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(Icons.info_rounded, size: 20, color: district.primary),
                        const SizedBox(height: LifeNestSpace.md),
                        Text('Health information', style: LifeNestType.label),
                        const SizedBox(height: 4),
                        Text(
                          'Information provided here is for educational purposes only and should not replace professional medical advice.',
                          style: LifeNestType.caption,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _FocusCard extends StatefulWidget {
  final String title;
  final String subtitle;
  final Color color;

  const _FocusCard({
    required this.title,
    required this.subtitle,
    required this.color,
  });

  @override
  State<_FocusCard> createState() => _FocusCardState();
}

class _FocusCardState extends State<_FocusCard> with SingleTickerProviderStateMixin {
  late AnimationController _breatheController;

  @override
  void initState() {
    super.initState();
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    if (!reduceMotion) {
      _breatheController = AnimationController(
        vsync: this,
        duration: const Duration(milliseconds: 4000),
      )..repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    _breatheController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    final scale = reduceMotion ? 1.0 : 1.0 + (_breatheController.value * 0.04);

    return Transform.scale(
      scale: scale,
      child: LifeNestSurfaceCard(
        padding: const EdgeInsets.all(LifeNestSpace.lg),
        glowTint: widget.color.withOpacity(0.3),
        child: Row(
          children: [
            Container(
              width: 50,
              height: 50,
              decoration: BoxDecoration(
                color: widget.color.withOpacity(0.2),
                borderRadius: BorderRadius.circular(LifeNestRadius.sm),
              ),
              child: Icon(Icons.self_improvement_rounded, color: widget.color),
            ),
            const SizedBox(width: LifeNestSpace.lg),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(widget.title, style: LifeNestType.label),
                  Text(widget.subtitle, style: LifeNestType.caption),
                ],
              ),
            ),
            const Icon(Icons.arrow_forward_rounded),
          ],
        ),
      ),
    );
  }
}

class _CollectionCard extends StatelessWidget {
  final String title;
  final Color color;

  const _CollectionCard({
    required this.title,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(LifeNestSpace.lg),
      child: Row(
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              color: color.withOpacity(0.2),
              borderRadius: BorderRadius.circular(LifeNestRadius.sm),
            ),
            child: Icon(Icons.collections_bookmark_rounded, color: color, size: 20),
          ),
          const SizedBox(width: LifeNestSpace.lg),
          Expanded(
            child: Text(title, style: LifeNestType.label),
          ),
          const Icon(Icons.arrow_forward_rounded, size: 18),
        ],
      ),
    );
  }
}

class _VerifiedGuide extends StatelessWidget {
  final String name;

  const _VerifiedGuide({required this.name});

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(LifeNestSpace.lg),
      child: Row(
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              color: LifeNestColors.verified.withOpacity(0.2),
              shape: BoxShape.circle,
            ),
            child: Icon(Icons.person_rounded, color: LifeNestColors.verified, size: 20),
          ),
          const SizedBox(width: LifeNestSpace.lg),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(name, style: LifeNestType.label),
              ],
            ),
          ),
          const LifeNestVerifiedBadge(label: 'Verified'),
        ],
      ),
    );
  }
}
