import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../../shells/shell_route_paths.dart';

const _paper = Color(0xFFF6F6F2);
const _ink = Color(0xFF18181B);

class AuthWelcomeScreen extends StatelessWidget {
  const AuthWelcomeScreen({super.key});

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
            const LifeNestPageHeader(
              title: 'Welcome',
              line:
                  'Sign in, create an account, verify a contact, or recover a password.',
            ),
            const SizedBox(height: 16),
            LifeNestButton(
              key: const ValueKey('auth-welcome-sign-in'),
              label: 'Sign in',
              icon: Icons.login_rounded,
              onPressed: () => _open(context, ShellRoutes.signIn),
            ),
            const SizedBox(height: 8),
            LifeNestButton(
              key: const ValueKey('auth-welcome-create'),
              label: 'Create account',
              tone: LifeNestButtonTone.quiet,
              icon: Icons.person_add_alt_1_rounded,
              onPressed: () => _open(context, ShellRoutes.createAccount),
            ),
            const SizedBox(height: 8),
            LifeNestButton(
              key: const ValueKey('auth-welcome-verify'),
              label: 'Verify contact',
              tone: LifeNestButtonTone.quiet,
              icon: Icons.mark_email_read_outlined,
              onPressed: () => _open(context, ShellRoutes.verifyContact),
            ),
            const SizedBox(height: 8),
            LifeNestButton(
              key: const ValueKey('auth-welcome-recovery'),
              label: 'Password recovery',
              tone: LifeNestButtonTone.quiet,
              icon: Icons.lock_reset_rounded,
              onPressed: () => _open(context, ShellRoutes.passwordRecovery),
            ),
            const SizedBox(height: 8),
            LifeNestButton(
              key: const ValueKey('auth-welcome-crisis'),
              label: 'Crisis support',
              tone: LifeNestButtonTone.quiet,
              icon: Icons.health_and_safety_outlined,
              onPressed: () => _open(context, ShellRoutes.crisisSupport),
            ),
          ],
        ),
      ),
    );
  }
}
