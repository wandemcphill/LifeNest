import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_registry.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/admin/ui/admin_dashboard.dart';
import 'package:lifenest_mobile/features/auth/ui/auth_welcome.dart';
import 'package:lifenest_mobile/features/care/data/crisis_support_repository.dart';
import 'package:lifenest_mobile/features/care/ui/crisis_support_screen.dart';
import 'package:lifenest_mobile/features/launch/ui/splash_launch.dart';
import 'package:lifenest_mobile/features/moderation/data/moderation_case_repository.dart';
import 'package:lifenest_mobile/features/moderation/ui/moderation_case_detail.dart';
import 'package:lifenest_mobile/features/navigation/ui/deep_link_fallback.dart';
import 'package:lifenest_mobile/features/shells/shell_route_paths.dart';
import 'package:lifenest_mobile/features/support/ui/support_moderator_queue.dart';
import 'package:lifenest_mobile/features/verification/data/verification_appeal_repository.dart';
import 'package:lifenest_mobile/features/verification/ui/verification_appeal.dart';

void main() {
  test('registry auth paths stay on the welcome and launch shells', () {
    expect(ShellRoutes.path(ShellRoutes.welcome), '/auth/welcome');
    expect(ShellRoutes.path(ShellRoutes.signIn), '/auth/sign-in');
    expect(ShellRoutes.path(ShellRoutes.createAccount), '/auth/create-account');
    expect(ShellRoutes.path(ShellRoutes.verifyContact), '/auth/verify-contact');
    expect(
      ShellRoutes.path(ShellRoutes.passwordRecovery),
      '/auth/password-recovery',
    );
    expect(ShellRoutes.path(ShellRoutes.home), '/home');
    expect(ShellRoutes.path(ShellRoutes.search), '/search');
    expect(ShellRoutes.path(ShellRoutes.crisisSupport), '/support/crisis');
    expect(ShellRoutes.path(ShellRoutes.moderatorQueue), '/support/moderation');
    expect(
      ShellRoutes.path(
        ShellRoutes.moderationCase,
        parameters: {'caseId': 'c 1'},
      ),
      '/moderation/cases/c%201',
    );
    expect(
      ShellRoutes.path(
        ShellRoutes.verificationAppeal,
        parameters: {'appealId': ''},
      ),
      isNull,
    );
  });

  test('crisis catalog lists Nigeria emergency, SURPIN, and MANI lines', () {
    final names = CrisisSupportRepository.destinations
        .map((item) => item.name)
        .join(' ');
    expect(names, contains('112'));
    expect(names, contains('199'));
    expect(names, contains('SURPIN'));
    expect(names, contains('MANI'));
    final mani = CrisisSupportRepository.destinations.firstWhere(
      (item) => item.id == 'mani',
    );
    expect(mani.actions.single.target, 'https://mentallyaware.org');
    expect(
      CrisisSupportRepository.destinations
          .expand((item) => item.actions)
          .map((action) => action.target),
      containsAll(<String>['tel:112', 'tel:199', 'tel:09080217554']),
    );
  });

  test('crisis flag uses danger triage before moderation analyze', () async {
    final client = _ScriptedApi({
      LifeNestApiEndpoints.aiTriageDanger: () => {
        'emergencyDetected': true,
        'escalationRequired': true,
        'recommendedAction': 'emergency_care',
      },
    });
    final repository = CrisisSupportRepository(client: client);

    final result = await repository.escalate(note: 'chest pain');

    expect(client.posts, [LifeNestApiEndpoints.aiTriageDanger]);
    expect(result.channel, CrisisEscalationChannel.triage);
    expect(result.emergencyDetected, isTrue);
    expect(result.summary, contains('112'));
    expect(repository.localLog, isEmpty);
  });

  test('crisis flag falls through to moderation, then a Nest rejection', () async {
    final moderation = _ScriptedApi({
      LifeNestApiEndpoints.aiTriageDanger: () => throw StateError('down'),
      LifeNestApiEndpoints.moderationAnalyze: () => {
        'caseCreated': true,
        'escalationRequired': true,
        'case': {'id': 'case-9'},
      },
    });
    final moderated = await CrisisSupportRepository(
      client: moderation,
    ).escalate(note: 'need a person');
    expect(moderation.posts, [
      LifeNestApiEndpoints.aiTriageDanger,
      LifeNestApiEndpoints.moderationAnalyze,
    ]);
    expect(moderated.channel, CrisisEscalationChannel.moderation);
    expect(moderated.caseId, 'case-9');

    final bothDown = _ScriptedApi({
      LifeNestApiEndpoints.aiTriageDanger: () => throw StateError('down'),
      LifeNestApiEndpoints.moderationAnalyze: () => throw StateError('down'),
    });
    final repository = CrisisSupportRepository(client: bothDown);
    final rejected = await repository.escalate(note: 'keep this here');
    expect(rejected.channel, CrisisEscalationChannel.rejected);
    expect(rejected.summary, contains('not saved'));
    expect(rejected.summary.toLowerCase(), isNot(contains('saved on this device')));
    expect(repository.localLog, isEmpty);
  });

  testWidgets('dial asks the device to open the telephone link', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final opened = <String>[];
    await tester.pumpWidget(
      MaterialApp(
        home: CrisisSupportScreen(
          openLink: (uri) async {
            opened.add(uri.toString());
            return true;
          },
        ),
      ),
    );

    expect(find.text('SURPIN'), findsOneWidget);
    expect(find.text('Open MANI'), findsOneWidget);
    await tester.tap(
      find.byKey(const ValueKey('crisis-emergency-112-Dial 112')),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));

    expect(opened, ['tel:112']);
    expect(
      find.textContaining('This device was asked to open tel:112'),
      findsOneWidget,
    );
    expect(find.textContaining('does not place the call'), findsOneWidget);
  });

  testWidgets('a failed dial does not look like a placed call', (tester) async {
    tester.view.physicalSize = const Size(800, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        home: CrisisSupportScreen(openLink: (_) async => false),
      ),
    );
    await tester.tap(
      find.byKey(const ValueKey('crisis-emergency-112-Dial 112')),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));

    expect(find.textContaining('Could not open tel:112'), findsOneWidget);
    expect(find.textContaining('did not place the call'), findsOneWidget);
  });

  testWidgets('welcome and splash open registered auth paths', (tester) async {
    expect(
      await _opened(tester, const AuthWelcomeScreen(), 'auth-welcome-sign-in'),
      '/auth/sign-in',
    );
    expect(
      await _opened(tester, const AuthWelcomeScreen(), 'auth-welcome-create'),
      '/auth/create-account',
    );
    expect(
      await _opened(tester, const AuthWelcomeScreen(), 'auth-welcome-verify'),
      '/auth/verify-contact',
    );
    expect(
      await _opened(tester, const AuthWelcomeScreen(), 'auth-welcome-recovery'),
      '/auth/password-recovery',
    );
    expect(
      await _opened(tester, const SplashLaunchScreen(), 'splash-welcome'),
      '/auth/welcome',
    );
    expect(
      await _opened(tester, const SplashLaunchScreen(), 'splash-sign-in'),
      '/auth/sign-in',
    );
    expect(
      await _opened(tester, const SplashLaunchScreen(), 'splash-home'),
      '/home',
    );
  });

  testWidgets('deep link fallback explains the miss and offers sign in', (
    tester,
  ) async {
    final route = LifeNestUiRouteRegistry.routes.firstWhere(
      (item) => item.screenId == LifeNestUiRouteRegistry.fallbackScreenId,
    );
    final screen = DeepLinkFallbackScreen(
      fallback: LifeNestDeepLinkFallback(
        attemptedLocation: '/missing',
        reason: LifeNestDeepLinkFallbackReason.unknownRoute,
        route: route,
      ),
    );
    await tester.pumpWidget(MaterialApp(home: screen));
    expect(find.textContaining('not registered'), findsOneWidget);
    expect(find.text('/missing'), findsOneWidget);

    expect(await _opened(tester, screen, 'deep-link-sign-in'), '/auth/sign-in');
  });

  testWidgets('empty appeal and case ids stay closed', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(home: VerificationAppealScreen()),
    );
    expect(find.text('This appeal needs an id.'), findsOneWidget);
    expect(find.byKey(const ValueKey('appeal-submit')), findsNothing);

    await tester.pumpWidget(
      const MaterialApp(home: ModerationCaseDetailScreen()),
    );
    expect(find.text('This case needs an id.'), findsOneWidget);
  });

  testWidgets('queue and admin stay on paper when data is absent', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(home: SupportModeratorQueueScreen()),
    );
    expect(
      find.text('The moderator queue could not be loaded.'),
      findsOneWidget,
    );

    expect(
      await _opened(tester, const AdminDashboardScreen(), 'admin-queue'),
      '/support/moderation',
    );
  });

  test(
    'moderation queue reads cases and appeal follow-up posts a request',
    () async {
      final client = _ScriptedApi(
        {},
        gets: {
          LifeNestApiEndpoints.moderationCases: () => [
            {
              'id': 'case-1',
              'type': 'support_group_safety',
              'status': 'open',
              'severity': 'high',
              'escalationStatus': 'moderator_review',
              'escalationRequired': true,
              'safeResponseRequired': true,
              'content': 'hidden body',
              'history': [
                {'status': 'open'},
              ],
            },
          ],
          LifeNestApiEndpoints.verificationMine: () => [
            {'id': 'appeal-1', 'status': 'rejected', 'subjectType': 'creator'},
          ],
        },
      );
      final cases = await ModerationCaseRepository(client).list();
      expect(cases.single.id, 'case-1');
      expect(cases.single.history, ['open']);

      final appeals = VerificationAppealRepository(client);
      final found = await appeals.findMine('appeal-1');
      expect(found?.status, 'rejected');
      client.postBodies[LifeNestApiEndpoints.verificationRequests] = () => {
        'id': 'appeal-2',
        'status': 'submitted',
        'subjectType': 'creator',
      };
      final created = await appeals.submitFollowUp(
        appealId: 'appeal-1',
        note: 'Please look again',
        subjectType: 'professional',
        credentialType: 'professional_license',
      );
      expect(created.id, 'appeal-2');
      expect(client.lastPostPath, LifeNestApiEndpoints.verificationRequests);
      final body = client.lastPostBody as Map<String, Object?>;
      expect(body['subjectType'], 'professional');
      expect(body['credentialType'], 'professional_license');
      expect(body['evidence'], {
        'note': 'Please look again',
        'appealFor': 'appeal-1',
      });
      expect(
        appeals.submitFollowUp(
          appealId: 'appeal-1',
          note: 'Please look again',
          subjectType: 'professional',
          credentialType: ' ',
        ),
        throwsStateError,
      );
    },
  );
}

Future<String> _opened(WidgetTester tester, Widget home, String key) async {
  String? opened;
  await tester.pumpWidget(const SizedBox.shrink());
  await tester.pumpWidget(
    MaterialApp(
      onGenerateRoute: (settings) {
        opened = settings.name;
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (_) => const SizedBox.shrink(),
        );
      },
      home: home,
    ),
  );
  await tester.pumpAndSettle();
  final finder = find.byKey(ValueKey<String>(key));
  await tester.ensureVisible(finder);
  await tester.tap(finder);
  await tester.pumpAndSettle();
  return opened ?? '';
}

class _ScriptedApi extends ApiClient {
  _ScriptedApi(this.postBodies, {this.gets = const {}})
    : super(baseUri: Uri.parse('http://localhost/api'));

  final Map<String, Object? Function()> postBodies;
  final Map<String, Object? Function()> gets;
  final posts = <String>[];
  String? lastPostPath;
  Object? lastPostBody;

  @override
  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    posts.add(path);
    lastPostPath = path;
    lastPostBody = body;
    final next = postBodies[path];
    if (next == null) {
      throw StateError('unscripted $path');
    }
    return _response(path, next());
  }

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    final next = gets[path];
    if (next == null) {
      throw StateError('unscripted $path');
    }
    return _response(path, next());
  }

  ApiResponse _response(String path, Object? body) {
    return ApiResponse(
      uri: Uri.parse('http://localhost/api$path'),
      statusCode: 200,
      headers: const <String, List<String>>{},
      body: body,
      rawBody: '',
    );
  }
}
