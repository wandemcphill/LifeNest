import 'package:flutter/material.dart';

class LifeNestSplashSkeleton extends StatelessWidget {
  const LifeNestSplashSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Scaffold(
      backgroundColor: const Color(0xFF134E4A),
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(28),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Container(
                  width: 88,
                  height: 88,
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: const Icon(
                    Icons.spa_outlined,
                    color: Color(0xFF134E4A),
                    size: 44,
                  ),
                ),
                const SizedBox(height: 24),
                Text(
                  'LifeNest',
                  style: theme.textTheme.headlineLarge?.copyWith(
                    color: Colors.white,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 10),
                Text(
                  'Wellness, rooms, creator appreciation, and LifeNest previews',
                  textAlign: TextAlign.center,
                  style: theme.textTheme.bodyLarge?.copyWith(
                    color: const Color(0xFFEAF7F2),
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

class LifeNestOnboardingSkeleton extends StatelessWidget {
  const LifeNestOnboardingSkeleton({super.key});

  static const List<_OnboardingStep> _steps = [
    _OnboardingStep(
      title: 'Build your LifeNest',
      body:
          'Choose rooms, creators, directories, and LifeNest check-ins to preview.',
      icon: Icons.dashboard_customize_outlined,
      color: Color(0xFF0F766E),
    ),
    _OnboardingStep(
      title: 'Follow trusted spaces',
      body: 'Professional and sensitive surfaces stay neutral until reviewed.',
      icon: Icons.privacy_tip_outlined,
      color: Color(0xFF0369A1),
    ),
    _OnboardingStep(
      title: 'Preview appreciation',
      body: 'Appreciation previews can show Korapay or Paystack setup.',
      icon: Icons.volunteer_activism_outlined,
      color: Color(0xFF7C3AED),
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAF7),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 20),
          children: [
            Row(
              children: [
                Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(
                    color: const Color(0xFF134E4A),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: const Icon(Icons.spa_outlined, color: Colors.white),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    'Welcome',
                    style: theme.textTheme.headlineSmall?.copyWith(
                      color: const Color(0xFF10201D),
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                TextButton(
                  onPressed: () => Navigator.of(context).maybePop(),
                  child: const Text('Skip'),
                ),
              ],
            ),
            const SizedBox(height: 22),
            for (final step in _steps) ...[
              _OnboardingStepCard(step: step),
              const SizedBox(height: 12),
            ],
            const SizedBox(height: 12),
            const NextGenSensitiveFlowPlaceholder(),
            const SizedBox(height: 18),
            FilledButton.icon(
              onPressed: () => Navigator.of(context).maybePop(),
              icon: const Icon(Icons.arrow_forward),
              label: const Text('Continue'),
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFF134E4A),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(8),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class LifeNestSignInSkeleton extends StatelessWidget {
  const LifeNestSignInSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAF7),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 24),
          children: [
            const SizedBox(height: 28),
            Container(
              width: 72,
              height: 72,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: const Color(0xFF134E4A),
                borderRadius: BorderRadius.circular(8),
              ),
              child: const Icon(
                Icons.lock_outline,
                color: Colors.white,
                size: 34,
              ),
            ),
            const SizedBox(height: 24),
            Text(
              'Sign in to LifeNest',
              style: theme.textTheme.headlineSmall?.copyWith(
                color: const Color(0xFF10201D),
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Continuity-first access with email/password setup, then biometric or PIN daily unlock.',
              style: theme.textTheme.bodyLarge?.copyWith(
                color: const Color(0xFF5F6F69),
              ),
            ),
            const SizedBox(height: 24),
            _InputShell(label: 'Email', icon: Icons.alternate_email),
            const SizedBox(height: 12),
            _InputShell(label: 'Password', icon: Icons.password),
            const SizedBox(height: 18),
            FilledButton.icon(
              onPressed: () => Navigator.of(context).pushNamed('/auth/login'),
              icon: const Icon(Icons.login),
              label: const Text('Sign in'),
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFF134E4A),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(8),
                ),
              ),
            ),
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: () => Navigator.of(context).pushNamed('/account/security'),
              icon: const Icon(Icons.pin_outlined),
              label: const Text('Use security PIN'),
              style: OutlinedButton.styleFrom(
                foregroundColor: const Color(0xFF31463F),
                side: const BorderSide(color: Color(0xFFE0E7E3)),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(8),
                ),
              ),
            ),
            const SizedBox(height: 18),
            _SignInNotice(theme: theme),
          ],
        ),
      ),
    );
  }
}

class NextGenSensitiveFlowPlaceholder extends StatelessWidget {
  const NextGenSensitiveFlowPlaceholder({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFFFFFBEB),
        border: Border.all(color: const Color(0xFFFDE68A)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 42,
            height: 42,
            decoration: BoxDecoration(
              color: const Color(0xFFB45309),
              borderRadius: BorderRadius.circular(8),
            ),
            child: const Icon(Icons.child_care_outlined, color: Colors.white),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'NextGen sensitive flow placeholder',
                  style: theme.textTheme.titleMedium?.copyWith(
                    color: const Color(0xFF713F12),
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Parent review is optional. This preview does not collect a young person\'s details or close NextGen.',
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: const Color(0xFF7C5A18),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _OnboardingStepCard extends StatelessWidget {
  const _OnboardingStepCard({required this.step});

  final _OnboardingStep step;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: const Color(0xFFE0E7E3)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(
              color: step.color,
              borderRadius: BorderRadius.circular(8),
            ),
            child: Icon(step.icon, color: Colors.white),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  step.title,
                  style: theme.textTheme.titleMedium?.copyWith(
                    color: const Color(0xFF10201D),
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  step.body,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: const Color(0xFF5F6F69),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _InputShell extends StatelessWidget {
  const _InputShell({required this.label, required this.icon});

  final String label;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: const Color(0xFFE0E7E3)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        children: [
          Icon(icon, color: const Color(0xFF5F6F69)),
          const SizedBox(width: 10),
          Text(
            label,
            style: theme.textTheme.bodyLarge?.copyWith(
              color: const Color(0xFF71817B),
            ),
          ),
        ],
      ),
    );
  }
}

class _SignInNotice extends StatelessWidget {
  const _SignInNotice({required this.theme});

  final ThemeData theme;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFEAF7F2),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.info_outline, color: Color(0xFF0F766E)),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              'Email and phone are continuity channels. Protected healthcare and wallet actions still require PIN confirmation.',
              style: theme.textTheme.bodyMedium?.copyWith(
                color: const Color(0xFF315A51),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _OnboardingStep {
  const _OnboardingStep({
    required this.title,
    required this.body,
    required this.icon,
    required this.color,
  });

  final String title;
  final String body;
  final IconData icon;
  final Color color;
}
