import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_spark.dart';
import 'package:lifenest_design_system/tokens/lifenest_color_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_motion_tokens.dart';

/// Splash screen: ink background, mark, Spark Drop animation → Home.
class LifeNestSplashScreen extends StatefulWidget {
  final VoidCallback? onComplete;

  const LifeNestSplashScreen({super.key, this.onComplete});

  @override
  State<LifeNestSplashScreen> createState() => _LifeNestSplashScreenState();
}

class _LifeNestSplashScreenState extends State<LifeNestSplashScreen>
    with SingleTickerProviderStateMixin {
  late AnimationController _controller;
  late Animation<Offset> _sparkDrop;
  late Animation<double> _sparkOpacity;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: LifeNestMotion.slow,
    );

    _sparkDrop = Tween<Offset>(
      begin: const Offset(0, -100),
      end: Offset.zero,
    ).animate(
      CurvedAnimation(parent: _controller, curve: LifeNestMotion.entrance),
    );

    _sparkOpacity = Tween<double>(begin: 0, end: 1).animate(
      CurvedAnimation(parent: _controller, curve: Curves.easeIn),
    );

    // Play animation, then navigate after completion
    _controller.forward().then((_) {
      Future.delayed(const Duration(milliseconds: 800), () {
        if (mounted) {
          widget.onComplete?.call();
        }
      });
    });
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: LifeNestColors.ink900,
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            // Nest mark (placeholder)
            Container(
              width: 100,
              height: 100,
              decoration: BoxDecoration(
                color: LifeNestColors.surface.withOpacity(0.1),
                borderRadius: BorderRadius.circular(20),
              ),
              child: Icon(
                Icons.home_rounded,
                size: 60,
                color: LifeNestColors.ember,
              ),
            ),
            const SizedBox(height: 40),

            // Spark Drop animation
            SlideTransition(
              position: _sparkDrop,
              child: FadeTransition(
                opacity: _sparkOpacity,
                child: LifeNestSpark(
                  state: LifeNestSparkState.idle,
                  size: 96,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
