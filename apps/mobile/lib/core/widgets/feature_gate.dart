import 'package:flutter/material.dart';

import '../services/feature_flags_repository.dart';
import 'lifenest_primitives.dart';

/// Gates a screen behind a ship-dark [flag] (see LifeNestFeatureFlags). Renders
/// [child] immediately and optimistically — the flag check runs in the
/// background — so a slow or failed network call never blocks or hides a
/// feature that is actually on; it only swaps to a locked panel once the
/// backend has explicitly confirmed the flag is off. This mirrors the
/// backend's own fail-open default (FeatureFlagsService.isEnabled).
class FeatureGate extends StatefulWidget {
  const FeatureGate({
    super.key,
    required this.repository,
    required this.flag,
    required this.child,
    this.title = 'Not available right now',
    this.body = 'This feature is temporarily turned off. Please check back later.',
  });

  final FeatureFlagsRepository repository;
  final String flag;
  final Widget child;
  final String title;
  final String body;

  @override
  State<FeatureGate> createState() => _FeatureGateState();
}

class _FeatureGateState extends State<FeatureGate> {
  bool _enabled = true;

  @override
  void initState() {
    super.initState();
    _check();
  }

  Future<void> _check() async {
    final enabled = await widget.repository.isEnabled(widget.flag);
    if (!mounted) return;
    if (enabled != _enabled) {
      setState(() => _enabled = enabled);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_enabled) {
      return Scaffold(
        appBar: AppBar(),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: LifeNestStatePanel.locked(
              title: widget.title,
              body: widget.body,
            ),
          ),
        ),
      );
    }
    return widget.child;
  }
}
