import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/navigation/lifenest_route_registry.dart';
import '../../../core/widgets/lifenest_primitives.dart';
import '../../shells/shell_route_paths.dart';

const _paper = Color(0xFFF6F6F2);
const _ink = Color(0xFF18181B);

class DeepLinkFallbackScreen extends StatelessWidget {
  const DeepLinkFallbackScreen({
    super.key,
    this.fallback,
    this.attemptedLocation,
    this.reason,
    this.signedIn = false,
  });

  final LifeNestDeepLinkFallback? fallback;
  final String? attemptedLocation;
  final LifeNestDeepLinkFallbackReason? reason;
  final bool signedIn;

  String get _location {
    final fromFallback = fallback?.attemptedLocation.trim() ?? '';
    if (fromFallback.isNotEmpty) {
      return fromFallback;
    }
    final direct = attemptedLocation?.trim() ?? '';
    return direct.isEmpty ? 'None' : direct;
  }

  String get _body {
    if (fallback != null) {
      return fallback!.body;
    }
    final active = reason ?? LifeNestDeepLinkFallbackReason.unknownRoute;
    return switch (active) {
      LifeNestDeepLinkFallbackReason.emptyLocation =>
        'The deep link did not include a route target.',
      LifeNestDeepLinkFallbackReason.unknownRoute =>
        'The deep link is missing, expired, unauthorized, or not registered.',
    };
  }

  void _open(BuildContext context, String screenId) {
    final path = ShellRoutes.path(screenId);
    if (path == null) {
      return;
    }
    Navigator.of(context).pushNamed(path);
  }

  void _home(BuildContext context) {
    Navigator.of(context).pushNamedAndRemoveUntil('/', (route) => false);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: [
            const LifeNestPageHeader(
              title: 'Link unavailable',
              line: 'This destination did not open. Pick a registered route.',
            ),
            const SizedBox(height: 16),
            LifeNestStatusMessage(title: 'Deep link', body: _body),
            const SizedBox(height: 12),
            LifeNestRecordCard(title: 'Attempted link', detail: _location),
            const SizedBox(height: 8),
            if (signedIn)
              LifeNestButton(
                key: const ValueKey('deep-link-home'),
                label: 'Home',
                icon: Icons.home_outlined,
                onPressed: () => _home(context),
              )
            else ...[
              LifeNestButton(
                key: const ValueKey('deep-link-sign-in'),
                label: 'Sign in',
                icon: Icons.login_rounded,
                onPressed: () => _open(context, ShellRoutes.signIn),
              ),
              const SizedBox(height: 8),
              LifeNestButton(
                key: const ValueKey('deep-link-home'),
                label: 'Home',
                tone: LifeNestButtonTone.quiet,
                icon: Icons.home_outlined,
                onPressed: () => _home(context),
              ),
            ],
            const SizedBox(height: 8),
            LifeNestButton(
              key: const ValueKey('deep-link-welcome'),
              label: 'Welcome',
              tone: LifeNestButtonTone.quiet,
              icon: Icons.account_circle_outlined,
              onPressed: () => _open(context, ShellRoutes.welcome),
            ),
            const SizedBox(height: 8),
            LifeNestButton(
              key: const ValueKey('deep-link-search'),
              label: 'Search',
              tone: LifeNestButtonTone.quiet,
              icon: Icons.search,
              onPressed: () => _open(context, ShellRoutes.search),
            ),
          ],
        ),
      ),
    );
  }
}
