import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../../core/navigation/lifenest_route_registry.dart';
import '../../../core/widgets/lifenest_primitives.dart';
import '../../../design/design_tokens.dart';

enum Wave1AccountOnboardingSection {
  launchAndAuth,
  identityAndAccess,
  districtAndProfile,
  consentPlaceholder,
  states,
}

class Wave1AccountOnboardingShell extends StatelessWidget {
  final Set<Wave1AccountOnboardingSection> sections;
  final String selectedDistrictToken;
  final bool showOfflineBanner;

  const Wave1AccountOnboardingShell({
    super.key,
    this.sections = const {
      Wave1AccountOnboardingSection.launchAndAuth,
      Wave1AccountOnboardingSection.identityAndAccess,
      Wave1AccountOnboardingSection.districtAndProfile,
      Wave1AccountOnboardingSection.consentPlaceholder,
      Wave1AccountOnboardingSection.states,
    },
    this.selectedDistrictToken = LifeNestDistrictToken.vively,
    this.showOfflineBanner = false,
  });

  const Wave1AccountOnboardingShell.accountFlow({
    super.key,
    this.selectedDistrictToken = LifeNestDistrictToken.vively,
    this.showOfflineBanner = false,
  }) : sections = const {
         Wave1AccountOnboardingSection.launchAndAuth,
         Wave1AccountOnboardingSection.identityAndAccess,
         Wave1AccountOnboardingSection.districtAndProfile,
         Wave1AccountOnboardingSection.consentPlaceholder,
       };

  const Wave1AccountOnboardingShell.states({
    super.key,
    this.selectedDistrictToken = LifeNestDistrictToken.vively,
    this.showOfflineBanner = false,
  }) : sections = const {Wave1AccountOnboardingSection.states};

  @override
  Widget build(BuildContext context) {
    final selectedDistrict = DistrictRegistry.byToken(selectedDistrictToken);

    return Scaffold(
      backgroundColor: LifeNestColors.background,
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 18, 16, 32),
          children: [
            _Wave1Header(selectedDistrict: selectedDistrict),
            if (showOfflineBanner) ...[
              const SizedBox(height: 14),
              const LifeNestOfflineBanner(
                label: 'Offline preview - account actions are paused.',
              ),
            ],
            if (sections.contains(
              Wave1AccountOnboardingSection.launchAndAuth,
            )) ...[
              const SizedBox(height: 18),
              const _LaunchAndAuthSection(),
            ],
            if (sections.contains(
              Wave1AccountOnboardingSection.identityAndAccess,
            )) ...[
              const SizedBox(height: 18),
              const _IdentityAndAccessSection(),
            ],
            if (sections.contains(
              Wave1AccountOnboardingSection.districtAndProfile,
            )) ...[
              const SizedBox(height: 18),
              _DistrictAndProfileSection(selectedDistrict: selectedDistrict),
            ],
            if (sections.contains(
              Wave1AccountOnboardingSection.consentPlaceholder,
            )) ...[
              const SizedBox(height: 18),
              const _ConsentPlaceholderSection(),
            ],
            if (sections.contains(Wave1AccountOnboardingSection.states)) ...[
              const SizedBox(height: 18),
              const _AccountStateGallerySection(),
            ],
          ],
        ),
      ),
    );
  }
}

class _Wave1Header extends StatelessWidget {
  final LifeNestDistrict selectedDistrict;

  const _Wave1Header({required this.selectedDistrict});

  @override
  Widget build(BuildContext context) {
    final primary = Color(selectedDistrict.primaryColorValue);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const LifeNestPageHeader(
          title: 'Account and onboarding shell',
          line:
              'Static Wave 1 account surfaces for launch, continuity-first auth, custom recovery, age-gating, district choice, profile setup, optional contact verification, parental consent placeholder, and recovery states.',
        ),
        const SizedBox(height: 14),
        Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              LifeNestStatusBadge(
                label: 'Wave 1',
                icon: Icons.foundation_outlined,
                color: primary,
              ),
              LifeNestStatusBadge(
                label: selectedDistrict.label,
                icon: Icons.location_city_outlined,
                color: primary,
              ),
              const LifeNestVerifiedBadge(label: 'Static shell'),
              const LifeNestStatusBadge(
                label: 'Care routes unlocked',
                icon: Icons.verified_user_outlined,
                color: LifeNestColors.nextGenPrimary,
              ),
            ],
          ),
        const SizedBox(height: 14),
        const _RouteInventoryStrip(),
      ],
    );
  }
}

class _RouteInventoryStrip extends StatelessWidget {
  const _RouteInventoryStrip();

  @override
  Widget build(BuildContext context) {
    final wave1Routes = LifeNestUiRouteRegistry.routes
        .where((route) => route.wave == 'Wave 1')
        .toList(growable: false);
    final reviewGated = wave1Routes.where((route) => route.isReviewGated);

    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        LifeNestStatusBadge(
          label: '${wave1Routes.length} Wave 1 routes',
          icon: Icons.route_outlined,
          color: LifeNestColors.charcoal3,
        ),
        LifeNestStatusBadge(
          label: '${reviewGated.length} review-gated route',
          icon: Icons.lock_outline_rounded,
          color: LifeNestColors.nextGenPrimary,
        ),
        const LifeNestStatusBadge(
          label: 'Source-only account flow',
          icon: Icons.code_outlined,
          color: LifeNestColors.herbalNestPrimary,
        ),
      ],
    );
  }
}

class _LaunchAndAuthSection extends StatelessWidget {
  const _LaunchAndAuthSection();

  @override
  Widget build(BuildContext context) {
    return _Wave1Section(
      title: 'Launch And Auth',
      eyebrow: 'Splash, welcome, sign-in, sign-up, recovery',
      body:
          'Entry screens avoid OTP-heavy walls, preserve deep-link resume intent, and show locked or throttled states without treating email or phone as healthcare identity.',
      child: _ResponsiveGrid(
        minTileWidth: 300,
        children: [
          _AccountSurfaceCard(
            data: _AccountSurfaceData(
              title: 'Splash / Launch',
              routeLabel: '/launch',
              body:
                  'Bootstrap surface for app readiness, maintenance checks, auth refresh, version gates, and safe offline launch copy.',
              icon: Icons.spa_outlined,
              color: LifeNestColors.herbalNestPrimary,
              chips: const ['S001', 'Readiness', 'Offline aware'],
              primaryActionLabel: 'Continue',
            ),
            child: const _LaunchPreview(),
          ),
          _AccountSurfaceCard(
            data: _AccountSurfaceData(
              title: 'Auth Welcome',
              routeLabel: '/auth/welcome',
              body:
                  'Account entry with sign-in, create account, policy links, and a preserved deep-link resume placeholder.',
              icon: Icons.login_rounded,
              color: LifeNestColors.vivelyPrimary,
              chips: const ['S002', 'Entry', 'Deep-link resume'],
              primaryActionLabel: 'Sign in',
              secondaryActionLabel: 'Create account',
            ),
            child: const _WelcomePreview(),
          ),
          _AccountSurfaceCard(
            data: _AccountSurfaceData(
              title: 'Sign In',
              routeLabel: '/auth/sign-in',
              body:
                  'Returning-user screen with email, password, persistent session refresh, PIN fallback, biometric quick unlock prompt, and retry-safe error copy.',
              icon: Icons.lock_outline_rounded,
              color: LifeNestColors.thriveMenPrimary,
              chips: const ['S003', 'Persistent session', 'PIN fallback'],
              primaryActionLabel: 'Sign in',
              secondaryActionLabel: 'Use PIN',
            ),
            child: const _SignInPreview(),
          ),
          _AccountSurfaceCard(
            data: _AccountSurfaceData(
              title: 'Sign-Up Identity',
              routeLabel: '/auth/create-account',
              body:
                  'Create-account capture for email, phone, password, 4-digit security PIN, and two custom recovery questions without mandatory email or SMS OTP.',
              icon: Icons.person_add_alt_1_outlined,
              color: LifeNestColors.fitCirclePrimary,
              chips: const ['S004', 'No OTP wall', 'Custom recovery'],
              primaryActionLabel: 'Create account',
            ),
            child: const _SignUpIdentityPreview(),
          ),
          _AccountSurfaceCard(
            data: _AccountSurfaceData(
              title: 'Password Reset',
              routeLabel: '/auth/password-recovery',
              body:
                  'Recovery flow validates both custom recovery answers and the security PIN, then revokes prior sessions and rotates refresh tokens.',
              icon: Icons.key_outlined,
              color: LifeNestColors.medSpherePrimary,
              chips: const ['S006', 'PIN required', 'Sessions revoked'],
              primaryActionLabel: 'Start recovery',
            ),
            child: const _PasswordResetPreview(),
          ),
        ],
      ),
    );
  }
}

class _IdentityAndAccessSection extends StatelessWidget {
  const _IdentityAndAccessSection();

  @override
  Widget build(BuildContext context) {
    return _Wave1Section(
      title: 'Identity And Access',
      eyebrow: 'Age gate, optional identity detail, progressive trust',
      body:
          'Identity steps are intentionally lean: DOB supports eligibility checks, gender stays optional, and future KYC or provider verification stays progressive rather than an onboarding blocker.',
      child: _ResponsiveGrid(
        minTileWidth: 320,
        children: const [
          _AccountSurfaceCard(
            data: _AccountSurfaceData(
              title: 'DOB, Gender, Age Gate',
              routeLabel: '/auth/create-account#age-gate',
              body:
                  'Date of birth checks eligibility, gender is optional, and parent or guardian review for NextGen stays optional.',
              icon: Icons.cake_outlined,
              color: LifeNestColors.nextGenPrimary,
              chips: ['Eligibility', 'Optional gender', 'Parent policy'],
              primaryActionLabel: 'Check eligibility',
            ),
            child: _AgeGatePreview(),
          ),
          _AccountSurfaceCard(
            data: _AccountSurfaceData(
              title: 'Optional Contact Verification',
              routeLabel: '/auth/verify-contact',
              body:
                  'Optional contact verification surface for later trust upgrades, not a signup blocker or proof of healthcare identity.',
              icon: Icons.mark_email_read_outlined,
              color: LifeNestColors.herbalNestPrimary,
              chips: ['S005', 'Optional', 'Progressive trust'],
              primaryActionLabel: 'Verify later',
              secondaryActionLabel: 'Skip',
            ),
            child: _EmailVerificationPreview(),
          ),
        ],
      ),
    );
  }
}

class _DistrictAndProfileSection extends StatelessWidget {
  final LifeNestDistrict selectedDistrict;

  const _DistrictAndProfileSection({required this.selectedDistrict});

  @override
  Widget build(BuildContext context) {
    return _Wave1Section(
      title: 'District And Profile Setup',
      eyebrow: 'Starter districts, profile basics, preferences',
      body:
          'District selection uses the canonical registry. NextGen is open. Parent or guardian review is optional and does not lock the district.',
      child: _ResponsiveGrid(
        minTileWidth: 340,
        children: [
          _AccountSurfaceCard(
            data: _AccountSurfaceData(
              title: 'District Selection',
              routeLabel: '/districts/picker',
              body:
                  'Choose starter districts from the shared registry. NextGen does not wait on a consent gate.',
              icon: Icons.location_city_outlined,
              color: Color(selectedDistrict.primaryColorValue),
              chips: const ['S008', 'District registry', 'Review-gated'],
              primaryActionLabel: 'Save districts',
              reviewGated: true,
            ),
            child: _DistrictSelectionPreview(
              selectedDistrict: selectedDistrict,
            ),
          ),
          _AccountSurfaceCard(
            data: _AccountSurfaceData(
              title: 'Profile Setup',
              routeLabel: '/profile/setup',
              body:
                  'Profile setup captures display name, avatar placeholder, starter interests, notification preference, and consent-aware copy.',
              icon: Icons.account_circle_outlined,
              color: LifeNestColors.vivelyPrimary,
              chips: const ['S007', 'Display name', 'Preferences'],
              primaryActionLabel: 'Finish profile',
            ),
            child: const _ProfileSetupPreview(),
          ),
        ],
      ),
    );
  }
}

class _ConsentPlaceholderSection extends StatelessWidget {
  const _ConsentPlaceholderSection();

  @override
  Widget build(BuildContext context) {
    final consentRoute = LifeNestUiRouteRegistry.resolve(
      '/settings/parent-guardian-consent',
    );

    return _Wave1Section(
      title: 'Parental Consent Placeholder',
      eyebrow: 'Parent review is optional',
      body:
          'The static account shell shows the consent destination without collecting parent, guardian, or youth-sensitive details.',
      child: _ResponsiveGrid(
        minTileWidth: 340,
        children: [
          _AccountSurfaceCard(
            data: const _AccountSurfaceData(
              title: 'Parental Consent Placeholder',
              routeLabel: '/settings/parent-guardian-consent',
              body:
                  'Parent or guardian review is optional. It does not lock NextGen, collect a young person\'s details, or record legal consent.',
              icon: Icons.family_restroom_outlined,
              color: LifeNestColors.nextGenPrimary,
              chips: ['Parent review', 'No youth data', 'Locked'],
              primaryActionLabel: 'View placeholder',
              locked: true,
              reviewGated: true,
            ),
            child: _ConsentGatePreview(route: consentRoute.route),
          ),
          const           LifeNestStatePanel.locked(
            title: 'Parent review is optional',
            body:
                'This shell does not collect guardian details or close NextGen. A signed-in member can save an optional review preference on their profile.',
            actionLabel: 'Review policy',
          ),
        ],
      ),
    );
  }
}

class _AccountStateGallerySection extends StatelessWidget {
  const _AccountStateGallerySection();

  @override
  Widget build(BuildContext context) {
    return _Wave1Section(
      title: 'Account State Gallery',
      eyebrow: 'Loading, error, offline, locked, review-gated',
      body:
          'Shared state primitives keep account feedback consistent while auth, verification, and policy contracts are still source-only.',
      child: _ResponsiveGrid(
        minTileWidth: 270,
        children: const [
          _LoadingAccountStatePreview(),
          LifeNestStatePanel.error(
            title: 'Sign-in error state',
            body:
                'Show retry-safe copy for invalid, expired, throttled, or unavailable auth without confirming whether an account exists.',
          ),
          LifeNestStatePanel.offline(
            title: 'Offline account state',
            body:
                'Cached launch and profile setup previews remain visible while sign-in, verification, and reset actions are paused.',
          ),
          LifeNestStatePanel.locked(
            title: 'Account locked',
            body:
                'Too many attempts, revoked sessions, or risk signals route to recovery and support without exposing sensitive details.',
            actionLabel: 'Start recovery',
          ),
          LifeNestStatePanel.locked(
            title: 'Review-gated placeholder',
            body:
                'NextGen and parent review stay available. Parent or guardian preferences are optional and do not close the district.',
            actionLabel: 'View gate',
          ),
        ],
      ),
    );
  }
}

class _AccountSurfaceCard extends StatelessWidget {
  final _AccountSurfaceData data;
  final Widget? child;

  const _AccountSurfaceCard({required this.data, this.child});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final borderColor = data.reviewGated
        ? data.color.withValues(alpha: 0.36)
        : null;

    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFFDFCFA),
      borderColor: borderColor,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 44,
            height: 44,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: data.locked ? LifeNestColors.charcoal3 : data.color,
              borderRadius: BorderRadius.circular(8),
            ),
            child: Icon(data.icon, color: Colors.white, size: 22),
          ),
          const SizedBox(height: 12),
          Text(
            data.title,
            style: theme.textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w900,
              color: theme.colorScheme.onSurface,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            data.routeLabel,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: theme.textTheme.labelMedium?.copyWith(
              color: data.color,
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 10),
          Text(
            data.body,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
              height: 1.35,
            ),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children: [
              for (final chip in data.chips)
                LifeNestStatusBadge(label: chip, color: data.color),
              if (data.reviewGated)
                const LifeNestStatusBadge(
                  label: 'Review-gated',
                  icon: Icons.verified_user_outlined,
                  color: LifeNestColors.nextGenPrimary,
                ),
              if (data.locked)
                const LifeNestStatusBadge(
                  label: 'Locked',
                  icon: Icons.lock_outline_rounded,
                  color: LifeNestColors.charcoal3,
                ),
            ],
          ),
          if (child != null) ...[const SizedBox(height: 14), child!],
          if (data.primaryActionLabel != null) ...[
            const SizedBox(height: 14),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                LifeNestButton(
                  label: data.primaryActionLabel!,
                  icon: data.locked
                      ? Icons.lock_outline_rounded
                      : Icons.arrow_forward_rounded,
                  onPressed: data.locked
                      ? null
                      : () {
                          ScaffoldMessenger.maybeOf(context)?.showSnackBar(
                            SnackBar(
                              content: Text('${data.primaryActionLabel} opens from the active onboarding flow.'),
                            ),
                          );
                        },
                ),
                if (data.secondaryActionLabel != null)
                  LifeNestButton(
                    label: data.secondaryActionLabel!,
                    icon: Icons.mail_outline_rounded,
                    tone: LifeNestButtonTone.quiet,
                    onPressed: () {
                      ScaffoldMessenger.maybeOf(context)?.showSnackBar(
                        SnackBar(
                          content: Text('${data.secondaryActionLabel} opens from the active onboarding flow.'),
                        ),
                      );
                    },
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _LaunchPreview extends StatelessWidget {
  const _LaunchPreview();

  @override
  Widget build(BuildContext context) {
    return const _PreviewStack(
      rows: [
        _PreviewLine(label: 'Version gate', value: 'Ready'),
        _PreviewLine(label: 'Auth bootstrap', value: 'Refresh pending'),
        _PreviewLine(label: 'Maintenance', value: 'Open'),
      ],
    );
  }
}

class _WelcomePreview extends StatelessWidget {
  const _WelcomePreview();

  @override
  Widget build(BuildContext context) {
    return const Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        _ChoicePill(label: 'Email'),
        _ChoicePill(label: 'Phone'),
        _ChoicePill(label: 'Deep-link resume'),
      ],
    );
  }
}

class _SignInPreview extends StatelessWidget {
  const _SignInPreview();

  @override
  Widget build(BuildContext context) {
    return const Column(
      children: [
        _InputPreview(label: 'Email', icon: Icons.alternate_email),
        SizedBox(height: 8),
        _InputPreview(label: 'Password', icon: Icons.password_outlined),
        SizedBox(height: 8),
        _InlineNotice(
          label: 'Daily access resumes with biometrics or PIN',
          icon: Icons.fingerprint,
        ),
      ],
    );
  }
}

class _SignUpIdentityPreview extends StatelessWidget {
  const _SignUpIdentityPreview();

  @override
  Widget build(BuildContext context) {
    return const Column(
      children: [
        _InputPreview(label: 'Email', icon: Icons.alternate_email),
        SizedBox(height: 8),
        _InputPreview(label: 'Phone number', icon: Icons.phone_outlined),
        SizedBox(height: 8),
        _InputPreview(label: 'Password', icon: Icons.password_outlined),
        SizedBox(height: 8),
        _InputPreview(label: '4-digit security PIN', icon: Icons.pin_outlined),
        SizedBox(height: 8),
        _InlineNotice(
          label: 'Two custom recovery questions, no mandatory OTP',
          icon: Icons.health_and_safety_outlined,
        ),
      ],
    );
  }
}

class _PasswordResetPreview extends StatelessWidget {
  const _PasswordResetPreview();

  @override
  Widget build(BuildContext context) {
    return const Column(
      children: [
        _InputPreview(label: 'Account email', icon: Icons.key),
        SizedBox(height: 8),
        _PreviewStack(
          rows: [
            _PreviewLine(label: 'Recovery answers', value: '2 required'),
            _PreviewLine(label: 'Security PIN', value: 'Required'),
            _PreviewLine(label: 'Old sessions', value: 'Revoked'),
          ],
        ),
      ],
    );
  }
}

class _AgeGatePreview extends StatelessWidget {
  const _AgeGatePreview();

  @override
  Widget build(BuildContext context) {
    return const Column(
      children: [
        _InputPreview(label: 'Date of birth', icon: Icons.calendar_month),
        SizedBox(height: 8),
        _InputPreview(label: 'Gender, optional', icon: Icons.person_outline),
        SizedBox(height: 8),
        _InlineNotice(
          label: 'Parent review is optional',
          icon: Icons.verified_user_outlined,
          tone: LifeNestColors.nextGenPrimary,
        ),
      ],
    );
  }
}

class _EmailVerificationPreview extends StatelessWidget {
  const _EmailVerificationPreview();

  @override
  Widget build(BuildContext context) {
    return const Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _CodeBoxRow(),
        SizedBox(height: 10),
        _PreviewStack(
          rows: [
            _PreviewLine(label: 'Signup blocker', value: 'No'),
            _PreviewLine(label: 'Trust upgrade', value: 'Optional'),
          ],
        ),
      ],
    );
  }
}

class _DistrictSelectionPreview extends StatelessWidget {
  final LifeNestDistrict selectedDistrict;

  const _DistrictSelectionPreview({required this.selectedDistrict});

  @override
  Widget build(BuildContext context) {
    final pickerRoute = LifeNestUiRouteRegistry.resolve('/districts/picker');
    final reviewLabels = pickerRoute.placeholder?.reviewGates
        .map((gate) => gate.label)
        .join(', ');

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final district in DistrictRegistry.districts)
              LifeNestDistrictChip(
                district: district,
                selected: district.token == selectedDistrict.token,
              ),
          ],
        ),
        const SizedBox(height: 12),
        _InlineNotice(
          label: 'District Picker is ${pickerRoute.route.effectiveStatus.name}',
          icon: Icons.route_outlined,
          tone: LifeNestColors.nextGenPrimary,
        ),
        if (reviewLabels != null) ...[
          const SizedBox(height: 8),
          _InlineNotice(
            label: 'Review gates: $reviewLabels',
            icon: Icons.lock_outline_rounded,
            tone: LifeNestColors.nextGenPrimary,
          ),
        ],
      ],
    );
  }
}

class _ProfileSetupPreview extends StatelessWidget {
  const _ProfileSetupPreview();

  @override
  Widget build(BuildContext context) {
    return const Column(
      children: [
        _AvatarSetupRow(),
        SizedBox(height: 10),
        _InputPreview(label: 'Display name', icon: Icons.badge_outlined),
        SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            _ChoicePill(label: 'LifeNest'),
            _ChoicePill(label: 'Rooms'),
            _ChoicePill(label: 'Notifications'),
          ],
        ),
      ],
    );
  }
}

class _ConsentGatePreview extends StatelessWidget {
  final LifeNestUiRoute route;

  const _ConsentGatePreview({required this.route});

  @override
  Widget build(BuildContext context) {
    final placeholder = route.placeholder;
    final gateLabels =
        placeholder?.reviewGates.map((gate) => gate.label).join(', ') ??
        'parent/guardian';

    return _PreviewStack(
      rows: [
        _PreviewLine(label: 'Route status', value: route.effectiveStatus.name),
        _PreviewLine(label: 'Gate labels', value: gateLabels),
        const _PreviewLine(label: 'Data capture', value: 'Disabled'),
      ],
    );
  }
}

class _LoadingAccountStatePreview extends StatelessWidget {
  const _LoadingAccountStatePreview();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const LifeNestStatusBadge(
            label: 'Loading state',
            icon: Icons.hourglass_empty_rounded,
          ),
          const SizedBox(height: 16),
          const LifeNestSkeletonBox(height: 18, width: 160),
          const SizedBox(height: 10),
          const LifeNestSkeletonBox(height: 14),
          const SizedBox(height: 8),
          const LifeNestSkeletonBox(height: 14, width: 220),
          const SizedBox(height: 14),
          const LifeNestButton(
            label: 'Creating account',
            icon: Icons.person_add_alt_1_outlined,
            loading: true,
            onPressed: null,
          ),
          const SizedBox(height: 12),
          Text(
            'Skeletons reserve space for auth, verification, district, and profile steps while work is pending.',
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }
}

class _PreviewStack extends StatelessWidget {
  final List<_PreviewLine> rows;

  const _PreviewStack({required this.rows});

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(12),
      backgroundColor: Colors.white.withValues(alpha: 0.72),
      child: Column(
        children: [
          for (var index = 0; index < rows.length; index += 1) ...[
            rows[index],
            if (index != rows.length - 1) const SizedBox(height: 8),
          ],
        ],
      ),
    );
  }
}

class _PreviewLine extends StatelessWidget {
  final String label;
  final String value;

  const _PreviewLine({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Row(
      children: [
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
        const SizedBox(width: 10),
        Flexible(
          child: Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.right,
            style: theme.textTheme.labelMedium?.copyWith(
              color: theme.colorScheme.onSurface,
              fontWeight: FontWeight.w900,
            ),
          ),
        ),
      ],
    );
  }
}

class _InputPreview extends StatelessWidget {
  final String label;
  final IconData icon;

  const _InputPreview({required this.label, required this.icon});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      constraints: const BoxConstraints(minHeight: 44),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.8),
        border: Border.all(color: theme.colorScheme.outlineVariant),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        children: [
          Icon(icon, size: 18, color: theme.colorScheme.onSurfaceVariant),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _InlineNotice extends StatelessWidget {
  final String label;
  final IconData icon;
  final Color tone;

  const _InlineNotice({
    required this.label,
    required this.icon,
    this.tone = LifeNestColors.herbalNestPrimary,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: tone.withValues(alpha: 0.1),
        border: Border.all(color: tone.withValues(alpha: 0.18)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        children: [
          Icon(icon, color: tone, size: 18),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              label,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurface,
                fontWeight: FontWeight.w800,
                height: 1.25,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ChoicePill extends StatelessWidget {
  final String label;

  const _ChoicePill({required this.label});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return DecoratedBox(
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.78),
        border: Border.all(color: theme.colorScheme.outlineVariant),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
        child: Text(
          label,
          style: theme.textTheme.labelMedium?.copyWith(
            color: theme.colorScheme.onSurface,
            fontWeight: FontWeight.w800,
          ),
        ),
      ),
    );
  }
}

class _CodeBoxRow extends StatelessWidget {
  const _CodeBoxRow();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Row(
      children: [
        for (var index = 0; index < 6; index += 1) ...[
          Expanded(
            child: AspectRatio(
              aspectRatio: 1,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.82),
                  border: Border.all(color: theme.colorScheme.outlineVariant),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Center(
                  child: Text(
                    index < 2 ? '${index + 4}' : '',
                    style: theme.textTheme.titleMedium?.copyWith(
                      color: theme.colorScheme.onSurface,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                ),
              ),
            ),
          ),
          if (index != 5) const SizedBox(width: 7),
        ],
      ],
    );
  }
}

class _AvatarSetupRow extends StatelessWidget {
  const _AvatarSetupRow();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Row(
      children: [
        Container(
          width: 54,
          height: 54,
          decoration: BoxDecoration(
            color: LifeNestColors.vivelyPrimary.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(8),
          ),
          child: const Icon(
            Icons.add_a_photo_outlined,
            color: LifeNestColors.vivelyPrimary,
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Text(
            'Avatar placeholder with upload limits and fallback initials.',
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
              height: 1.35,
            ),
          ),
        ),
      ],
    );
  }
}

class _Wave1Section extends StatelessWidget {
  final String title;
  final String eyebrow;
  final String body;
  final Widget child;

  const _Wave1Section({
    required this.title,
    required this.eyebrow,
    required this.body,
    required this.child,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          eyebrow,
          style: theme.textTheme.labelMedium?.copyWith(
            color: theme.colorScheme.primary,
            fontWeight: FontWeight.w900,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          title,
          style: theme.textTheme.titleLarge?.copyWith(
            fontWeight: FontWeight.w900,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          body,
          style: theme.textTheme.bodyMedium?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
            height: 1.35,
          ),
        ),
        const SizedBox(height: 14),
        child,
      ],
    );
  }
}

class _ResponsiveGrid extends StatelessWidget {
  final List<Widget> children;
  final double minTileWidth;

  const _ResponsiveGrid({required this.children, this.minTileWidth = 300});

  @override
  Widget build(BuildContext context) {
    const spacing = 12.0;

    return LayoutBuilder(
      builder: (context, constraints) {
        final maxWidth = constraints.maxWidth.isFinite
            ? constraints.maxWidth
            : minTileWidth;
        final columns = (maxWidth / minTileWidth).floor().clamp(1, 3);
        final tileWidth = (maxWidth - (spacing * (columns - 1))) / columns;

        return Wrap(
          spacing: spacing,
          runSpacing: spacing,
          children: [
            for (final child in children)
              SizedBox(width: tileWidth, child: child),
          ],
        );
      },
    );
  }
}

@immutable
class _AccountSurfaceData {
  final String title;
  final String routeLabel;
  final String body;
  final IconData icon;
  final Color color;
  final List<String> chips;
  final String? primaryActionLabel;
  final String? secondaryActionLabel;
  final bool locked;
  final bool reviewGated;

  const _AccountSurfaceData({
    required this.title,
    required this.routeLabel,
    required this.body,
    required this.icon,
    required this.color,
    required this.chips,
    this.primaryActionLabel,
    this.secondaryActionLabel,
    this.locked = false,
    this.reviewGated = false,
  });
}
