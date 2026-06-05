import 'package:flutter/material.dart';

enum LifeNestBreakpoint { compact, medium, expanded }

extension LifeNestBreakpointConfig on LifeNestBreakpoint {
  bool get isCompact => this == LifeNestBreakpoint.compact;
  bool get isMedium => this == LifeNestBreakpoint.medium;
  bool get isExpanded => this == LifeNestBreakpoint.expanded;

  int get contentColumns {
    return switch (this) {
      LifeNestBreakpoint.compact => 1,
      LifeNestBreakpoint.medium => 2,
      LifeNestBreakpoint.expanded => 3,
    };
  }

  double get horizontalPadding {
    return switch (this) {
      LifeNestBreakpoint.compact => 16,
      LifeNestBreakpoint.medium => 24,
      LifeNestBreakpoint.expanded => 32,
    };
  }
}

class LifeNestBreakpoints {
  static const mediumMinWidth = 600.0;
  static const expandedMinWidth = 1024.0;

  const LifeNestBreakpoints._();

  static LifeNestBreakpoint fromWidth(double width) {
    if (width >= expandedMinWidth) {
      return LifeNestBreakpoint.expanded;
    }

    if (width >= mediumMinWidth) {
      return LifeNestBreakpoint.medium;
    }

    return LifeNestBreakpoint.compact;
  }

  static LifeNestBreakpoint of(BuildContext context) {
    return fromWidth(MediaQuery.of(context).size.width);
  }

  static bool isCompactWidth(double width) {
    return fromWidth(width).isCompact;
  }

  static bool isMediumWidth(double width) {
    return fromWidth(width).isMedium;
  }

  static bool isExpandedWidth(double width) {
    return fromWidth(width).isExpanded;
  }
}

@immutable
class LifeNestLayoutWindow {
  final Size size;
  final LifeNestBreakpoint breakpoint;

  const LifeNestLayoutWindow({required this.size, required this.breakpoint});

  factory LifeNestLayoutWindow.fromContext(BuildContext context) {
    final size = MediaQuery.of(context).size;
    return LifeNestLayoutWindow(
      size: size,
      breakpoint: LifeNestBreakpoints.fromWidth(size.width),
    );
  }

  bool get useNavigationRail => breakpoint.isExpanded;
  bool get useBottomNavigation => breakpoint.isCompact || breakpoint.isMedium;
  int get contentColumns => breakpoint.contentColumns;
  double get horizontalPadding => breakpoint.horizontalPadding;
}
