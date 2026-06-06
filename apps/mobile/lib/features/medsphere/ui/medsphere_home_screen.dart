import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../../core/config/lifenest_district_theme.dart';
import '../../../core/widgets/lifenest_primitives.dart';
import '../data/medsphere_repository.dart';

class MedSphereHomeScreen extends StatefulWidget {
  final MedSphereRepository? repository;
  final MedSphereHomeSnapshot? initialSnapshot;
  final ValueChanged<MedSphereService>? onOpenService;
  final ValueChanged<MedSphereSpecialist>? onOpenSpecialist;
  final ValueChanged<MedSphereFacility>? onOpenFacility;
  final VoidCallback? onBookConsultation;

  const MedSphereHomeScreen({
    super.key,
    this.repository,
    this.initialSnapshot,
    this.onOpenService,
    this.onOpenSpecialist,
    this.onOpenFacility,
    this.onBookConsultation,
  });

  @override
  State<MedSphereHomeScreen> createState() => _MedSphereHomeScreenState();
}

class _MedSphereHomeScreenState extends State<MedSphereHomeScreen> {
  late MedSphereHomeSnapshot _snapshot;
  Future<MedSphereHomeSnapshot>? _future;

  @override
  void initState() {
    super.initState();
    _snapshot = widget.initialSnapshot ?? MedSphereHomeSnapshot.demo();
    _future = _load();
  }

  @override
  void didUpdateWidget(MedSphereHomeScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.initialSnapshot != widget.initialSnapshot) {
      _snapshot = widget.initialSnapshot ?? MedSphereHomeSnapshot.demo();
      _future = _load();
    }
  }

  Future<MedSphereHomeSnapshot>? _load() {
    final repository = widget.repository;
    if (repository == null) {
      return null;
    }
    return repository.fetchHomeWithFallback(fallback: _snapshot);
  }

  void _reload() {
    setState(() {
      _future = _load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final medSphere = LifeNestDistrictThemeData.of(
      context,
      token: LifeNestDistrictToken.medSphere,
    );

    final future = _future;
    if (future == null) {
      return _buildScaffold(context, theme: medSphere, snapshot: _snapshot);
    }

    return FutureBuilder<MedSphereHomeSnapshot>(
      future: future,
      builder: (context, snap) {
        final loading = snap.connectionState != ConnectionState.done;
        final snapshot = snap.data ?? _snapshot;
        return _buildScaffold(
          context,
          theme: medSphere,
          snapshot: snapshot,
          repositoryBacked: true,
          loading: loading,
          offline: snap.hasError || (snap.data?.usesOfflineResilience ?? false),
        );
      },
    );
  }

  Widget _buildScaffold(
    BuildContext context, {
    required LifeNestDistrictThemeData theme,
    required MedSphereHomeSnapshot snapshot,
    bool repositoryBacked = false,
    bool loading = false,
    bool offline = false,
  }) {
    return Scaffold(
      backgroundColor: theme.surface,
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            final wide = constraints.maxWidth >= 900;
            final pad = wide ? 32.0 : 18.0;
            return ListView(
              padding: EdgeInsets.fromLTRB(pad, 16, pad, 32),
              children: [
                _MedSphereHeader(theme: theme),
                const SizedBox(height: 16),
                if (repositoryBacked) ...[
                  _MedSphereDataBanner(
                    theme: theme,
                    snapshot: snapshot,
                    loading: loading,
                    offline: offline,
                    onRetry: loading ? null : _reload,
                  ),
                  const SizedBox(height: 16),
                ],
                _MedSphereFocusCard(
                  theme: theme,
                  focus: snapshot.focus,
                  onBookConsultation: widget.onBookConsultation,
                ),
                const SizedBox(height: 24),
                _MedSphereSectionHeader(
                  theme: theme,
                  title: 'Care services',
                  trailing: '${snapshot.services.length}',
                ),
                const SizedBox(height: 12),
                ...snapshot.services.map(
                  (service) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _MedSphereServiceCard(
                      theme: theme,
                      service: service,
                      onTap: widget.onOpenService == null
                          ? null
                          : () => widget.onOpenService!(service),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                _MedSphereSectionHeader(
                  theme: theme,
                  title: 'Verified specialists',
                  trailing: '${snapshot.verifiedSpecialistCount} verified',
                ),
                const SizedBox(height: 12),
                ...snapshot.specialists.map(
                  (specialist) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _MedSphereSpecialistCard(
                      theme: theme,
                      specialist: specialist,
                      onTap: widget.onOpenSpecialist == null
                          ? null
                          : () => widget.onOpenSpecialist!(specialist),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                _MedSphereSectionHeader(
                  theme: theme,
                  title: 'Trusted facilities',
                ),
                const SizedBox(height: 12),
                ...snapshot.facilities.map(
                  (facility) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _MedSphereFacilityCard(
                      theme: theme,
                      facility: facility,
                      onTap: widget.onOpenFacility == null
                          ? null
                          : () => widget.onOpenFacility!(facility),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                _MedSphereSafetyCard(theme: theme, safety: snapshot.safety),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _MedSphereHeader extends StatelessWidget {
  final LifeNestDistrictThemeData theme;

  const _MedSphereHeader({required this.theme});

  @override
  Widget build(BuildContext context) {
    final stops = theme.gradientStops.isNotEmpty
        ? theme.gradientStops
        : [theme.primary, theme.primaryDark];
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(16),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: stops,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(
            header: true,
            child: Text(
              theme.label,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 26,
                fontWeight: FontWeight.w900,
              ),
            ),
          ),
          const SizedBox(height: 2),
          Text(
            theme.subtitle,
            style: TextStyle(
              color: Colors.white.withValues(alpha: 0.92),
              fontSize: 14,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 10),
          Text(
            theme.summary,
            style: TextStyle(
              color: Colors.white.withValues(alpha: 0.95),
              fontSize: 14,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }
}

class _MedSphereDataBanner extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final MedSphereHomeSnapshot snapshot;
  final bool loading;
  final bool offline;
  final VoidCallback? onRetry;

  const _MedSphereDataBanner({
    required this.theme,
    required this.snapshot,
    required this.loading,
    required this.offline,
    required this.onRetry,
  });

  @override
  Widget build(BuildContext context) {
    final label = loading ? 'Loading' : snapshot.resilienceLabel;
    final description = loading
        ? 'Refreshing MedSphere content...'
        : snapshot.resilienceDescription;
    final tone = offline && !loading ? theme.primaryDark : theme.primary;

    return LifeNestSurfaceCard(
      backgroundColor: theme.surfaceAlt,
      borderColor: tone.withValues(alpha: 0.30),
      padding: const EdgeInsets.all(14),
      child: Row(
        children: [
          if (loading)
            SizedBox.square(
              dimension: 18,
              child: CircularProgressIndicator(strokeWidth: 2, color: tone),
            )
          else
            Icon(
              offline ? Icons.cloud_off_rounded : Icons.verified_rounded,
              size: 20,
              color: tone,
            ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: TextStyle(
                    color: tone,
                    fontWeight: FontWeight.w800,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  description,
                  style: const TextStyle(fontSize: 12.5, height: 1.3),
                ),
              ],
            ),
          ),
          if (offline && !loading && onRetry != null)
            TextButton(
              onPressed: onRetry,
              style: TextButton.styleFrom(foregroundColor: tone),
              child: const Text('Retry'),
            ),
        ],
      ),
    );
  }
}

class _MedSphereFocusCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final MedSphereCareFocus focus;
  final VoidCallback? onBookConsultation;

  const _MedSphereFocusCard({
    required this.theme,
    required this.focus,
    required this.onBookConsultation,
  });

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      borderColor: theme.primary.withValues(alpha: 0.25),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          LifeNestStatusBadge(
            label: focus.focusLabel,
            icon: Icons.medical_services_rounded,
            color: theme.primaryDark,
          ),
          const SizedBox(height: 12),
          Text(
            focus.title,
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 6),
          Text(
            focus.summary,
            style: const TextStyle(fontSize: 14, height: 1.4),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Icon(
                Icons.event_note_rounded,
                size: 16,
                color: theme.primaryDark,
              ),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  focus.progressLabel,
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: theme.primaryDark,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          LifeNestButton(
            label: focus.nextStep,
            icon: Icons.video_call_rounded,
            onPressed: onBookConsultation,
          ),
        ],
      ),
    );
  }
}

class _MedSphereSectionHeader extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final String title;
  final String? trailing;

  const _MedSphereSectionHeader({
    required this.theme,
    required this.title,
    this.trailing,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(
            title,
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900),
          ),
        ),
        if (trailing != null)
          LifeNestStatusBadge(label: trailing!, color: theme.primary),
      ],
    );
  }
}

class _MedSphereServiceCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final MedSphereService service;
  final VoidCallback? onTap;

  const _MedSphereServiceCard({
    required this.theme,
    required this.service,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      onTap: onTap,
      child: Row(
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: theme.surfaceAlt,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Icon(Icons.local_hospital_rounded, color: theme.primaryDark),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  service.title,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  service.subtitle,
                  style: const TextStyle(fontSize: 12.5, height: 1.3),
                ),
                const SizedBox(height: 4),
                Text(
                  '${service.itemCount} options',
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w700,
                    color: theme.primaryDark,
                  ),
                ),
              ],
            ),
          ),
          if (onTap != null)
            Icon(Icons.chevron_right_rounded, color: theme.primaryDark),
        ],
      ),
    );
  }
}

class _MedSphereSpecialistCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final MedSphereSpecialist specialist;
  final VoidCallback? onTap;

  const _MedSphereSpecialistCard({
    required this.theme,
    required this.specialist,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      onTap: onTap,
      child: Row(
        children: [
          CircleAvatar(
            radius: 22,
            backgroundColor: theme.surfaceAlt,
            child: Icon(Icons.person_rounded, color: theme.primaryDark),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        specialist.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                    if (specialist.verified) ...[
                      const SizedBox(width: 6),
                      const LifeNestVerifiedBadge(),
                    ],
                  ],
                ),
                const SizedBox(height: 2),
                Text(
                  '${specialist.credential} - ${specialist.specialty}',
                  style: const TextStyle(fontSize: 12.5, height: 1.3),
                ),
                const SizedBox(height: 6),
                LifeNestStatusBadge(
                  label: specialist.availabilityLabel,
                  icon: Icons.schedule_rounded,
                  color: theme.primary,
                ),
              ],
            ),
          ),
          if (onTap != null)
            Icon(Icons.chevron_right_rounded, color: theme.primaryDark),
        ],
      ),
    );
  }
}

class _MedSphereFacilityCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final MedSphereFacility facility;
  final VoidCallback? onTap;

  const _MedSphereFacilityCard({
    required this.theme,
    required this.facility,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      onTap: onTap,
      child: Row(
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: theme.surfaceAlt,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Icon(Icons.business_rounded, color: theme.primaryDark),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        facility.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                    if (facility.verified) ...[
                      const SizedBox(width: 6),
                      const LifeNestVerifiedBadge(),
                    ],
                  ],
                ),
                const SizedBox(height: 2),
                Text(
                  '${facility.facilityType} - ${facility.distanceLabel}',
                  style: const TextStyle(fontSize: 12.5, height: 1.3),
                ),
              ],
            ),
          ),
          if (onTap != null)
            Icon(Icons.chevron_right_rounded, color: theme.primaryDark),
        ],
      ),
    );
  }
}

class _MedSphereSafetyCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final MedSphereSafetyNote safety;

  const _MedSphereSafetyCard({required this.theme, required this.safety});

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      backgroundColor: theme.surfaceAlt,
      borderColor: theme.primary.withValues(alpha: 0.25),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.health_and_safety_rounded, color: theme.primaryDark),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              safety.escalationCopy,
              style: const TextStyle(fontSize: 12.5, height: 1.4),
            ),
          ),
        ],
      ),
    );
  }
}
