import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/navigation/lifenest_route_registry.dart';
import '../../nextgen/data/nextgen_repository.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

class LockedCareStatusScreen extends StatefulWidget {
  const LockedCareStatusScreen({
    super.key,
    required this.route,
    this.repository,
  });

  final LifeNestUiRoute route;
  final NextGenRepository? repository;

  @override
  State<LockedCareStatusScreen> createState() => _LockedCareStatusScreenState();
}

class _LockedCareStatusScreenState extends State<LockedCareStatusScreen> {
  Future<NextGenHomeSnapshot>? _status;

  bool get _readsConsent {
    return widget.route.reviewGates.contains(LifeNestRouteReviewGate.nextGen) ||
        widget.route.reviewGates.contains(LifeNestRouteReviewGate.parent);
  }

  @override
  void initState() {
    super.initState();
    _status = _loadConsent();
  }

  @override
  void didUpdateWidget(covariant LockedCareStatusScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.route.screenId != widget.route.screenId ||
        oldWidget.repository != widget.repository) {
      _status = _loadConsent();
    }
  }

  Future<NextGenHomeSnapshot>? _loadConsent() {
    if (!_readsConsent) {
      return null;
    }
    return widget.repository?.fetchHome();
  }

  String _gateBody(LifeNestRouteReviewGate gate) {
    return switch (gate) {
      LifeNestRouteReviewGate.clinical =>
        'Clinical care stays closed on this route. It does not diagnose, book a visit, or make a treatment decision.',
      LifeNestRouteReviewGate.prescription =>
        'Prescription detail stays closed. This route does not fill, renew, or dispense medication.',
      LifeNestRouteReviewGate.crisis =>
        'Crisis support stays closed. This route does not place a call, open a hotline, or escalate a case.',
      LifeNestRouteReviewGate.parent =>
        'Parent or guardian review is optional. This route does not record legal consent or close NextGen.',
      LifeNestRouteReviewGate.nextGen =>
        'NextGen is open. This status route does not hide youth collections.',
      LifeNestRouteReviewGate.regulatory =>
        'Regulatory product claims stay closed. This route does not approve herbal, pharmacy, or facility listings.',
    };
  }

  @override
  Widget build(BuildContext context) {
    final note =
        widget.route.reviewNote ??
        widget.route.placeholder?.body ??
        'This route stays unavailable.';
    return Scaffold(
      backgroundColor: _paper,
      appBar: AppBar(
        backgroundColor: _paper,
        foregroundColor: _ink,
        title: Text(widget.route.screenName),
      ),
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            LifeNestPromptText(widget.route.screenName, size: 28),
            const SizedBox(height: 12),
            const Text('This route is unavailable.'),
            const SizedBox(height: 8),
            Text(note),
            const SizedBox(height: 12),
            for (final gate in widget.route.reviewGates) ...[
              Text(gate.label),
              const SizedBox(height: 4),
              Text(_gateBody(gate)),
              const SizedBox(height: 12),
            ],
            if (_readsConsent) _consentStatus(),
          ],
        ),
      ),
    );
  }

  Widget _consentStatus() {
    final status = _status;
    if (status == null) {
      return const LifeNestStatusMessage(
        title: 'Consent status unavailable',
        body:
            'Parent or guardian consent status was not loaded for this route.',
      );
    }

    return FutureBuilder<NextGenHomeSnapshot>(
      future: status,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const LinearProgressIndicator();
        }
        if (snapshot.hasError || !snapshot.hasData) {
          return const LifeNestStatusMessage(
            title: 'Consent status unavailable',
            body: 'Consent status could not be loaded.',
          );
        }
        final home = snapshot.data!;
        return LifeNestStatusMessage(
          title: home.consentGranted
              ? 'Consent is recorded'
              : 'Consent is not granted',
          body: '${home.gate.title}. ${home.gate.explanation}',
        );
      },
    );
  }
}
