import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../tokens/lifenest_color_tokens.dart';
import '../tokens/lifenest_motion_tokens.dart';

enum LifeNestSparkState { idle, thinking, celebrate, rest }

/// The LifeNest Spark — a four-state animated widget that serves as the
/// system's heartbeat. Replaces spinners, loaders, and most empty-state art.
class LifeNestSpark extends StatefulWidget {
  final LifeNestSparkState state;
  final double size;
  final Color? color;

  const LifeNestSpark({
    super.key,
    this.state = LifeNestSparkState.idle,
    this.size = 48,
    this.color,
  });

  @override
  State<LifeNestSpark> createState() => _LifeNestSparkState();
}

class _LifeNestSparkState extends State<LifeNestSpark>
    with TickerProviderStateMixin {
  late AnimationController _controller;
  late Animation<double> _scale;
  late Animation<double> _opacity;
  late Animation<double> _rayRotation;

  @override
  void initState() {
    super.initState();
    // NOTE: MediaQuery (and any other InheritedWidget) must NOT be accessed
    // here — dependencies cannot be registered during initState. Animation
    // setup is deferred to didChangeDependencies, which runs immediately
    // after initState and whenever the reduce-motion setting changes.
    _controller = AnimationController(
      vsync: this,
      duration: LifeNestMotion.breathe,
    );
    // Safe defaults so build() never reads an uninitialized animation if it
    // somehow runs before didChangeDependencies.
    _scale = const AlwaysStoppedAnimation(1.0);
    _opacity = const AlwaysStoppedAnimation(1.0);
    _rayRotation = const AlwaysStoppedAnimation(0.0);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Re-run on every dependency change so toggling reduce-motion is honored.
    _controller.reset();
    _setupAnimations();
  }

  void _setupAnimations() {
    final reduceMotion = MediaQuery.disableAnimationsOf(context);

    if (reduceMotion) {
      _controller.stop();
      _scale = AlwaysStoppedAnimation(1.0);
      _opacity = AlwaysStoppedAnimation(1.0);
      _rayRotation = AlwaysStoppedAnimation(0.0);
      return;
    }

    switch (widget.state) {
      case LifeNestSparkState.idle:
        _setupIdleAnimation();
      case LifeNestSparkState.thinking:
        _setupThinkingAnimation();
      case LifeNestSparkState.celebrate:
        _setupCelebrateAnimation();
      case LifeNestSparkState.rest:
        _controller.stop();
        _scale = AlwaysStoppedAnimation(1.0);
        _opacity = AlwaysStoppedAnimation(0.6);
        _rayRotation = AlwaysStoppedAnimation(0.0);
    }
  }

  void _setupIdleAnimation() {
    _controller.duration = LifeNestMotion.breathe;
    _scale = Tween<double>(begin: 1.0, end: 1.04).animate(
      CurvedAnimation(parent: _controller, curve: LifeNestMotion.breatheCurve),
    );
    _opacity = AlwaysStoppedAnimation(1.0);
    _rayRotation = AlwaysStoppedAnimation(0.0);
    _controller.repeat(reverse: true);
  }

  void _setupThinkingAnimation() {
    _controller.duration = LifeNestMotion.slow;
    _scale = AlwaysStoppedAnimation(1.0);
    _opacity = Tween<double>(begin: 0.6, end: 1.0).animate(
      CurvedAnimation(parent: _controller, curve: Curves.easeInOut),
    );
    _rayRotation = Tween<double>(begin: 0, end: 2 * 3.14159).animate(
      CurvedAnimation(parent: _controller, curve: Curves.linear),
    );
    _controller.repeat();
  }

  void _setupCelebrateAnimation() {
    _controller.duration = LifeNestMotion.base;
    _scale = Tween<double>(begin: 1.0, end: 1.25).animate(
      CurvedAnimation(parent: _controller, curve: LifeNestMotion.spring),
    );
    _opacity = AlwaysStoppedAnimation(1.0);
    _rayRotation = AlwaysStoppedAnimation(0.0);

    _controller.forward().then((_) {
      HapticFeedback.mediumImpact();
      if (mounted) {
        _controller.reset();
      }
    });
  }

  @override
  void didUpdateWidget(LifeNestSpark oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.state != widget.state ||
        oldWidget.color != widget.color ||
        oldWidget.size != widget.size) {
      _controller.reset();
      _setupAnimations();
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    final color = widget.color ?? LifeNestColors.ember;
    final scale = reduceMotion ? 1.0 : _scale.value;
    final opacity = reduceMotion ? 1.0 : _opacity.value;
    final rayRot = reduceMotion ? 0.0 : _rayRotation.value;

    return SizedBox.square(
      dimension: widget.size,
      child: Transform.scale(
        scale: scale,
        child: CustomPaint(
          painter: _SparkPainter(
            color: color,
            opacity: widget.state == LifeNestSparkState.rest ? 0.6 : opacity,
            rayRotation: rayRot,
            rayOpacity: widget.state == LifeNestSparkState.thinking ? 1.0 : 0.22,
          ),
        ),
      ),
    );
  }
}

class _SparkPainter extends CustomPainter {
  final Color color;
  final double opacity;
  final double rayRotation;
  final double rayOpacity;

  _SparkPainter({
    required this.color,
    required this.opacity,
    required this.rayRotation,
    required this.rayOpacity,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = size.width / 2;

    // Ambient glow (halo) — soft radial gradient
    _drawGlow(canvas, center, radius);

    // Four-point sparkle rays (rotate for thinking state)
    _drawRays(canvas, center, radius);

    // Core orb with gradient
    _drawCore(canvas, center, radius);

    // Specular highlights
    _drawHighlights(canvas, center, radius);
  }

  void _drawGlow(Canvas canvas, Offset center, double radius) {
    final glowRadius = radius * 0.9375; // 60px at 128px = ~0.9375
    final paint = Paint()
      ..shader = RadialGradient(
        center: Alignment.center,
        radius: 1.0,
        colors: [
          color.withOpacity(0.5 * opacity),
          color.withOpacity(0.16 * opacity),
          color.withOpacity(0.0),
        ],
        stops: const [0.0, 0.6, 1.0],
      ).createShader(
        Rect.fromCircle(center: center, radius: glowRadius),
      );

    canvas.drawCircle(center, glowRadius, paint);
  }

  void _drawRays(Canvas canvas, Offset center, double radius) {
    final rayPaint = Paint()
      ..color = color.withOpacity(rayOpacity * opacity)
      ..style = PaintingStyle.fill;

    // Ray size relative to total size
    const rayScale = 0.5;
    final raySize = radius * rayScale;

    // Four rays at 0°, 90°, 180°, 270°
    for (int i = 0; i < 4; i++) {
      final angle = (i * 3.14159 / 2) + rayRotation;
      canvas.save();
      canvas.translate(center.dx, center.dy);
      canvas.rotate(angle);

      // Simple diamond shape for the ray
      canvas.drawPath(
        Path()
          ..moveTo(0, -raySize * 0.375)
          ..lineTo(raySize * 0.125, -raySize * 0.09375)
          ..lineTo(0, 0)
          ..lineTo(-raySize * 0.125, -raySize * 0.09375)
          ..close(),
        rayPaint,
      );

      canvas.restore();
    }
  }

  void _drawCore(Canvas canvas, Offset center, double radius) {
    final coreRadius = radius * 0.46875; // 30px at 128px = ~0.46875
    final paint = Paint()
      ..shader = RadialGradient(
        center: Alignment(
          -0.16, // cx="42%" = offset left
          -0.24, // cy="38%" = offset up
        ),
        radius: 0.68,
        colors: [
          _lightenColor(color, 0.45).withOpacity(opacity),
          color.withOpacity(opacity),
          _darkenColor(color, 0.3).withOpacity(opacity),
        ],
        stops: const [0.0, 0.52, 1.0],
      ).createShader(
        Rect.fromCircle(center: center, radius: coreRadius * 1.5),
      );

    canvas.drawCircle(center, coreRadius, paint);
  }

  void _drawHighlights(Canvas canvas, Offset center, double radius) {
    // Main specular highlight
    final mainLight = Paint()
      ..color = Colors.white.withOpacity(0.65 * opacity)
      ..style = PaintingStyle.fill;

    final mainRadius = radius * 0.1328125; // 8.5px at 128px
    canvas.drawCircle(
      Offset(
        center.dx - radius * 0.15625, // offset left
        center.dy - radius * 0.15625, // offset up
      ),
      mainRadius,
      mainLight,
    );

    // Secondary highlight
    final secondLight = Paint()
      ..color = Colors.white.withOpacity(0.30 * opacity)
      ..style = PaintingStyle.fill;

    final secondRadius = radius * 0.046875; // 3px at 128px
    canvas.drawCircle(
      Offset(
        center.dx + radius * 0.15625, // offset right
        center.dy + radius * 0.15625, // offset down
      ),
      secondRadius,
      secondLight,
    );
  }

  Color _lightenColor(Color color, double amount) {
    final hsl = HSLColor.fromColor(color);
    return hsl.withLightness((hsl.lightness + amount).clamp(0.0, 1.0)).toColor();
  }

  Color _darkenColor(Color color, double amount) {
    final hsl = HSLColor.fromColor(color);
    return hsl.withLightness((hsl.lightness - amount).clamp(0.0, 1.0)).toColor();
  }

  @override
  bool shouldRepaint(_SparkPainter oldDelegate) =>
      oldDelegate.color != color ||
      oldDelegate.opacity != opacity ||
      oldDelegate.rayRotation != rayRotation ||
      oldDelegate.rayOpacity != rayOpacity;
}
