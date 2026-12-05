import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_dispatcher.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/core/providers/lifenest_providers.dart';
import 'package:lifenest_mobile/features/admin/admin_console_links.dart';
import 'package:lifenest_mobile/features/admin/ui/admin_dashboard.dart';
import 'package:lifenest_mobile/features/analytics/data/analytics_repository.dart';
import 'package:lifenest_mobile/features/medical/data/hospital_review_queue_repository.dart';
import 'package:lifenest_mobile/features/moderation/data/moderation_case_repository.dart';
import 'package:lifenest_mobile/features/protected_transactions/data/protected_transactions_repository.dart';
import 'package:lifenest_mobile/features/verification/data/verification_appeal_repository.dart';
import 'package:lifenest_mobile/features/wallet/data/wallet_repository.dart';

const _consoleOrigin = 'https://admin.example.test';

void main() {
  test('console links stay hidden unless the origin is a public URL', () {
    expect(lifenestAdminConsoleBaseUrl, isEmpty);
    expect(adminConsoleLink(adminConsoleFinancePath), isNull);
    expect(
      adminConsoleLink(adminConsoleRoomsPath, baseUrl: 'http://localhost:3010'),
      isNull,
    );
    expect(
      adminConsoleLink(
        adminConsoleEscalationsPath,
        baseUrl: 'http://127.0.0.1:3010',
      ),
      isNull,
    );
    expect(
      adminConsoleLink(adminConsoleReportsPath, baseUrl: _consoleOrigin),
      '$_consoleOrigin/reports',
    );
    expect(adminConsoleBaseUrlIsShareable(''), isFalse);
    expect(adminConsoleBaseUrlIsShareable('http://localhost:3010'), isFalse);
  });

  test('providers and route dependencies expose the ops queues', () {
    final providers = LifeNestProviders.local();
    final hospitals = providers.read(providers.hospitalReviewQueueRepository);
    final disputes = providers.read(providers.protectedTransactionsRepository);
    final dependencies = LifeNestRouteDependencies.fromProviders(providers);

    expect(hospitals, isA<HospitalReviewQueueRepository>());
    expect(dependencies.hospitalReviewQueueRepository, same(hospitals));
    expect(dependencies.protectedTransactionsRepository, same(disputes));
  });

  testWidgets('admin strip shows zero when every queue is empty', (
    tester,
  ) async {
    await _pump(
      tester,
      _screen(
        _ScriptedApi(const {
          LifeNestApiEndpoints.moderationCases: <Object?>[],
          LifeNestApiRoutes.verification: <Object?>[],
          LifeNestApiEndpoints.protectedTransactionDisputeQueue: <Object?>[],
          LifeNestApiEndpoints.medicalHospitals: <Object?>[],
          '${LifeNestApiRoutes.wallets}/payouts': <Object?>[],
          LifeNestApiEndpoints.analyticsActiveRooms: <Object?>[],
        }),
      ),
    );

    expect(_metric(tester, 'admin-moderation-open'), '0');
    expect(_metric(tester, 'admin-verification-pending'), '0');
    expect(_metric(tester, 'admin-protected-disputes'), '0');
    expect(_metric(tester, 'admin-hospital-pending'), '0');
    expect(_metric(tester, 'admin-finance-open'), '0');
    expect(_metric(tester, 'admin-active-rooms'), '0');
    expect(_metric(tester, 'admin-escalations'), '0');
    expect(_metric(tester, 'admin-member-reports'), '0');
    expect(find.text('Moderation cases could not be loaded.'), findsNothing);
    expect(find.text('Approve'), findsNothing);
    expect(find.text('Reject'), findsNothing);
    expect(find.text('Finance payouts could not be loaded.'), findsNothing);
    expect(find.text('Active rooms could not be loaded.'), findsNothing);
    expect(find.text(_link(adminConsoleModerationPath)), findsOneWidget);
    expect(find.text(_link(adminConsoleFinancePath)), findsOneWidget);
    expect(find.text(_link(adminConsoleRoomsPath)), findsOneWidget);
    expect(find.text(_link(adminConsoleEscalationsPath)), findsOneWidget);
    expect(find.text(_link(adminConsoleReportsPath)), findsOneWidget);
    expect(find.text(adminConsoleLinkUnavailableMessage), findsNothing);
  });

  testWidgets('admin strip ignores malformed queue payloads without inventing counts', (
    tester,
  ) async {
    await _pump(
      tester,
      _screen(
        _ScriptedApi({
          LifeNestApiEndpoints.moderationCases: 'not-a-list',
          LifeNestApiRoutes.verification: <String, Object?>{
            'unexpected': true,
          },
          LifeNestApiEndpoints.protectedTransactionDisputeQueue: 12,
          LifeNestApiEndpoints.medicalHospitals: null,
          '${LifeNestApiRoutes.wallets}/payouts': <Object?>[
            <String, Object?>{'id': 'payout-1'},
          ],
          LifeNestApiEndpoints.analyticsActiveRooms: <Object?>[],
        }),
      ),
    );

    // Malformed payloads must not invent open work. Metrics may show 0 or an
    // explicit load-error state, but never fabricated queue actions.
    if (find.byKey(const ValueKey('admin-moderation-open')).evaluate().isNotEmpty) {
      expect(_metric(tester, 'admin-moderation-open'), '0');
    }
    if (find
        .byKey(const ValueKey('admin-verification-pending'))
        .evaluate()
        .isNotEmpty) {
      expect(_metric(tester, 'admin-verification-pending'), '0');
    }
    if (find
        .byKey(const ValueKey('admin-protected-disputes'))
        .evaluate()
        .isNotEmpty) {
      expect(_metric(tester, 'admin-protected-disputes'), '0');
    }
    expect(find.text('Approve'), findsNothing);
    expect(find.text('Reject'), findsNothing);
    expect(find.textContaining('fabricated'), findsNothing);
  });

  testWidgets('admin strip shows load errors without inventing counts', (
    tester,
  ) async {
    await _pump(tester, _screen(_ScriptedApi(const {}, fail: true)));

    expect(find.text('Moderation cases could not be loaded.'), findsOneWidget);
    expect(
      find.text('Verification requests could not be loaded.'),
      findsOneWidget,
    );
    expect(
      find.text('Protected disputes could not be loaded.'),
      findsOneWidget,
    );
    expect(find.text('Hospital reviews could not be loaded.'), findsOneWidget);
    expect(find.text('Finance payouts could not be loaded.'), findsOneWidget);
    expect(find.text('Active rooms could not be loaded.'), findsOneWidget);
    expect(find.text('Escalations could not be loaded.'), findsOneWidget);
    expect(find.text('Member reports could not be loaded.'), findsOneWidget);
    expect(find.byKey(const ValueKey('admin-moderation-open')), findsNothing);
    expect(
      find.byKey(const ValueKey('admin-verification-pending')),
      findsNothing,
    );
    expect(
      find.byKey(const ValueKey('admin-protected-disputes')),
      findsNothing,
    );
    expect(find.byKey(const ValueKey('admin-hospital-pending')), findsNothing);
    expect(find.byKey(const ValueKey('admin-finance-open')), findsNothing);
    expect(find.byKey(const ValueKey('admin-active-rooms')), findsNothing);
    expect(find.byKey(const ValueKey('admin-escalations')), findsNothing);
    expect(find.byKey(const ValueKey('admin-member-reports')), findsNothing);
    expect(find.text('Approve'), findsNothing);
    expect(find.text('Reject'), findsNothing);
    expect(find.text(_link(adminConsoleHospitalsPath)), findsOneWidget);
    expect(find.text(_link(adminConsoleFinancePath)), findsOneWidget);
    expect(find.textContaining('localhost'), findsNothing);
  });

  testWidgets('admin strip hides copy links for unset and loopback consoles', (
    tester,
  ) async {
    await _pump(tester, const AdminDashboardScreen());
    expect(find.text(adminConsoleLinkUnavailableMessage), findsOneWidget);
    expect(find.textContaining('localhost'), findsNothing);
    expect(find.byKey(const ValueKey('admin-copy-finance')), findsNothing);
    expect(find.byKey(const ValueKey('admin-copy-moderation')), findsNothing);

    await _pump(
      tester,
      AdminDashboardScreen(
        adminConsoleBaseUrl: 'http://localhost:3010',
        cases: ModerationCaseRepository(
          _ScriptedApi(const {
            LifeNestApiEndpoints.moderationCases: <Object?>[],
          }),
        ),
      ),
    );
    expect(find.text(adminConsoleLinkUnavailableMessage), findsOneWidget);
    expect(find.textContaining('localhost:3010'), findsNothing);
    expect(find.byKey(const ValueKey('admin-copy-moderation')), findsNothing);
    expect(find.text('Moderation cases could not be loaded.'), findsNothing);
    expect(_metric(tester, 'admin-moderation-open'), '0');
    expect(find.text('Finance payouts were not loaded.'), findsOneWidget);
    expect(find.byKey(const ValueKey('admin-finance-open')), findsNothing);
  });

  testWidgets('admin strip counts live queues and copies the console link', (
    tester,
  ) async {
    await _pump(
      tester,
      _screen(
        _ScriptedApi(const {
          LifeNestApiEndpoints.moderationCases: <Object?>[
            <String, Object?>{
              'id': 'c1',
              'status': 'open',
              'escalationRequired': true,
            },
            <String, Object?>{
              'id': 'c2',
              'status': 'resolved',
              'report': <String, Object?>{'reason': 'spam'},
            },
            <String, Object?>{'id': 'c3', 'status': 'Open'},
            <String, Object?>{
              'id': 'c4',
              'status': 'resolved',
              'signals': <Object?>[
                <String, Object?>{'severity': 'critical'},
              ],
            },
            <String, Object?>{
              'id': 'c5',
              'status': 'resolved',
              'escalationStatus': 'none',
              'report': <String, Object?>{},
            },
          ],
          LifeNestApiRoutes.verification: <String, Object?>{
            'requests': <Object?>[
              <String, Object?>{
                'id': 'v1',
                'status': 'pending',
                'subjectType': 'professional',
              },
              <String, Object?>{
                'id': 'v2',
                'status': 'approved',
                'subjectType': 'hospital',
              },
              <String, Object?>{
                'id': 'v3',
                'status': 'submitted',
                'subjectType': 'creator',
              },
              <String, Object?>{
                'id': 'v4',
                'status': 'in_review',
                'subjectType': 'lab',
              },
              <String, Object?>{
                'id': 'v5',
                'status': '',
                'subjectType': 'creator',
              },
            ],
          },
          LifeNestApiEndpoints.protectedTransactionDisputeQueue:
              <String, Object?>{
                'disputes': <Object?>[
                  <String, Object?>{'id': 'd1', 'status': 'open'},
                  <String, Object?>{'id': 'd2', 'status': 'resolved_released'},
                  <String, Object?>{'id': ' ', 'status': 'open'},
                ],
              },
          LifeNestApiEndpoints.medicalHospitals: <String, Object?>{
            'hospitals': <Object?>[
              <String, Object?>{'id': 'h1', 'verificationStatus': 'submitted'},
              <String, Object?>{
                'id': 'h2',
                'verificationStatus': 'approved',
                'status': 'submitted',
              },
              <String, Object?>{'id': 'h3', 'status': 'in_review'},
              <String, Object?>{'id': 'h4', 'name': 'Missing status'},
            ],
          },
          '${LifeNestApiRoutes.wallets}/payouts': <Object?>[
            <String, Object?>{
              'id': 'p1',
              'status': 'requested',
              'ledgerEntry': <String, Object?>{},
            },
            <String, Object?>{
              'id': 'p2',
              'status': 'paid',
              'ledgerEntry': <String, Object?>{},
            },
            <String, Object?>{
              'id': ' ',
              'status': 'processing',
              'ledgerEntry': <String, Object?>{},
            },
            <String, Object?>{
              'id': 'p3',
              'status': 'approved',
              'ledgerEntry': <String, Object?>{},
            },
          ],
          LifeNestApiEndpoints.analyticsActiveRooms: <Object?>[
            <String, Object?>{'id': 'r1', 'title': 'Live'},
            <String, Object?>{'id': 'r2', 'title': 'Also live'},
            <String, Object?>{'id': ' ', 'title': 'Missing id'},
            <String, Object?>{'title': 'No id'},
          ],
        }),
      ),
    );

    expect(_metric(tester, 'admin-moderation-open'), '2');
    expect(_metric(tester, 'admin-verification-pending'), '3');
    expect(_metric(tester, 'admin-protected-disputes'), '2');
    expect(_metric(tester, 'admin-hospital-pending'), '2');
    expect(_metric(tester, 'admin-finance-open'), '2');
    expect(_metric(tester, 'admin-active-rooms'), '2');
    expect(_metric(tester, 'admin-escalations'), '2');
    expect(_metric(tester, 'admin-member-reports'), '1');
    expect(find.text('Approve'), findsNothing);
    expect(find.text('Reject'), findsNothing);
    expect(find.text('Suspend'), findsNothing);

    final copied = <String>[];
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
      SystemChannels.platform,
      (call) async {
        if (call.method == 'Clipboard.setData') {
          final arguments = call.arguments;
          if (arguments is Map) {
            copied.add('${arguments['text']}');
          }
        }
        return null;
      },
    );
    addTearDown(() {
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        SystemChannels.platform,
        null,
      );
    });

    final copy = find.byKey(const ValueKey('admin-copy-disputes'));
    await tester.ensureVisible(copy);
    await tester.tap(copy);
    await tester.pump();

    expect(copied, <String>[_link(adminConsoleProtectedTransactionsPath)]);
    expect(
      find.textContaining('Copied $_consoleOrigin/protected-transactions'),
      findsOneWidget,
    );

    final finance = find.byKey(const ValueKey('admin-copy-finance'));
    await tester.ensureVisible(finance);
    await tester.tap(finance);
    await tester.pump();
    expect(copied, <String>[
      _link(adminConsoleProtectedTransactionsPath),
      _link(adminConsoleFinancePath),
    ]);

    final reports = find.byKey(const ValueKey('admin-copy-reports'));
    await tester.ensureVisible(reports);
    await tester.tap(reports);
    await tester.pump();
    expect(copied.last, _link(adminConsoleReportsPath));
  });
}

String _link(String path) {
  return adminConsoleLink(path, baseUrl: _consoleOrigin)!;
}

AdminDashboardScreen _screen(_ScriptedApi api) {
  return AdminDashboardScreen(
    cases: ModerationCaseRepository(api),
    appeals: VerificationAppealRepository(api),
    protectedTransactions: ProtectedTransactionsRepository(api),
    hospitals: HospitalReviewQueueRepository(api),
    payouts: WalletRepository(api),
    rooms: AnalyticsRepository(api),
    adminConsoleBaseUrl: _consoleOrigin,
  );
}

Future<void> _pump(WidgetTester tester, AdminDashboardScreen screen) async {
  tester.view.physicalSize = const Size(800, 3600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(MaterialApp(home: screen));
  await tester.pumpAndSettle();
}

String _metric(WidgetTester tester, String key) {
  return tester
      .widget<LifeNestMetric>(find.byKey(ValueKey(key), skipOffstage: false))
      .value;
}

class _ScriptedApi extends ApiClient {
  _ScriptedApi(this.gets, {this.fail = false})
    : super(baseUri: Uri.parse('http://localhost/api'));

  final Map<String, Object?> gets;
  final bool fail;

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    if (fail) {
      throw StateError('offline');
    }
    if (!gets.containsKey(path)) {
      throw StateError('unscripted $path');
    }
    return ApiResponse(
      uri: Uri.parse('http://localhost/api$path'),
      statusCode: 200,
      headers: const <String, List<String>>{},
      body: gets[path],
      rawBody: '',
    );
  }
}
