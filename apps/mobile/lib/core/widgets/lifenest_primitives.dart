import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_spark.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';
import 'package:lifenest_design_system/tokens/lifenest_color_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_spacing_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_typography_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_motion_tokens.dart';

import '../config/lifenest_district_theme.dart';
import '../state/lifenest_ui_state.dart';

enum LifeNestButtonTone { primary, quiet, danger }

class LifeNestButton extends StatefulWidget {
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool loading;
  final LifeNestButtonTone tone;

  const LifeNestButton({
    super.key,
    required this.label,
    this.onPressed,
    this.icon,
    this.loading = false,
    this.tone = LifeNestButtonTone.primary,
  });

  @override
  State<LifeNestButton> createState() => _LifeNestButtonState();
}

class _LifeNestButtonState extends State<LifeNestButton> {
  bool _isPressed = false;

  @override
  Widget build(BuildContext context) {
    final district = context.lifeNestDistrictTheme;
    final enabled = widget.onPressed != null && !widget.loading;

    final foreground = switch (widget.tone) {
      LifeNestButtonTone.primary => district.onPrimary,
      LifeNestButtonTone.quiet => district.primaryDark,
      LifeNestButtonTone.danger => Colors.white,
    };

    final background = switch (widget.tone) {
      LifeNestButtonTone.primary => district.primary,
      LifeNestButtonTone.quiet => district.surface,
      LifeNestButtonTone.danger => LifeNestColors.danger,
    };

    final borderColor = widget.tone == LifeNestButtonTone.quiet
        ? district.primary.withOpacity(0.3)
        : null;

    return GestureDetector(
      onTapDown: enabled ? (_) => setState(() => _isPressed = true) : null,
      onTapUp: enabled ? (_) => setState(() => _isPressed = false) : null,
      onTapCancel: enabled ? () => setState(() => _isPressed = false) : null,
      onTap: enabled ? widget.onPressed : null,
      child: Transform.translate(
        offset: _isPressed ? const Offset(0, 2) : Offset.zero,
        child: Container(
          constraints: const BoxConstraints(minHeight: LifeNestSpace.x5),
          decoration: BoxDecoration(
            color: enabled ? background : background.withOpacity(0.5),
            borderRadius: BorderRadius.circular(LifeNestRadius.md),
            border: borderColor != null
                ? Border.all(color: borderColor, width: 0.5)
                : null,
            boxShadow: _isPressed
                ? LifeNestElevation.e1(tint: background)
                : LifeNestElevation.e2(tint: background),
          ),
          child: Material(
            color: Colors.transparent,
            child: InkWell(
              onTap: null,
              highlightColor: Colors.transparent,
              splashColor: Colors.transparent,
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: LifeNestSpace.lg,
                  vertical: LifeNestSpace.md,
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    if (widget.loading)
                      SizedBox.square(
                        dimension: 20,
                        child: LifeNestSpark(
                          state: LifeNestSparkState.thinking,
                          size: 20,
                          color: foreground,
                        ),
                      )
                    else if (widget.icon != null)
                      Icon(widget.icon, size: 18, color: foreground),
                    if (!widget.loading || widget.icon != null)
                      const SizedBox(width: 8),
                    Flexible(
                      child: Text(
                        widget.label,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: LifeNestType.button.copyWith(color: foreground),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class LifeNestSurfaceCard extends StatefulWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final Color? backgroundColor;
  final Color? borderColor;
  final Color? glowTint;
  final VoidCallback? onTap;

  const LifeNestSurfaceCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(18),
    this.backgroundColor,
    this.borderColor,
    this.glowTint,
    this.onTap,
  });

  @override
  State<LifeNestSurfaceCard> createState() => _LifeNestSurfaceCardState();
}

class _LifeNestSurfaceCardState extends State<LifeNestSurfaceCard>
    with SingleTickerProviderStateMixin {
  late AnimationController _scaleController;
  late Animation<double> _scale;

  @override
  void initState() {
    super.initState();
    _scaleController = AnimationController(
      vsync: this,
      duration: LifeNestMotion.fast,
    );
    _scale = Tween<double>(begin: 1.0, end: 0.98).animate(
      CurvedAnimation(parent: _scaleController, curve: LifeNestMotion.standard),
    );
  }

  @override
  void dispose() {
    _scaleController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final district = context.lifeNestDistrictTheme;
    final bgColor = widget.backgroundColor ?? LifeNestColors.surface;
    final borderCol = widget.borderColor ?? LifeNestColors.ink100;
    final glowCol = widget.glowTint ?? district.glow;

    final card = DecoratedBox(
      decoration: BoxDecoration(
        color: bgColor,
        border: Border.all(color: borderCol, width: 0.5),
        borderRadius: BorderRadius.circular(LifeNestRadius.lg),
        boxShadow: _scaleController.isAnimating
            ? LifeNestElevation.e2(tint: glowCol)
            : LifeNestElevation.e1(tint: glowCol),
      ),
      child: Padding(padding: widget.padding, child: widget.child),
    );

    if (widget.onTap == null) {
      return card;
    }

    return GestureDetector(
      onTapDown: (_) => _scaleController.forward(),
      onTapUp: (_) => _scaleController.reverse(),
      onTapCancel: () => _scaleController.reverse(),
      onTap: widget.onTap,
      child: ScaleTransition(scale: _scale, child: card),
    );
  }
}

class LifeNestDistrictChip extends StatelessWidget {
  final LifeNestDistrict district;
  final bool selected;
  final bool locked;
  final VoidCallback? onTap;

  const LifeNestDistrictChip({
    super.key,
    required this.district,
    this.selected = false,
    this.locked = false,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final primary = Color(district.primaryColorValue);
    final soft = Color(district.softColorValue);
    final foreground = selected ? Colors.white : primary;

    return Semantics(
      button: true,
      selected: selected,
      enabled: !locked,
      label: '${district.label}${locked ? ', locked' : ''}',
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(999),
          onTap: locked ? null : onTap,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 140),
            curve: Curves.easeOut,
            constraints: const BoxConstraints(minHeight: 40),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: selected ? primary : soft,
              border: Border.all(
                color: selected ? primary : primary.withValues(alpha: 0.28),
              ),
              borderRadius: BorderRadius.circular(999),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  locked ? Icons.lock_outline_rounded : Icons.circle,
                  size: locked ? 16 : 10,
                  color: locked ? Colors.black45 : foreground,
                ),
                const SizedBox(width: 8),
                Text(
                  district.label,
                  style: TextStyle(
                    color: locked ? Colors.black54 : foreground,
                    fontWeight: FontWeight.w800,
                    fontSize: 13,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class LifeNestStatusBadge extends StatelessWidget {
  final String label;
  final IconData? icon;
  final Color? color;

  const LifeNestStatusBadge({
    super.key,
    required this.label,
    this.icon,
    this.color,
  });

  @override
  Widget build(BuildContext context) {
    final tone = color ?? context.lifeNestDistrictTheme.primary;
    final labelStyle = TextStyle(
      color: tone,
      fontSize: 12,
      fontWeight: FontWeight.w800,
    );

    return LayoutBuilder(
      builder: (context, constraints) {
        final hasBoundedWidth =
            constraints.hasBoundedWidth && constraints.maxWidth.isFinite;
        final labelText = Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          softWrap: false,
          style: labelStyle,
        );

        return DecoratedBox(
          decoration: BoxDecoration(
            color: tone.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(999),
          ),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (icon != null) ...[
                  Icon(icon, size: 14, color: tone),
                  const SizedBox(width: 5),
                ],
                if (hasBoundedWidth) Flexible(child: labelText) else labelText,
              ],
            ),
          ),
        );
      },
    );
  }
}

class LifeNestVerifiedBadge extends StatelessWidget {
  final String label;

  const LifeNestVerifiedBadge({super.key, this.label = 'Verified'});

  @override
  Widget build(BuildContext context) {
    return LifeNestStatusBadge(
      label: label,
      icon: Icons.verified_rounded,
      color: LifeNestColors.verified,
    );
  }
}

class LifeNestStatCard extends StatelessWidget {
  final String label;
  final String value;
  final String? trend;
  final IconData? icon;

  const LifeNestStatCard({
    super.key,
    required this.label,
    required this.value,
    this.trend,
    this.icon,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final district = context.lifeNestDistrictTheme;

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              if (icon != null) ...[
                Icon(icon, color: district.primary, size: 18),
                const SizedBox(width: 8),
              ],
              Expanded(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.labelMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            value,
            style: theme.textTheme.headlineSmall?.copyWith(
              fontFamily: 'monospace',
              fontWeight: FontWeight.w800,
              color: theme.colorScheme.onSurface,
            ),
          ),
          if (trend != null) ...[
            const SizedBox(height: 6),
            Text(
              trend!,
              style: theme.textTheme.labelSmall?.copyWith(
                color: district.primaryDark,
                fontWeight: FontWeight.w800,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class LifeNestSkeletonBox extends StatefulWidget {
  final double width;
  final double height;
  final BorderRadiusGeometry borderRadius;

  const LifeNestSkeletonBox({
    super.key,
    this.width = double.infinity,
    required this.height,
    this.borderRadius = const BorderRadius.all(Radius.circular(8)),
  });

  @override
  State<LifeNestSkeletonBox> createState() => _LifeNestSkeletonBoxState();
}

class _LifeNestSkeletonBoxState extends State<LifeNestSkeletonBox>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1500),
    )..repeat();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduceMotion =
        MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    final base = Theme.of(context).colorScheme.surfaceContainerHighest;
    final highlight = Theme.of(context).colorScheme.surface;

    if (reduceMotion) {
      return _SkeletonDecor(
        width: widget.width,
        height: widget.height,
        borderRadius: widget.borderRadius,
        color: base,
      );
    }

    return AnimatedBuilder(
      animation: _controller,
      builder: (context, child) {
        return Container(
          width: widget.width,
          height: widget.height,
          decoration: BoxDecoration(
            borderRadius: widget.borderRadius,
            gradient: LinearGradient(
              begin: Alignment(-1.0 + (_controller.value * 2.0), 0),
              end: Alignment(1.0 + (_controller.value * 2.0), 0),
              colors: [base, highlight, base],
              stops: const [0.25, 0.5, 0.75],
            ),
          ),
        );
      },
    );
  }
}

class _SkeletonDecor extends StatelessWidget {
  final double width;
  final double height;
  final BorderRadiusGeometry borderRadius;
  final Color color;

  const _SkeletonDecor({
    required this.width,
    required this.height,
    required this.borderRadius,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: width,
      height: height,
      decoration: BoxDecoration(color: color, borderRadius: borderRadius),
    );
  }
}

class LifeNestStatePanel extends StatelessWidget {
  final IconData icon;
  final String title;
  final String body;
  final String? actionLabel;
  final VoidCallback? onAction;
  final Color? tone;

  const LifeNestStatePanel({
    super.key,
    required this.icon,
    required this.title,
    required this.body,
    this.actionLabel,
    this.onAction,
    this.tone,
  });

  const LifeNestStatePanel.empty({
    super.key,
    this.icon = Icons.inbox_outlined,
    required this.title,
    required this.body,
    this.actionLabel,
    this.onAction,
  }) : tone = null;

  const LifeNestStatePanel.error({
    super.key,
    this.icon = Icons.warning_amber_rounded,
    required this.title,
    required this.body,
    this.actionLabel = 'Retry',
    this.onAction,
  }) : tone = const Color(0xFFB45309);

  const LifeNestStatePanel.offline({
    super.key,
    this.icon = Icons.wifi_off_rounded,
    this.title = 'You are offline',
    this.body =
        'Cached content remains available. Actions that need a connection are paused.',
    this.actionLabel,
    this.onAction,
  }) : tone = const Color(0xFFB45309);

  const LifeNestStatePanel.locked({
    super.key,
    this.icon = Icons.lock_outline_rounded,
    required this.title,
    required this.body,
    this.actionLabel,
    this.onAction,
  }) : tone = const Color(0xFF71717A);

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final district = context.lifeNestDistrictTheme;
    final color = tone ?? district.primary;
    final isEmptyState = icon == Icons.inbox_outlined && tone == null;

    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(24),
      glowTint: district.glow,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (isEmptyState)
            LifeNestSpark(
              state: LifeNestSparkState.rest,
              size: 64,
              color: color,
            )
          else
            Icon(icon, color: color, size: 36),
          const SizedBox(height: 12),
          Text(
            title,
            textAlign: TextAlign.center,
            style: theme.textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            body,
            textAlign: TextAlign.center,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: LifeNestColors.ink500,
            ),
          ),
          if (actionLabel != null) ...[
            const SizedBox(height: 16),
            LifeNestButton(
              label: actionLabel!,
              icon: Icons.refresh_rounded,
              tone: LifeNestButtonTone.quiet,
              onPressed: onAction,
            ),
          ],
        ],
      ),
    );
  }
}

class LifeNestRequestStateControl extends StatelessWidget {
  final LifeNestRequestUiState state;
  final VoidCallback? onCancel;

  const LifeNestRequestStateControl({
    super.key,
    required this.state,
    this.onCancel,
  });

  @override
  Widget build(BuildContext context) {
    final (label, icon, color) = switch (state.status) {
      LifeNestRequestStatus.requested => (
        'Requested',
        Icons.schedule_rounded,
        const Color(0xFFB45309),
      ),
      LifeNestRequestStatus.pending => (
        'Pending',
        Icons.hourglass_empty_rounded,
        const Color(0xFFB45309),
      ),
      LifeNestRequestStatus.approved => (
        'Approved',
        Icons.check_circle_rounded,
        const Color(0xFF2E7D32),
      ),
      LifeNestRequestStatus.declined => (
        'Declined',
        Icons.cancel_rounded,
        const Color(0xFFB42318),
      ),
      LifeNestRequestStatus.expired => (
        'Expired',
        Icons.event_busy_rounded,
        const Color(0xFF71717A),
      ),
      LifeNestRequestStatus.cancelled => (
        'Cancelled',
        Icons.remove_circle_outline_rounded,
        const Color(0xFF71717A),
      ),
    };

    return Row(
      children: [
        LifeNestStatusBadge(label: label, icon: icon, color: color),
        if (state.canCancel && onCancel != null) ...[
          const SizedBox(width: 8),
          TextButton(onPressed: onCancel, child: const Text('Cancel')),
        ],
      ],
    );
  }
}

class LifeNestOfflineBanner extends StatelessWidget {
  final String label;

  const LifeNestOfflineBanner({
    super.key,
    this.label = "You're offline - some content may be limited.",
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 32,
      color: const Color(0xFFB45309),
      alignment: Alignment.center,
      padding: const EdgeInsets.symmetric(horizontal: 12),
      child: Text(
        label,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: const TextStyle(
          color: Colors.white,
          fontSize: 12,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
  }
}
