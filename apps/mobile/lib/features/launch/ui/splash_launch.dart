import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../../shells/shell_route_paths.dart';

const _paper = Color(0xFFF6F6F2);
const _ink = Color(0xFF18181B);

class SplashLaunchScreen extends StatelessWidget {
  const SplashLaunchScreen({super.key});

  void _open(BuildContext context, String screenId) {
    final path = ShellRoutes.path(screenId);
    if (path == null) {
      return;
    }
    Navigator.of(context).pushNamed(path);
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
            Image.asset(
              'assets/brand/lifenest-mark.png',
              width: 72,
              height: 72,
              errorBuilder: (context, error, stackTrace) =>
                  const Icon(Icons.favorite_border, size: 48, color: _ink),
            ),
            const SizedBox(height: 16),
            const LifeNestPageHeader(
              title: 'LifeNest',
              line:
                  'Launch checks stay on this screen. Sign in or open home next.',
            ),
            const SizedBox(height: 16),
            LifeNestButton(
              key: const ValueKey('splash-welcome'),
              label: 'Continue',
              icon: Icons.arrow_forward_rounded,
              onPressed: () => _open(context, ShellRoutes.welcome),
            ),
            const SizedBox(height: 8),
            LifeNestButton(
              key: const ValueKey('splash-sign-in'),
              label: 'Sign in',
              tone: LifeNestButtonTone.quiet,
              icon: Icons.login_rounded,
              onPressed: () => _open(context, ShellRoutes.signIn),
            ),
            const SizedBox(height: 8),
            LifeNestButton(
              key: const ValueKey('splash-home'),
              label: 'Home',
              tone: LifeNestButtonTone.quiet,
              icon: Icons.home_outlined,
              onPressed: () => _open(context, ShellRoutes.home),
            ),
          ],
        ),
      ),
    );
  }
}
