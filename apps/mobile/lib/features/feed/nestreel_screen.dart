import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_spark.dart';
import 'package:lifenest_design_system/tokens/lifenest_color_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_spacing_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_typography_tokens.dart';

import '../../core/config/lifenest_district_theme.dart';
import '../../core/widgets/lifenest_primitives.dart';

/// NestReel: full-bleed short-form vertical video feed with creator tips/boosts.
class NestReelScreen extends StatefulWidget {
  const NestReelScreen({super.key});

  @override
  State<NestReelScreen> createState() => _NestReelScreenState();
}

class _NestReelScreenState extends State<NestReelScreen> {
  late PageController _pageController;
  int _currentIndex = 0;

  @override
  void initState() {
    super.initState();
    _pageController = PageController();
  }

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Stack(
        children: [
          // Full-bleed feed (placeholder video cards)
          PageView.builder(
            controller: _pageController,
            scrollDirection: Axis.vertical,
            onPageChanged: (index) => setState(() => _currentIndex = index),
            itemCount: 5,
            itemBuilder: (context, index) => _ReelCard(
              title: 'Creator ${index + 1}',
              creator: 'Dr. Okafor',
              district: 'Vively',
              views: '12.4K',
            ),
          ),

          // Floating controls (right side)
          Positioned(
            right: LifeNestSpace.lg,
            bottom: LifeNestSpace.x4,
            child: _FloatingControls(
              onTip: () => _showTipSheet(context),
              onBoost: () => _showBoostSheet(context),
            ),
          ),
        ],
      ),
    );
  }

  void _showTipSheet(BuildContext context) {
    showModalBottomSheet(
      context: context,
      builder: (context) => _TipSheet(
        onTip: (amount) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('Tipped ₦$amount → Reward Pop')),
          );
          Navigator.pop(context);
        },
      ),
    );
  }

  void _showBoostSheet(BuildContext context) {
    showModalBottomSheet(
      context: context,
      builder: (context) => _BoostSheet(
        onBoost: () {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Content boosted → Reward Pop')),
          );
          Navigator.pop(context);
        },
      ),
    );
  }
}

class _ReelCard extends StatelessWidget {
  final String title;
  final String creator;
  final String district;
  final String views;

  const _ReelCard({
    required this.title,
    required this.creator,
    required this.district,
    required this.views,
  });

  @override
  Widget build(BuildContext context) {
    return Stack(
      fit: StackFit.expand,
      children: [
        // Video placeholder
        Container(
          color: LifeNestColors.ink900,
          child: Center(
            child: LifeNestSpark(
              state: LifeNestSparkState.thinking,
              size: 80,
            ),
          ),
        ),

        // Gradient overlay (bottom)
        Positioned(
          bottom: 0,
          left: 0,
          right: 0,
          child: Container(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  Colors.transparent,
                  LifeNestColors.ink900.withOpacity(0.8),
                ],
              ),
            ),
            padding: const EdgeInsets.all(LifeNestSpace.lg),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(title, style: LifeNestType.h3.copyWith(color: Colors.white)),
                const SizedBox(height: 4),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(creator, style: LifeNestType.label.copyWith(color: Colors.white)),
                        Text(district, style: LifeNestType.caption.copyWith(color: LifeNestColors.ink300)),
                      ],
                    ),
                    Text('$views views', style: LifeNestType.caption.copyWith(color: LifeNestColors.ink300)),
                  ],
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _FloatingControls extends StatelessWidget {
  final VoidCallback onTip;
  final VoidCallback onBoost;

  const _FloatingControls({
    required this.onTip,
    required this.onBoost,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        _ActionButton(
          icon: Icons.favorite_rounded,
          label: 'Tip',
          onTap: onTip,
        ),
        const SizedBox(height: LifeNestSpace.lg),
        _ActionButton(
          icon: Icons.rocket_launch_rounded,
          label: 'Boost',
          onTap: onBoost,
        ),
        const SizedBox(height: LifeNestSpace.lg),
        _ActionButton(
          icon: Icons.share_rounded,
          label: 'Share',
          onTap: () {},
        ),
      ],
    );
  }
}

class _ActionButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  const _ActionButton({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        width: 50,
        height: 50,
        decoration: BoxDecoration(
          color: Colors.white.withOpacity(0.15),
          shape: BoxShape.circle,
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 20, color: Colors.white),
          ],
        ),
      ),
    );
  }
}

class _TipSheet extends StatelessWidget {
  final Function(int) onTip;

  const _TipSheet({required this.onTip});

  @override
  Widget build(BuildContext context) {
    final amounts = [100, 500, 1000, 5000];

    return Container(
      color: LifeNestColors.surface,
      padding: const EdgeInsets.all(LifeNestSpace.lg),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Send a tip', style: LifeNestType.h3),
            const SizedBox(height: LifeNestSpace.x3),
            GridView.count(
              crossAxisCount: 2,
              shrinkWrap: true,
              mainAxisSpacing: LifeNestSpace.lg,
              crossAxisSpacing: LifeNestSpace.lg,
              children: amounts.map((amount) {
                return GestureDetector(
                  onTap: () => onTip(amount),
                  child: Container(
                    decoration: BoxDecoration(
                      color: LifeNestColors.paper,
                      borderRadius: BorderRadius.circular(LifeNestRadius.md),
                      border: Border.all(color: LifeNestColors.ink100),
                    ),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text('₦$amount', style: LifeNestType.h3),
                      ],
                    ),
                  ),
                );
              }).toList(),
            ),
          ],
        ),
      ),
    );
  }
}

class _BoostSheet extends StatelessWidget {
  final VoidCallback onBoost;

  const _BoostSheet({required this.onBoost});

  @override
  Widget build(BuildContext context) {
    return Container(
      color: LifeNestColors.surface,
      padding: const EdgeInsets.all(LifeNestSpace.lg),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Boost this content', style: LifeNestType.h3),
            const SizedBox(height: LifeNestSpace.lg),
            LifeNestSurfaceCard(
              padding: const EdgeInsets.all(LifeNestSpace.lg),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Increase visibility in your district', style: LifeNestType.label),
                  const SizedBox(height: LifeNestSpace.lg),
                  Text('3 hours: ₦500', style: LifeNestType.bodyL),
                  Text('24 hours: ₦2,000', style: LifeNestType.bodyL),
                ],
              ),
            ),
            const SizedBox(height: LifeNestSpace.x3),
            LifeNestButton(
              label: 'Boost now',
              onPressed: onBoost,
            ),
          ],
        ),
      ),
    );
  }
}
