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
import 'package:lifenest_mobile/features/medical/data/hospital_review_queue_repository.dart';
import 'package:lifenest_mobile/features/moderation/data/moderation_case_repository.dart';
import 'package:lifenest_mobile/features/protected_transactions/data/protected_transactions_repository.dart';
import 'package:lifenest_mobile/features/verification/data/verification_appeal_repository.dart';

void main() {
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
        }),
      ),
    );

    expect(_metric(tester, 'admin-moderation-open'), '0');
    expect(_metric(tester, 'admin-verification-pending'), '0');
    expect(_metric(tester, 'admin-protected-disputes'), '0');
    expect(_metric(tester, 'admin-hospital-pending'), '0');
    expect(find.text('Moderation cases could not be loaded.'), findsNothing);
    expect(find.text('Approve'), findsNothing);
    expect(find.text('Reject'), findsNothing);
    expect(
      find.text(adminConsoleLink(adminConsoleModerationPath)),
      findsOneWidget,
    );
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
    expect(find.text('Approve'), findsNothing);
    expect(find.text('Reject'), findsNothing);
    expect(
      find.text(adminConsoleLink(adminConsoleHospitalsPath)),
      findsOneWidget,
    );
  });

  testWidgets('admin strip counts live queues and copies the console link', (
    tester,
  ) async {
    await _pump(
      tester,
      _screen(
        _ScriptedApi(const {
          LifeNestApiEndpoints.moderationCases: <Object?>[
            <String, Object?>{'id': 'c1', 'status': 'open'},
            <String, Object?>{'id': 'c2', 'status': 'resolved'},
            <String, Object?>{'id': 'c3', 'status': 'Open'},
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
        }),
      ),
    );

    expect(_metric(tester, 'admin-moderation-open'), '2');
    expect(_metric(tester, 'admin-verification-pending'), '3');
    expect(_metric(tester, 'admin-protected-disputes'), '2');
    expect(_metric(tester, 'admin-hospital-pending'), '2');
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

    expect(copied, <String>[
      adminConsoleLink(adminConsoleProtectedTransactionsPath),
    ]);
    expect(
      find.textContaining(
        'Copied http://localhost:3010/protected-transactions',
      ),
      findsOneWidget,
    );
  });
}

AdminDashboardScreen _screen(_ScriptedApi api) {
  return AdminDashboardScreen(
    cases: ModerationCaseRepository(api),
    appeals: VerificationAppealRepository(api),
    protectedTransactions: ProtectedTransactionsRepository(api),
    hospitals: HospitalReviewQueueRepository(api),
  );
}

Future<void> _pump(WidgetTester tester, AdminDashboardScreen screen) async {
  tester.view.physicalSize = const Size(800, 2400);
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
