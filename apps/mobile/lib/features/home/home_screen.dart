import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_spark.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';
import 'package:lifenest_design_system/tokens/lifenest_color_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_spacing_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_typography_tokens.dart';

import '../../core/config/lifenest_district_theme.dart';
import '../../core/widgets/lifenest_primitives.dart';

class LifeNestHomeScreen extends StatelessWidget {
  const LifeNestHomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: LifeNestColors.paper,
      body: SafeArea(
        child: SingleChildScrollView(
          child: Padding(
            padding: const EdgeInsets.all(LifeNestSpace.lg),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Spark greeting
                _SparkGreeting(),
                const SizedBox(height: LifeNestSpace.x4),

                // Continue section
                _ContinueSection(),
                const SizedBox(height: LifeNestSpace.x4),

                // Your districts heading
                Text('Your districts', style: LifeNestType.h2),
                const SizedBox(height: LifeNestSpace.lg),

                // Six district entry cards
                _DistrictGrid(),
                const SizedBox(height: LifeNestSpace.x4),

                // Today across LifeNest
                Text('Today across LifeNest', style: LifeNestType.h3),
                const SizedBox(height: LifeNestSpace.lg),
                _TodayHighlights(),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _SparkGreeting extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final hour = DateTime.now().hour;
    final greeting = switch (hour) {
      >= 5 && < 12 => 'Good morning',
      >= 12 && < 17 => 'Good afternoon',
      >= 17 && < 21 => 'Good evening',
      _ => 'Welcome back',
    };

    return Row(
      children: [
        LifeNestSpark(state: LifeNestSparkState.idle, size: 48),
        const SizedBox(width: LifeNestSpace.lg),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(greeting, style: LifeNestType.bodyM),
              Text('Ada', style: LifeNestType.h3),
            ],
          ),
        ),
      ],
    );
  }
}

class _ContinueSection extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Continue', style: LifeNestType.h3),
        const SizedBox(height: LifeNestSpace.lg),
        SizedBox(
          height: 100,
          child: ListView(
            scrollDirection: Axis.horizontal,
            children: [
              _ContinueCard(
                title: 'Hormonal balance',
                subtitle: 'Dr. Okafor',
                color: DistrictRegistry.vively,
              ),
              const SizedBox(width: LifeNestSpace.lg),
              _ContinueCard(
                title: 'Fitness check-in',
                subtitle: 'FitCircle',
                color: DistrictRegistry.fitCircle,
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _ContinueCard extends StatelessWidget {
  final String title;
  final String subtitle;
  final LifeNestDistrict color;

  const _ContinueCard({
    required this.title,
    required this.subtitle,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      backgroundColor: Color(color.softColorValue),
      padding: const EdgeInsets.all(LifeNestSpace.lg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(title, style: LifeNestType.label, maxLines: 1, overflow: TextOverflow.ellipsis),
          Text(subtitle, style: LifeNestType.caption, maxLines: 1, overflow: TextOverflow.ellipsis),
        ],
      ),
    );
  }
}

class _DistrictGrid extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final districts = DistrictRegistry.districts;
    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        childAspectRatio: 0.95,
        crossAxisSpacing: LifeNestSpace.lg,
        mainAxisSpacing: LifeNestSpace.lg,
      ),
      itemCount: districts.length,
      itemBuilder: (context, index) => _DistrictCard(district: districts[index]),
    );
  }
}

class _DistrictCard extends StatelessWidget {
  final LifeNestDistrict district;
  const _DistrictCard({required this.district});

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      backgroundColor: Color(district.softColorValue),
      glowTint: Color(district.glowColorValue),
      padding: const EdgeInsets.all(LifeNestSpace.md),
      onTap: () {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Entering ${district.label}')),
        );
      },
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              color: Color(district.primaryColorValue),
              borderRadius: BorderRadius.circular(LifeNestRadius.sm),
            ),
          ),
          const Spacer(),
          Text(
            district.label,
            style: LifeNestType.h3.copyWith(color: Color(district.primaryColorValue)),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
          Text(
            district.subtitle,
            style: LifeNestType.caption.copyWith(color: Color(district.primaryDarkColorValue)),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
        ],
      ),
    );
  }
}

class _TodayHighlights extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        _HighlightCard(
          title: 'Trending in Vively',
          subtitle: 'Hormonal health tips',
          icon: Icons.trending_up_rounded,
        ),
        const SizedBox(height: LifeNestSpace.lg),
        _HighlightCard(
          title: 'Your streak continues',
          subtitle: '7 days in FitCircle',
          icon: Icons.local_fire_department_rounded,
        ),
      ],
    );
  }
}

class _HighlightCard extends StatelessWidget {
  final String title;
  final String subtitle;
  final IconData icon;

  const _HighlightCard({
    required this.title,
    required this.subtitle,
    required this.icon,
  });

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(LifeNestSpace.lg),
      child: Row(
        children: [
          Icon(icon, size: 32, color: LifeNestColors.ember),
          const SizedBox(width: LifeNestSpace.lg),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: LifeNestType.label),
                const SizedBox(height: 4),
                Text(subtitle, style: LifeNestType.caption, maxLines: 1, overflow: TextOverflow.ellipsis),
              ],
            ),
          ),
          const Icon(Icons.arrow_forward_rounded, size: 20),
        ],
      ),
    );
  }
}
