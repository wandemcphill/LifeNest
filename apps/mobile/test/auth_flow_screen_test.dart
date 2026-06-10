import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/auth/auth.dart';

void main() {
  testWidgets('sign in screen submits credentials and stores a session', (
    tester,
  ) async {
    final store = MemoryLifeNestAuthSessionStore();
    final repository = _FakeAuthRepository();
    final controller = LifeNestAuthSessionController(
      repository: repository,
      sessionStore: store,
    );

    await tester.pumpWidget(
      MaterialApp(
        home: LifeNestAuthFlowScreen(
          mode: LifeNestAuthFlowMode.signIn,
          controller: controller,
        ),
      ),
    );

    await tester.enterText(find.widgetWithText(TextFormField, 'Email'), 'user@lifenest.app');
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Password'),
      'secret-password',
    );
    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pumpAndSettle();

    expect(repository.lastLoginRequest, isNotNull);
    expect(repository.lastLoginRequest?.email, 'user@lifenest.app');
    expect(find.textContaining('Signed in as'), findsOneWidget);

    final session = await store.read();
    expect(session, isNotNull);
    expect(session?.user.email, 'user@lifenest.app');
  });

  testWidgets('create account screen submits the registration form', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1200, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final store = MemoryLifeNestAuthSessionStore();
    final repository = _FakeAuthRepository();
    final controller = LifeNestAuthSessionController(
      repository: repository,
      sessionStore: store,
    );

    await tester.pumpWidget(
      MaterialApp(
        home: LifeNestAuthFlowScreen(
          mode: LifeNestAuthFlowMode.createAccount,
          controller: controller,
        ),
      ),
    );

    await tester.enterText(
      find.widgetWithText(TextFormField, 'Full name'),
      'New Patient',
    );
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Email'),
      'new@lifenest.app',
    );
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Phone number'),
      '+2348111111111',
    );
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Password'),
      'create-password',
    );
    await tester.enterText(find.widgetWithText(TextFormField, 'Security PIN'), '4321');
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Question 1'),
      'Birth district',
    );
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Answer 1'),
      'Vively',
    );
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Question 2'),
      'Favorite care routine',
    );
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Answer 2'),
      'Breathing',
    );
    await tester.tap(find.widgetWithText(FilledButton, 'Create account'));
    await tester.pumpAndSettle();

    expect(repository.lastRegisterRequest, isNotNull);
    expect(repository.lastRegisterRequest?.email, 'new@lifenest.app');
    expect(find.textContaining('Account created for'), findsOneWidget);

    final session = await store.read();
    expect(session, isNotNull);
    expect(session?.user.fullName, 'New Patient');
  });

  testWidgets('auth flows notify when a session is established', (
    tester,
  ) async {
    final store = MemoryLifeNestAuthSessionStore();
    final repository = _FakeAuthRepository();
    final controller = LifeNestAuthSessionController(
      repository: repository,
      sessionStore: store,
    );
    var authenticated = false;

    await tester.pumpWidget(
      MaterialApp(
        home: LifeNestAuthFlowScreen(
          mode: LifeNestAuthFlowMode.signIn,
          controller: controller,
          onAuthenticated: (_) => authenticated = true,
        ),
      ),
    );

    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pumpAndSettle();

    expect(authenticated, isTrue);
  });
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient() : super(baseUri: Uri.parse('http://localhost/api'));
}

class _FakeAuthRepository extends LifeNestAuthRepository {
  _FakeAuthRepository() : super(_FakeApiClient());

  LifeNestLoginRequest? lastLoginRequest;
  LifeNestRegisterRequest? lastRegisterRequest;

  @override
  Future<LifeNestAuthSession> login(LifeNestLoginRequest request) async {
    lastLoginRequest = request;
    return _session(email: request.email, fullName: 'Signed In User');
  }

  @override
  Future<LifeNestAuthSession> register(LifeNestRegisterRequest request) async {
    lastRegisterRequest = request;
    return _session(email: request.email, fullName: request.fullName ?? 'New User');
  }

  LifeNestAuthSession _session({
    required String email,
    required String fullName,
  }) {
    return LifeNestAuthSession(
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      user: LifeNestAuthUser(
        id: 'user-1',
        email: email,
        fullName: fullName,
        role: 'patient',
        verified: true,
        trustState: 'continuity_active',
        continuityScore: 92,
      ),
      session: LifeNestRefreshSession(
        id: 'session-1',
        userId: 'user-1',
        expiresAt: '2026-06-10T12:00:00.000Z',
        active: true,
        trusted: true,
        biometricEnabled: false,
        suspiciousScore: 0,
      ),
      nextActions: const <String>['continue'],
    );
  }
}
