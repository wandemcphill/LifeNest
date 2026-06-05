import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../config/lifenest_district_theme.dart';
import '../state/lifenest_ui_state.dart';

enum LifeNestButtonTone { primary, quiet, danger }

class LifeNestButton extends StatelessWidget {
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
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final district = context.lifeNestDistrictTheme;
    final enabled = onPressed != null && !loading;
    final foreground = switch (tone) {
      LifeNestButtonTone.primary => Colors.white,
      LifeNestButtonTone.quiet => district.primaryDark,
      LifeNestButtonTone.danger => Colors.white,
    };
    final background = switch (tone) {
      LifeNestButtonTone.primary => district.primary,
      LifeNestButtonTone.quiet => district.surface,
      LifeNestButtonTone.danger => theme.colorScheme.error,
    };

    return FilledButton.icon(
      onPressed: enabled ? onPressed : null,
      style: FilledButton.styleFrom(
        backgroundColor: background,
        disabledBackgroundColor: theme.colorScheme.surfaceContainerHighest,
        foregroundColor: foreground,
        disabledForegroundColor: theme.colorScheme.onSurfaceVariant,
        minimumSize: const Size(48, 48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      ),
      icon: loading
          ? SizedBox.square(
              dimension: 18,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: enabled
                    ? foreground
                    : theme.colorScheme.onSurfaceVariant,
              ),
            )
          : Icon(icon ?? Icons.arrow_forward_rounded, size: 18),
      label: Text(
        label,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: const TextStyle(fontWeight: FontWeight.w800),
      ),
    );
  }
}

class LifeNestSurfaceCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final Color? backgroundColor;
  final Color? borderColor;
  final VoidCallback? onTap;

  const LifeNestSurfaceCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(18),
    this.backgroundColor,
    this.borderColor,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final card = DecoratedBox(
      decoration: BoxDecoration(
        color: backgroundColor ?? theme.colorScheme.surface,
        border: Border.all(
          color: borderColor ?? theme.colorScheme.outlineVariant,
        ),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Padding(padding: padding, child: child),
    );

    if (onTap == null) {
      return card;
    }

    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(8),
        onTap: onTap,
        child: card,
      ),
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
      color: const Color(0xFF1A5F7A),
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
    );
    // The repeating shimmer is started in didChangeDependencies, where
    // MediaQuery is available, so it can be suppressed when animations are
    // disabled (accessibility / reduced-motion, and widget tests). A
    // perpetually-repeating controller never lets pumpAndSettle() settle.
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _syncShimmer();
  }

  void _syncShimmer() {
    final disableAnimations =
        MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    if (disableAnimations) {
      if (_controller.isAnimating) {
        _controller.stop();
      }
      _controller.value = 0;
    } else if (!_controller.isAnimating) {
      _controller.repeat();
    }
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
    final color = tone ?? context.lifeNestDistrictTheme.primary;

    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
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
              color: theme.colorScheme.onSurfaceVariant,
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
