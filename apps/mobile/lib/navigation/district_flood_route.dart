import 'package:flutter/material.dart';

import '../core/config/lifenest_district_theme.dart';

/// District Flood: circular-reveal transition from hub card to lane.
///
/// Tapped card center → ClipPath growing-radius reveal (520ms)
/// + AnimatedTheme lerping district theme from hub → destination lane.
class DistrictFloodRoute extends PageRouteBuilder {
  final Widget child;
  final LifeNestDistrictThemeData targetTheme;
  final Offset cardCenter;
  final Size screenSize;

  DistrictFloodRoute({
    required this.child,
    required this.targetTheme,
    required this.cardCenter,
    required this.screenSize,
  }) : super(
    pageBuilder: (context, animation, secondaryAnimation) {
      return AnimatedTheme(
        data: _lerpTheme(context, animation, targetTheme),
        child: child,
      );
    },
    transitionsBuilder: (context, animation, secondaryAnimation, child) {
      final reduceMotion = MediaQuery.disableAnimationsOf(context);

      if (reduceMotion) {
        // Fade transition for reduce-motion
        return FadeTransition(opacity: animation, child: child);
      }

      return _DistrictFloodTransition(
        animation: animation,
        cardCenter: cardCenter,
        screenSize: screenSize,
        child: child,
      );
    },
    transitionDuration: const Duration(milliseconds: 520),
    reverseTransitionDuration: const Duration(milliseconds: 520),
  );
}

class _DistrictFloodTransition extends StatelessWidget {
  final Animation<double> animation;
  final Offset cardCenter;
  final Size screenSize;
  final Widget child;

  const _DistrictFloodTransition({
    required this.animation,
    required this.cardCenter,
    required this.screenSize,
    required this.child,
  });

  @override
  Widget build(BuildContext context) {
    // Calculate reveal radius: from card center to screen corner
    final maxDistance = _maxDistanceToCorner(cardCenter, screenSize);
    final revealRadius = maxDistance * animation.value;

    return Stack(
      fit: StackFit.expand,
      children: [
        child,
        // Circular reveal clipper
        ClipPath(
          clipper: _CircleRevealClipper(
            center: cardCenter,
            radius: revealRadius,
            screenSize: screenSize,
          ),
          child: Container(color: Colors.black),
        ),
      ],
    );
  }

  double _maxDistanceToCorner(Offset center, Size size) {
    final corners = [
      Offset.zero,
      Offset(size.width, 0),
      Offset(0, size.height),
      Offset(size.width, size.height),
    ];
    return corners
        .map((corner) => (corner - center).distance)
        .reduce((a, b) => a > b ? a : b);
  }
}

class _CircleRevealClipper extends CustomClipper<Path> {
  final Offset center;
  final double radius;
  final Size screenSize;

  _CircleRevealClipper({
    required this.center,
    required this.radius,
    required this.screenSize,
  });

  @override
  Path getClip(Size size) {
    final path = Path();
    path.addOval(Rect.fromCircle(center: center, radius: radius));
    return path;
  }

  @override
  bool shouldReclip(_CircleRevealClipper oldClipper) =>
      oldClipper.center != center || oldClipper.radius != radius;
}

/// Lerps theme from current hub theme to target district theme.
ThemeData _lerpTheme(
  BuildContext context,
  Animation<double> animation,
  LifeNestDistrictThemeData targetTheme,
) {
  final currentTheme = Theme.of(context);
  final currentDistrictTheme = LifeNestDistrictThemeData.of(context);

  // Lerp the district theme extension
  final lerpedDistrict = currentDistrictTheme.lerp(targetTheme, animation.value);

  return currentTheme.copyWith(
    extensions: [lerpedDistrict],
  );
}
