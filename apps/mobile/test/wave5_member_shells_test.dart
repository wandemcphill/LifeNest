import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_dispatcher.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_registry.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/providers/lifenest_providers.dart';
import 'package:lifenest_mobile/features/account/ui/account_route_screens.dart';
import 'package:lifenest_mobile/features/auth/data/auth_repository.dart';
import 'package:lifenest_mobile/features/auth/data/auth_session_controller.dart';
import 'package:lifenest_mobile/features/auth/ui/auth_route_screens.dart';
import 'package:lifenest_mobile/features/messages/ui/messages_inbox_screen.dart';
import 'package:lifenest_mobile/features/moderation/data/member_report_repository.dart';
import 'package:lifenest_mobile/features/moderation/ui/report_content_screen.dart';
import 'package:lifenest_mobile/features/profile/data/member_profile_repository.dart';
import 'package:lifenest_mobile/features/profile/data/profile_storage_repository.dart';
import 'package:lifenest_mobile/features/profile/ui/profile_setup_screen.dart';
import 'package:lifenest_mobile/features/settings/ui/privacy_consent_screen.dart';
import 'package:lifenest_mobile/features/verification/data/member_verification_repository.dart';
import 'package:lifenest_mobile/features/verification/ui/verification_submit_screen.dart';

void main() {
  test('member repositories are available from providers', () {
    final providers = LifeNestProviders.local();

    expect(
      providers.read(providers.authRepository),
      isA<LifeNestAuthRepository>(),
    );
    expect(
      providers.read(providers.profileStorageRepository),
      isA<ProfileStorageRepository>(),
    );
    expect(
      providers.read(providers.memberProfileRepository),
      isA<MemberProfileRepository>(),
    );
    expect(
      providers.read(providers.memberReportRepository),
      isA<MemberReportRepository>(),
    );
    expect(
      providers.read(providers.memberVerificationRepository),
      isA<MemberVerificationRepository>(),
    );
  });

  test(
    'routed member shells are concrete and stay off the preview surface',
    () {
      const screenIds = <String>[
        'S003',
        'S004',
        'S005',
        'S006',
        'S007',
        'S069',
        'S072',
        'S078',
        'S080',
      ];

      for (final screenId in screenIds) {
        final route = LifeNestUiRouteRegistry.findByScreenId(screenId);
        expect(route, isNotNull);
        expect(route!.effectiveStatus, LifeNestUiRouteStatus.scaffolded);
        expect(route.isReviewGated, isFalse);

        final surface = LifeNestRouteDispatcher.buildRoute(
          LifeNestUiRouteRegistry.resolve(route.path),
          routeLocation: route.path,
        );
        expect(surface, isA<LifeNestRoutedSurfaceFrame>());
      }
    },
  );

  testWidgets(
    'sign-in, create-account, and recovery call the auth repository',
    (tester) async {
      tester.view.physicalSize = const Size(800, 2400);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final auth = _FakeAuth();
      final store = MemoryLifeNestAuthSessionStore();

      await tester.pumpWidget(
        MaterialApp(
          home: SignInScreen(repository: auth, sessionStore: store),
        ),
      );
      await tester.enterText(
        find.byKey(const ValueKey('sign-in-email')),
        'ada@example.com',
      );
      await tester.enterText(
        find.byKey(const ValueKey('sign-in-password')),
        'secret-pass',
      );
      await tester.tap(find.byKey(const ValueKey('sign-in-submit')));
      await tester.pumpAndSettle();

      expect(auth.loginRequest?.email, 'ada@example.com');
      expect(find.text('Signed in'), findsOneWidget);
      expect(store.current?.user.fullName, 'Ada Member');
      expect(find.text('What do you want care to feel like?'), findsNothing);

      await tester.pumpWidget(
        MaterialApp(
          home: CreateAccountScreen(repository: auth, sessionStore: store),
        ),
      );
      await tester.enterText(
        find.byKey(const ValueKey('create-account-email')),
        'new@example.com',
      );
      await tester.enterText(
        find.byKey(const ValueKey('create-account-password')),
        'password1',
      );
      await tester.enterText(
        find.byKey(const ValueKey('create-account-phone')),
        '08001234567',
      );
      await tester.enterText(
        find.byKey(const ValueKey('create-account-pin')),
        '1234',
      );
      await tester.enterText(
        find.byKey(const ValueKey('create-account-answer')),
        'oak',
      );
      await tester.enterText(
        find.byKey(const ValueKey('create-account-second-question')),
        'First pet',
      );
      await tester.enterText(
        find.byKey(const ValueKey('create-account-second-answer')),
        'milo',
      );
      await tester.tap(find.byKey(const ValueKey('create-account-submit')));
      await tester.pumpAndSettle();

      expect(auth.registerRequest?.email, 'new@example.com');
      expect(auth.registerRequest?.recoveryQuestions, hasLength(2));
      expect(find.text('Account created'), findsOneWidget);

      await tester.pumpWidget(
        MaterialApp(
          home: PasswordRecoveryScreen(repository: auth, sessionStore: store),
        ),
      );
      await tester.enterText(
        find.byKey(const ValueKey('recovery-email')),
        'ada@example.com',
      );
      await tester.tap(find.byKey(const ValueKey('recovery-start')));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byKey(const ValueKey('recovery-answer-0')),
        'oak',
      );
      await tester.enterText(
        find.byKey(const ValueKey('recovery-pin')),
        '1234',
      );
      await tester.enterText(
        find.byKey(const ValueKey('recovery-password')),
        'password2',
      );
      await tester.tap(find.byKey(const ValueKey('recovery-complete')));
      await tester.pumpAndSettle();

      expect(auth.recoveryEmail, 'ada@example.com');
      expect(auth.recoveryComplete?.newPassword, 'password2');
      expect(find.text('Password updated'), findsOneWidget);
    },
  );

  testWidgets('verify contact shows unavailable when the code request fails', (
    tester,
  ) async {
    final auth = _FakeAuth()..failOtp = true;
    await tester.pumpWidget(
      MaterialApp(home: VerifyContactScreen(repository: auth)),
    );
    await tester.enterText(
      find.byKey(const ValueKey('verify-contact-email')),
      'ada@example.com',
    );
    await tester.tap(find.byKey(const ValueKey('verify-contact-request')));
    await tester.pumpAndSettle();

    expect(find.text('Contact verification unavailable'), findsOneWidget);
    expect(find.text('Contact code verified'), findsNothing);
  });

  testWidgets('profile setup saves a display name for a signed-in member', (
    tester,
  ) async {
    final profiles = _FakeProfiles();
    await tester.pumpWidget(
      MaterialApp(
        home: ProfileSetupScreen(profileRepository: profiles, userId: 'user-1'),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Profile setup needs a signed-in member.'), findsNothing);
    await tester.enterText(
      find.byKey(const ValueKey('profile-setup-name')),
      'Ada Member',
    );
    await tester.tap(find.byKey(const ValueKey('profile-setup-save')));
    await tester.pumpAndSettle();

    expect(profiles.savedName, 'Ada Member');
    expect(find.text('Profile saved'), findsOneWidget);
  });

  testWidgets('profile setup stays unavailable without a member id', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(home: ProfileSetupScreen(profileRepository: _FakeProfiles())),
    );

    expect(find.text('Profile setup unavailable'), findsOneWidget);
    expect(
      find.text('Profile setup needs a signed-in member.'),
      findsOneWidget,
    );
  });

  testWidgets('privacy settings save member safety consent only', (
    tester,
  ) async {
    final profiles = _FakeProfiles();
    await tester.pumpWidget(
      MaterialApp(
        home: PrivacyConsentScreen(
          profileRepository: profiles,
          userId: 'user-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.textContaining('parent or guardian consent'), findsOneWidget);
    expect(find.textContaining('does not open NextGen'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('member-safety-consent')));
    await tester.pumpAndSettle();

    expect(profiles.safetyConsentAccepted, isTrue);
    expect(
      find.text('Safety consent is recorded on this member profile.'),
      findsOneWidget,
    );
  });

  testWidgets('account settings links to privacy and messages', (tester) async {
    tester.view.physicalSize = const Size(800, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    String? opened;
    MaterialApp app() {
      return MaterialApp(
        key: UniqueKey(),
        home: const AccountSettingsScreen(),
        onGenerateRoute: (settings) {
          opened = settings.name;
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => const SizedBox.shrink(),
          );
        },
      );
    }

    await tester.pumpWidget(app());
    expect(find.text('Still gated'), findsNothing);
    expect(find.text('Messages'), findsOneWidget);
    await tester.tap(find.text('Privacy and consent'));
    await tester.pumpAndSettle();
    expect(opened, '/settings/privacy-consent');

    await tester.pumpWidget(app());
    await tester.pumpAndSettle();
    await tester.tap(find.text('Messages'));
    await tester.pumpAndSettle();
    expect(opened, '/messages');
  });

  testWidgets('member report shows unavailable when analyze fails', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: ReportContentScreen(repository: _FakeReports(fail: true)),
      ),
    );
    await tester.enterText(
      find.byKey(const ValueKey('report-details')),
      'A comment should be reviewed.',
    );
    await tester.tap(find.byKey(const ValueKey('report-submit')));
    await tester.pumpAndSettle();

    expect(find.text('Report unavailable'), findsOneWidget);
    expect(find.textContaining('mod-'), findsNothing);
  });

  testWidgets('member report lists a case id only when analyze creates one', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: ReportContentScreen(
          repository: _FakeReports(
            result: const MemberReportResult(
              caseCreated: true,
              caseId: 'mod-0007',
            ),
          ),
        ),
      ),
    );
    await tester.enterText(
      find.byKey(const ValueKey('report-details')),
      'A comment should be reviewed.',
    );
    await tester.tap(find.byKey(const ValueKey('report-submit')));
    await tester.pumpAndSettle();

    expect(find.textContaining('mod-0007'), findsOneWidget);
  });

  testWidgets('verification intake records a submitted request', (
    tester,
  ) async {
    final verification = _FakeVerification();
    await tester.pumpWidget(
      MaterialApp(
        home: VerificationSubmitScreen(
          repository: verification,
          subjectId: 'user-1',
        ),
      ),
    );

    expect(find.textContaining('gated'), findsNothing);
    expect(find.textContaining('NextGen'), findsNothing);
    await tester.enterText(
      find.byKey(const ValueKey('verification-note')),
      'Please review this member note.',
    );
    await tester.tap(find.byKey(const ValueKey('verification-submit')));
    await tester.pumpAndSettle();

    expect(verification.note, 'Please review this member note.');
    expect(verification.subjectId, 'user-1');
    expect(find.textContaining('verification-1 is submitted'), findsOneWidget);
    expect(
      find.textContaining('does not approve a credential'),
      findsOneWidget,
    );
  });

  testWidgets('messages inbox stays empty', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: MessagesInboxScreen()));

    expect(find.text('Messages unavailable'), findsOneWidget);
    expect(find.byType(ListTile), findsNothing);
    expect(find.text('Ada'), findsNothing);
  });

  testWidgets('unlocked care routes open concrete surfaces', (tester) async {
    final locations = <String>[
      '/districts/nextgen',
      '/districts/herbalnest',
      '/consultations',
      '/support/crisis',
    ];

    for (final location in locations) {
      await tester.pumpWidget(
        MaterialApp(
          key: ValueKey(location),
          initialRoute: location,
          onGenerateRoute:
              LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
                const LifeNestRouteDependencies(startSignedIn: true),
              ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('This route is unavailable.'), findsNothing);
      expect(find.text('Consent is not granted'), findsNothing);
    }
  });
}

LifeNestAuthSession _session() {
  return LifeNestAuthSession(
    accessToken: 'access',
    refreshToken: 'refresh',
    user: const LifeNestAuthUser(
      id: 'user-1',
      email: 'ada@example.com',
      fullName: 'Ada Member',
      role: 'user',
      verified: false,
      trustState: 'continuity_active',
      continuityScore: 0,
    ),
    session: const LifeNestRefreshSession(
      id: 'session-1',
      userId: 'user-1',
      expiresAt: '2026-12-31T00:00:00.000Z',
      active: true,
    ),
  );
}

class _FakeAuth extends LifeNestAuthRepository {
  _FakeAuth() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  LifeNestLoginRequest? loginRequest;
  LifeNestRegisterRequest? registerRequest;
  String? recoveryEmail;
  LifeNestRecoveryCompleteRequest? recoveryComplete;
  bool failOtp = false;

  @override
  Future<LifeNestAuthSession> login(LifeNestLoginRequest request) async {
    loginRequest = request;
    return _session();
  }

  @override
  Future<LifeNestAuthSession> register(LifeNestRegisterRequest request) async {
    registerRequest = request;
    return _session();
  }

  @override
  Future<LifeNestRecoveryChallenge> startRecovery(String email) async {
    recoveryEmail = email;
    return LifeNestRecoveryChallenge(
      email: email,
      expiresAt: '2026-12-05T12:00:00.000Z',
      questions: const [
        LifeNestRecoveryQuestionPrompt(id: 'q1', question: 'First school'),
      ],
    );
  }

  @override
  Future<LifeNestAuthSession> completeRecovery(
    LifeNestRecoveryCompleteRequest request,
  ) async {
    recoveryComplete = request;
    return _session();
  }

  @override
  Future<LifeNestOtpChallenge> requestOtp({
    required String email,
    String purpose = 'verify_contact',
  }) async {
    if (failOtp) {
      throw StateError('otp down');
    }
    return LifeNestOtpChallenge(
      email: email,
      purpose: purpose,
      expiresAt: '2026-12-05T12:00:00.000Z',
      optional: true,
    );
  }
}

class _FakeProfiles extends MemberProfileRepository {
  _FakeProfiles()
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  String? savedName;
  bool safetyConsentAccepted = false;

  @override
  Future<MemberProfile> getProfile(String userId) async {
    return MemberProfile(
      id: userId,
      displayName: 'Ada',
      safetyConsentAccepted: safetyConsentAccepted,
    );
  }

  @override
  Future<MemberProfile> updateProfile(
    String userId, {
    String? displayName,
    String? bio,
    bool? safetyConsentAccepted,
    bool? parentGuardianReviewRequested,
  }) async {
    savedName = displayName ?? savedName;
    if (safetyConsentAccepted != null) {
      this.safetyConsentAccepted = safetyConsentAccepted;
    }
    return MemberProfile(
      id: userId,
      displayName: displayName ?? 'Ada',
      bio: bio,
      safetyConsentAccepted: this.safetyConsentAccepted,
    );
  }
}

class _FakeReports extends MemberReportRepository {
  _FakeReports({this.fail = false, this.result})
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final bool fail;
  final MemberReportResult? result;

  @override
  Future<MemberReportResult> submit({
    required String details,
    String? target,
  }) async {
    if (fail) {
      throw StateError('analyze down');
    }
    return result ?? const MemberReportResult(caseCreated: false);
  }
}

class _FakeVerification extends MemberVerificationRepository {
  _FakeVerification()
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  String? note;
  String? subjectId;

  @override
  Future<MemberVerificationIntake> submitIntake({
    required String note,
    String? subjectId,
  }) async {
    this.note = note;
    this.subjectId = subjectId;
    return const MemberVerificationIntake(
      id: 'verification-1',
      status: 'submitted',
      subjectType: 'creator',
    );
  }
}

