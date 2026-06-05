import 'package:flutter/material.dart';

import '../../../core/navigation/lifenest_route_registry.dart';
import '../../../core/widgets/lifenest_primitives.dart';

class LifeNestRoutePreviewScreen extends StatelessWidget {
  final LifeNestRouteResolution resolution;
  final String homeRouteName;
  final String? routeCatalogPath;
  final ValueChanged<String>? onOpenLocation;
  final List<LifeNestRoutePreviewAction> additionalActions;
  final List<LifeNestRouteBackendHint> backendHints;
  final VoidCallback? onRetry;
  final bool showStateGallery;

  const LifeNestRoutePreviewScreen({
    super.key,
    required this.resolution,
    this.homeRouteName = '/',
    this.routeCatalogPath,
    this.onOpenLocation,
    this.additionalActions = const <LifeNestRoutePreviewAction>[],
    this.backendHints = const <LifeNestRouteBackendHint>[],
    this.onRetry,
    this.showStateGallery = true,
  });

  @override
  Widget build(BuildContext context) {
    final route = resolution.route;

    return Scaffold(
      appBar: AppBar(
        title: Text(resolution.isFallback ? 'Not found' : route.screenName),
        actions: [
          IconButton(
            tooltip: 'Home',
            onPressed: () {
              _openLocation(context, homeRouteName, onOpenLocation);
            },
            icon: const Icon(Icons.home_outlined),
          ),
          if (routeCatalogPath != null)
            IconButton(
              tooltip: 'Screen map',
              onPressed: () {
                _openLocation(context, routeCatalogPath!, onOpenLocation);
              },
              icon: const Icon(Icons.map_outlined),
            ),
        ],
      ),
      body: SafeArea(
        child: LifeNestRoutePreviewSurface(
          resolution: resolution,
          homeRouteName: homeRouteName,
          routeCatalogPath: routeCatalogPath,
          onOpenLocation: onOpenLocation,
          additionalActions: additionalActions,
          backendHints: backendHints,
          onRetry: onRetry,
          showStateGallery: showStateGallery,
        ),
      ),
    );
  }
}

class LifeNestRoutePreviewSurface extends StatelessWidget {
  final LifeNestRouteResolution resolution;
  final String homeRouteName;
  final String? routeCatalogPath;
  final ValueChanged<String>? onOpenLocation;
  final List<LifeNestRoutePreviewAction> additionalActions;
  final List<LifeNestRouteBackendHint> backendHints;
  final VoidCallback? onRetry;
  final bool showStateGallery;

  const LifeNestRoutePreviewSurface({
    super.key,
    required this.resolution,
    this.homeRouteName = '/',
    this.routeCatalogPath,
    this.onOpenLocation,
    this.additionalActions = const <LifeNestRoutePreviewAction>[],
    this.backendHints = const <LifeNestRouteBackendHint>[],
    this.onRetry,
    this.showStateGallery = true,
  });

  @override
  Widget build(BuildContext context) {
    final route = resolution.route;
    final primarySections = <Widget>[
      LifeNestRoutePreviewHero(resolution: resolution),
      LifeNestRoutePreviewSynopsis(resolution: resolution),
      if (showStateGallery)
        LifeNestRoutePreviewStateGallery(
          route: route,
          resolution: resolution,
          onRetry: onRetry,
        ),
    ];
    final secondarySections = <Widget>[
      LifeNestRoutePreviewActions(
        route: route,
        homeRouteName: homeRouteName,
        routeCatalogPath: routeCatalogPath,
        onOpenLocation: onOpenLocation,
        additionalActions: additionalActions,
      ),
      LifeNestRouteReviewGatePanel(route: route),
      LifeNestRouteBackendHints(route: route, hints: backendHints),
      LifeNestRoutePreviewMetadata(route: route),
    ];

    return LayoutBuilder(
      builder: (context, constraints) {
        final isWide = constraints.maxWidth >= 820;

        if (isWide) {
          return ListView(
            padding: const EdgeInsets.fromLTRB(24, 24, 24, 48),
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(flex: 7, child: _SpacedColumn(primarySections)),
                  const SizedBox(width: 18),
                  ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 360),
                    child: _SpacedColumn(secondarySections),
                  ),
                ],
              ),
            ],
          );
        }

        return ListView(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
          children: [
            ..._withSpacing(<Widget>[...primarySections, ...secondarySections]),
          ],
        );
      },
    );
  }
}

class LifeNestRoutePreviewAction {
  final String label;
  final IconData icon;
  final String? location;
  final VoidCallback? onPressed;
  final LifeNestButtonTone tone;

  const LifeNestRoutePreviewAction({
    required this.label,
    required this.icon,
    this.location,
    this.onPressed,
    this.tone = LifeNestButtonTone.quiet,
  });
}

class LifeNestRouteBackendHint {
  final String title;
  final String body;
  final IconData icon;
  final Color color;

  const LifeNestRouteBackendHint({
    required this.title,
    required this.body,
    required this.icon,
    this.color = const Color(0xFF1A5F7A),
  });
}

class LifeNestRoutePreviewHero extends StatelessWidget {
  final LifeNestRouteResolution resolution;

  const LifeNestRoutePreviewHero({super.key, required this.resolution});

  @override
  Widget build(BuildContext context) {
    final route = resolution.route;
    final statusColor = _statusColor(route);
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      backgroundColor: statusColor.withValues(alpha: 0.08),
      borderColor: statusColor.withValues(alpha: 0.24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 56,
                height: 56,
                decoration: BoxDecoration(
                  color: statusColor,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Icon(_statusIcon(route), color: Colors.white, size: 28),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${route.screenId} - ${route.screenName}',
                      style: theme.textTheme.headlineSmall?.copyWith(
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      _heroBodyCopy(resolution),
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              LifeNestStatusBadge(
                label: _statusLabel(route),
                icon: _statusIcon(route),
                color: statusColor,
              ),
              LifeNestStatusBadge(
                label: route.wave,
                icon: Icons.layers_outlined,
                color: const Color(0xFF1A5F7A),
              ),
              LifeNestStatusBadge(
                label: route.sourceArea,
                icon: Icons.category_outlined,
                color: const Color(0xFF0F766E),
              ),
              if (resolution.isFallback)
                const LifeNestStatusBadge(
                  label: 'Fallback',
                  icon: Icons.warning_amber_rounded,
                  color: Color(0xFFB45309),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class LifeNestRoutePreviewSynopsis extends StatelessWidget {
  final LifeNestRouteResolution resolution;

  const LifeNestRoutePreviewSynopsis({super.key, required this.resolution});

  @override
  Widget build(BuildContext context) {
    final route = resolution.route;
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Prototype contract',
            style: theme.textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            _routeBodyCopy(route, resolution),
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          if (route.canonicalTerms.isNotEmpty) ...[
            const SizedBox(height: 14),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final term in route.canonicalTerms)
                  LifeNestStatusBadge(
                    label: term.label,
                    icon: Icons.rule_outlined,
                    color: const Color(0xFF0F766E),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class LifeNestRoutePreviewActions extends StatelessWidget {
  final LifeNestUiRoute route;
  final String homeRouteName;
  final String? routeCatalogPath;
  final ValueChanged<String>? onOpenLocation;
  final List<LifeNestRoutePreviewAction> additionalActions;

  const LifeNestRoutePreviewActions({
    super.key,
    required this.route,
    this.homeRouteName = '/',
    this.routeCatalogPath,
    this.onOpenLocation,
    this.additionalActions = const <LifeNestRoutePreviewAction>[],
  });

  @override
  Widget build(BuildContext context) {
    final actions = <LifeNestRoutePreviewAction>[
      LifeNestRoutePreviewAction(
        label: 'Open sample',
        icon: Icons.open_in_new_rounded,
        location: LifeNestRoutePreviewLocations.demoLocationFor(route),
        tone: LifeNestButtonTone.primary,
      ),
      LifeNestRoutePreviewAction(
        label: 'Home',
        icon: Icons.home_outlined,
        location: homeRouteName,
      ),
      if (routeCatalogPath != null)
        LifeNestRoutePreviewAction(
          label: 'Screen map',
          icon: Icons.map_outlined,
          location: routeCatalogPath,
        ),
      if (route.aliases.isNotEmpty)
        LifeNestRoutePreviewAction(
          label: 'Try alias',
          icon: Icons.alt_route_rounded,
          location: LifeNestRoutePreviewLocations.demoLocationForAlias(
            route.aliases.first,
          ),
        ),
      ...additionalActions,
    ];

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Actions',
            style: Theme.of(
              context,
            ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final action in actions)
                LifeNestButton(
                  label: action.label,
                  icon: action.icon,
                  tone: action.tone,
                  onPressed: _enabledAction(context, action),
                ),
            ],
          ),
        ],
      ),
    );
  }

  VoidCallback? _enabledAction(
    BuildContext context,
    LifeNestRoutePreviewAction action,
  ) {
    if (action.onPressed != null) {
      return action.onPressed;
    }
    if (action.location == null) {
      return null;
    }
    return () => _openLocation(context, action.location!, onOpenLocation);
  }
}

class LifeNestRoutePreviewStateGallery extends StatelessWidget {
  final LifeNestUiRoute route;
  final LifeNestRouteResolution? resolution;
  final VoidCallback? onRetry;

  const LifeNestRoutePreviewStateGallery({
    super.key,
    required this.route,
    this.resolution,
    this.onRetry,
  });

  @override
  Widget build(BuildContext context) {
    final placeholder = resolution?.placeholder ?? route.placeholder;
    final lockedTitle = placeholder?.title ?? '${route.screenName} locked';
    final lockedBody =
        placeholder?.body ??
        'Eligibility, consent, entitlement, or policy checks must pass before this route can become interactive.';
    final samples = <Widget>[
      _LoadingStateSample(route: route),
      LifeNestStatePanel.empty(
        title: 'No ${route.screenName.toLowerCase()} yet',
        body:
            'The empty state should explain what belongs here and keep the next action obvious.',
      ),
      LifeNestStatePanel.error(
        title: 'Unable to load ${route.screenName.toLowerCase()}',
        body:
            'The prototype reserves space for retry copy, telemetry, and a safe recovery path.',
        onAction: onRetry,
      ),
      const LifeNestStatePanel.offline(
        title: 'Offline preview',
        body:
            'Cached route metadata can remain visible while network-only actions are paused.',
      ),
      LifeNestStatePanel.locked(
        title: lockedTitle,
        body: lockedBody,
        icon: Icons.lock_outline_rounded,
      ),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Required states',
          style: Theme.of(
            context,
          ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w900),
        ),
        const SizedBox(height: 10),
        LayoutBuilder(
          builder: (context, constraints) {
            final width = constraints.hasBoundedWidth
                ? constraints.maxWidth
                : 640.0;
            final columns = width >= 700 ? 2 : 1;
            final tileWidth = columns == 2 ? (width - 12) / 2 : width;

            return Wrap(
              spacing: 12,
              runSpacing: 12,
              children: [
                for (final sample in samples)
                  SizedBox(width: tileWidth, child: sample),
              ],
            );
          },
        ),
      ],
    );
  }
}

class LifeNestRouteReviewGatePanel extends StatelessWidget {
  final LifeNestUiRoute route;

  const LifeNestRouteReviewGatePanel({super.key, required this.route});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final gates = route.reviewGates;
    final hasGates = gates.isNotEmpty;

    return LifeNestSurfaceCard(
      backgroundColor: hasGates
          ? const Color(0xFFFFFBEB)
          : theme.colorScheme.surface,
      borderColor: hasGates
          ? const Color(0xFFF59E0B).withValues(alpha: 0.34)
          : null,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                hasGates ? Icons.lock_outline_rounded : Icons.verified_rounded,
                color: hasGates
                    ? const Color(0xFFB45309)
                    : const Color(0xFF0F766E),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  hasGates ? 'Review gates' : 'No review gate',
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            hasGates
                ? route.reviewNote ??
                      'This route remains a non-production placeholder until every listed review gate is approved.'
                : 'This route has no explicit review gate in the registry. Backend readiness can still keep individual actions disabled.',
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              if (hasGates)
                for (final gate in gates)
                  LifeNestStatusBadge(
                    label: gate.label,
                    icon: Icons.lock_outline_rounded,
                    color: const Color(0xFFB45309),
                  )
              else
                const LifeNestStatusBadge(
                  label: 'Ungated',
                  icon: Icons.check_circle_outline_rounded,
                  color: Color(0xFF0F766E),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class LifeNestRouteBackendHints extends StatelessWidget {
  final LifeNestUiRoute route;
  final List<LifeNestRouteBackendHint> hints;

  const LifeNestRouteBackendHints({
    super.key,
    required this.route,
    this.hints = const <LifeNestRouteBackendHint>[],
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final effectiveHints = hints.isEmpty ? _inferBackendHints(route) : hints;

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Backend hints',
            style: theme.textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            'Suggested contracts to keep this preview honest when live data is attached.',
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 14),
          for (final hint in effectiveHints) ...[
            _BackendHintRow(hint: hint),
            if (hint != effectiveHints.last) const SizedBox(height: 12),
          ],
        ],
      ),
    );
  }
}

class LifeNestRoutePreviewMetadata extends StatelessWidget {
  final LifeNestUiRoute route;

  const LifeNestRoutePreviewMetadata({super.key, required this.route});

  @override
  Widget build(BuildContext context) {
    final aliases = route.aliases.isEmpty ? 'None' : route.aliases.join(', ');
    final terms = route.canonicalTerms.isEmpty
        ? 'None'
        : route.canonicalTerms.map((term) => term.label).join(', ');
    final rows = <({String label, String value})>[
      (label: 'Path', value: route.path),
      (label: 'Deep link', value: route.deepLinkUri.toString()),
      (
        label: 'Sample',
        value: LifeNestRoutePreviewLocations.demoLocationFor(route),
      ),
      (label: 'Aliases', value: aliases),
      (label: 'Source area', value: route.sourceArea),
      (label: 'Canonical terms', value: terms),
    ];

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Route metadata',
            style: Theme.of(
              context,
            ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 12),
          for (final row in rows) ...[
            _MetadataRow(label: row.label, value: row.value),
            if (row != rows.last) const Divider(height: 18),
          ],
        ],
      ),
    );
  }
}

class LifeNestRoutePreviewLocations {
  const LifeNestRoutePreviewLocations._();

  static String demoLocationFor(LifeNestUiRoute route) {
    return demoLocationForAlias(route.path);
  }

  static String demoLocationForAlias(String path) {
    return path.replaceAllMapped(RegExp(r':([A-Za-z0-9_]+)'), (match) {
      return _sampleValueFor(match.group(1) ?? 'id');
    });
  }

  static String _sampleValueFor(String parameterName) {
    final lower = parameterName.toLowerCase();
    if (lower.contains('payment')) {
      return 'pay_demo';
    }
    if (lower.contains('transaction')) {
      return 'txn_demo';
    }
    if (lower.contains('payout')) {
      return 'payout_demo';
    }
    if (lower.contains('storefront')) {
      return 'store_demo';
    }
    if (lower.contains('product')) {
      return 'product_demo';
    }
    if (lower.contains('order')) {
      return 'order_demo';
    }
    if (lower.contains('consultation')) {
      return 'consult_demo';
    }
    if (lower.contains('prescription')) {
      return 'rx_demo';
    }
    if (lower.contains('facility')) {
      return 'facility_demo';
    }
    if (lower.contains('professional')) {
      return 'professional_demo';
    }
    if (lower.contains('creator')) {
      return 'creator_demo';
    }
    if (lower.contains('room')) {
      return 'room_demo';
    }
    if (lower.contains('group')) {
      return 'group_demo';
    }
    if (lower.contains('replay')) {
      return 'replay_demo';
    }
    if (lower.contains('thread')) {
      return 'thread_demo';
    }
    if (lower.contains('topic')) {
      return 'topic_demo';
    }
    if (lower.contains('content')) {
      return 'content_demo';
    }
    if (lower.contains('appeal')) {
      return 'appeal_demo';
    }
    if (lower.contains('case')) {
      return 'case_demo';
    }
    return 'demo';
  }
}

class _LoadingStateSample extends StatelessWidget {
  final LifeNestUiRoute route;

  const _LoadingStateSample({required this.route});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.hourglass_empty_rounded, size: 20),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Loading ${route.screenName.toLowerCase()}',
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          const LifeNestSkeletonBox(height: 18),
          const SizedBox(height: 10),
          const LifeNestSkeletonBox(width: 220, height: 14),
          const SizedBox(height: 10),
          const LifeNestSkeletonBox(width: 160, height: 14),
        ],
      ),
    );
  }
}

class _BackendHintRow extends StatelessWidget {
  final LifeNestRouteBackendHint hint;

  const _BackendHintRow({required this.hint});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 36,
          height: 36,
          decoration: BoxDecoration(
            color: hint.color.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(8),
          ),
          child: Icon(hint.icon, color: hint.color, size: 20),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                hint.title,
                style: theme.textTheme.titleSmall?.copyWith(
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: 3),
              Text(
                hint.body,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _MetadataRow extends StatelessWidget {
  final String label;
  final String value;

  const _MetadataRow({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: theme.textTheme.labelSmall?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 3),
        Text(
          value,
          style: theme.textTheme.bodySmall?.copyWith(
            fontFamily: 'monospace',
            fontWeight: FontWeight.w700,
          ),
        ),
      ],
    );
  }
}

class _SpacedColumn extends StatelessWidget {
  final List<Widget> children;

  const _SpacedColumn(this.children);

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: _withSpacing(children),
    );
  }
}

List<Widget> _withSpacing(List<Widget> children) {
  return [
    for (var index = 0; index < children.length; index += 1) ...[
      children[index],
      if (index != children.length - 1) const SizedBox(height: 16),
    ],
  ];
}

void _openLocation(
  BuildContext context,
  String location,
  ValueChanged<String>? onOpenLocation,
) {
  if (onOpenLocation != null) {
    onOpenLocation(location);
    return;
  }
  Navigator.of(context).pushNamed(location);
}

String _heroBodyCopy(LifeNestRouteResolution resolution) {
  final route = resolution.route;
  if (resolution.isFallback) {
    return 'Safe deep-link fallback for missing, expired, unauthorized, or unknown route targets.';
  }
  if (route.isReviewGated) {
    final gates = route.reviewGates.map((gate) => gate.label).join(', ');
    return 'Review-gated prototype for $gates approval. Navigation can be exercised without enabling the sensitive production flow.';
  }
  if (route.status == LifeNestUiRouteStatus.sourceOnlyPlanned) {
    return 'Planned route metadata rendered as a navigable product prototype with honest loading, empty, error, offline, and locked states.';
  }
  return 'Scaffolded route preview for layout, navigation, and backend-contract alignment.';
}

String _routeBodyCopy(
  LifeNestUiRoute route,
  LifeNestRouteResolution resolution,
) {
  if (resolution.isFallback) {
    final attempted = resolution.fallback!.attemptedLocation.isEmpty
        ? '(empty)'
        : resolution.fallback!.attemptedLocation;
    return '${resolution.fallback!.body} Attempted: $attempted';
  }
  if (route.isReviewGated) {
    final gates = route.reviewGates.map((gate) => gate.label).join(', ');
    return 'This surface keeps $gates policy, safety, or regulatory review visible while the route stays non-production.';
  }
  if (route.status == LifeNestUiRouteStatus.sourceOnlyPlanned) {
    return 'The registry knows this route, but the production feature is not implemented yet. This preview gives the dispatcher a richer placeholder that still feels navigable.';
  }
  return 'The route can be backed by an implemented shell. This preview still documents disabled actions, required states, and backend contracts for handoff.';
}

String _statusLabel(LifeNestUiRoute route) {
  return switch (route.effectiveStatus) {
    LifeNestUiRouteStatus.scaffolded => 'Scaffolded',
    LifeNestUiRouteStatus.sourceOnlyPlanned => 'Source-only planned',
    LifeNestUiRouteStatus.reviewGatedPlaceholder => 'Review-gated',
  };
}

IconData _statusIcon(LifeNestUiRoute route) {
  return switch (route.effectiveStatus) {
    LifeNestUiRouteStatus.scaffolded => Icons.check_circle_outline_rounded,
    LifeNestUiRouteStatus.sourceOnlyPlanned => Icons.pending_actions_outlined,
    LifeNestUiRouteStatus.reviewGatedPlaceholder => Icons.lock_outline_rounded,
  };
}

Color _statusColor(LifeNestUiRoute route) {
  return switch (route.effectiveStatus) {
    LifeNestUiRouteStatus.scaffolded => const Color(0xFF0F766E),
    LifeNestUiRouteStatus.sourceOnlyPlanned => const Color(0xFF1A5F7A),
    LifeNestUiRouteStatus.reviewGatedPlaceholder => const Color(0xFFB45309),
  };
}

List<LifeNestRouteBackendHint> _inferBackendHints(LifeNestUiRoute route) {
  final area = route.sourceArea.toLowerCase();
  final path = route.path.toLowerCase();
  final haystack = '$area $path';
  final hints = <LifeNestRouteBackendHint>[];

  void add(LifeNestRouteBackendHint hint) {
    if (hints.any((existing) => existing.title == hint.title)) {
      return;
    }
    hints.add(hint);
  }

  if (_containsAny(haystack, const [
    'auth',
    'account',
    'profile',
    'settings',
  ])) {
    add(
      const LifeNestRouteBackendHint(
        title: 'Identity and profile state',
        body:
            'Needs session, account, district, and entitlement state before write actions are enabled.',
        icon: Icons.account_circle_outlined,
      ),
    );
  }
  if (_containsAny(haystack, const ['feed', 'discovery', 'topic', 'content'])) {
    add(
      const LifeNestRouteBackendHint(
        title: 'Content graph',
        body:
            'Feed ranking, content detail, saved state, and moderation visibility should load from one contract.',
        icon: Icons.dynamic_feed_outlined,
        color: Color(0xFF0F766E),
      ),
    );
  }
  if (_containsAny(haystack, const ['search'])) {
    add(
      const LifeNestRouteBackendHint(
        title: 'Search index',
        body:
            'Search routes need query, filter, empty, and offline behavior from a stable indexed backend.',
        icon: Icons.search_rounded,
      ),
    );
  }
  if (_containsAny(haystack, const ['live', 'room', 'replay', 'support'])) {
    add(
      const LifeNestRouteBackendHint(
        title: 'Realtime room events',
        body:
            'Presence, reconnect, speaker requests, replay processing, and safety events should be explicit states.',
        icon: Icons.sensors_outlined,
        color: Color(0xFF7C3AED),
      ),
    );
  }
  if (_containsAny(haystack, const [
    'wallet',
    'payment',
    'appreciation',
    'payout',
    'checkout',
  ])) {
    add(
      const LifeNestRouteBackendHint(
        title: 'Wallet and payment rails',
        body:
            'Ledger, Korapay, Paystack, appreciation, payout, and retry states should remain provider-aware.',
        icon: Icons.payments_outlined,
        color: Color(0xFF0F766E),
      ),
    );
  }
  if (_containsAny(haystack, const [
    'storefront',
    'product',
    'cart',
    'order',
  ])) {
    add(
      const LifeNestRouteBackendHint(
        title: 'Commerce catalog',
        body:
            'Catalog, inventory, cart, checkout, and order status need separate loading and failure contracts.',
        icon: Icons.storefront_outlined,
        color: Color(0xFFB45309),
      ),
    );
  }
  if (_containsAny(haystack, const [
    'healthcare',
    'consultation',
    'professional',
    'prescription',
    'facility',
    'hospital',
    'laborator',
    'medsphere',
  ])) {
    add(
      const LifeNestRouteBackendHint(
        title: 'Clinical data boundary',
        body:
            'Credential, booking, prescription, consent, and facility data should be review-gated before activation.',
        icon: Icons.medical_services_outlined,
        color: Color(0xFF1A5F7A),
      ),
    );
  }
  if (_containsAny(haystack, const [
    'trust',
    'moderation',
    'verification',
    'report',
    'crisis',
    'parent',
    'nextgen',
  ])) {
    add(
      const LifeNestRouteBackendHint(
        title: 'Trust and policy workflow',
        body:
            'Appeals, crisis routing, parent consent, and moderation outcomes need audited state transitions.',
        icon: Icons.verified_user_outlined,
        color: Color(0xFFB45309),
      ),
    );
  }
  if (_containsAny(haystack, const ['analytics', 'metrics', 'admin'])) {
    add(
      const LifeNestRouteBackendHint(
        title: 'Analytics pipeline',
        body:
            'Metrics previews should declare freshness, attribution windows, permissions, and export failures.',
        icon: Icons.analytics_outlined,
        color: Color(0xFF7C3AED),
      ),
    );
  }
  if (_containsAny(haystack, const ['notification', 'message'])) {
    add(
      const LifeNestRouteBackendHint(
        title: 'Notification delivery',
        body:
            'Inbox, push, unread counts, and direct messages need sync and offline reconciliation.',
        icon: Icons.notifications_outlined,
      ),
    );
  }
  if (route.reviewGates.isNotEmpty) {
    add(
      const LifeNestRouteBackendHint(
        title: 'Review decision source',
        body:
            'The route should read an explicit approval, denial, or pending state before enabling sensitive actions.',
        icon: Icons.rule_outlined,
        color: Color(0xFFB45309),
      ),
    );
  }
  if (route.canonicalTerms.isNotEmpty) {
    add(
      LifeNestRouteBackendHint(
        title: 'Canonical naming',
        body:
            'Preserve ${route.canonicalTerms.map((term) => term.label).join(', ')} labels across backend copy and analytics events.',
        icon: Icons.label_important_outline_rounded,
        color: const Color(0xFF0F766E),
      ),
    );
  }

  if (hints.isEmpty) {
    hints.add(
      const LifeNestRouteBackendHint(
        title: 'Navigation contract',
        body:
            'The route can be wired to live data later by adding loading, empty, error, offline, and locked state sources.',
        icon: Icons.route_outlined,
      ),
    );
  }

  return hints;
}

bool _containsAny(String value, List<String> needles) {
  for (final needle in needles) {
    if (value.contains(needle)) {
      return true;
    }
  }
  return false;
}
