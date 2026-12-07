import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/nextgen/ui/district_picker_screen.dart';
import 'package:lifenest_mobile/features/profile/data/member_profile_repository.dart';

void main() {
  test('district choice posts the selected district for the signed-in member', () async {
    final client = _RecordingApiClient();
    final repository = MemberProfileRepository(client);

    final profile = await repository.selectDistrict('user-1', 'thrivemen', interests: ['fitness']);

    expect(profile.id, 'user-1');
    expect(client.methods, ['POST']);
    expect(client.paths, ['/users/user-1/districts/thrivemen']);
    expect(client.lastBody, {
      'interests': ['fitness'],
    });
  });

  testWidgets('picker keeps the district visible and explains a failed save', (tester) async {
    final client = _RecordingApiClient(fail: true);
    String? chosen;

    await tester.pumpWidget(
      MaterialApp(
        home: DistrictPickerScreen(
          repository: MemberProfileRepository(client),
          userId: 'user-1',
          onDistrictSelected: (district) {
            chosen = district.id;
          },
        ),
      ),
    );

    await tester.tap(find.byKey(const ValueKey('district-picker-thrivemen')));
    await tester.pumpAndSettle();

    expect(chosen, isNull);
    expect(find.byKey(const ValueKey('district-save-error')), findsOneWidget);
    expect(find.text('District choice was not saved.'), findsOneWidget);
    expect(client.paths, ['/users/user-1/districts/thrivemen']);
    expect(find.text(DistrictRegistry.thriveMen.label), findsOneWidget);
  });

  testWidgets('picker reports the saved district to the caller', (tester) async {
    final client = _RecordingApiClient();
    String? chosen;

    await tester.pumpWidget(
      MaterialApp(
        home: DistrictPickerScreen(
          repository: MemberProfileRepository(client),
          userId: 'user-1',
          onDistrictSelected: (district) {
            chosen = district.id;
          },
        ),
      ),
    );

    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('district-picker-medsphere')),
      400,
    );
    await tester.tap(find.byKey(const ValueKey('district-picker-medsphere')));
    await tester.pumpAndSettle();

    expect(chosen, 'medsphere');
    expect(find.byKey(const ValueKey('district-save-error')), findsNothing);
  });
}

class _RecordingApiClient extends ApiClient {
  _RecordingApiClient({this.fail = false})
      : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final bool fail;
  final methods = <String>[];
  final paths = <String>[];
  Object? lastBody;

  @override
  Future<ApiResponse> request(
    String method,
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
    bool allowUnauthorizedRetry = true,
  }) async {
    methods.add(method);
    paths.add(path);
    lastBody = body;
    final response = ApiResponse(
      uri: Uri.parse('https://api.lifenest.test$path'),
      statusCode: fail ? 503 : 200,
      headers: const {},
      body: fail
          ? {'message': 'unavailable'}
          : {
              'id': 'user-1',
              'displayName': 'Ada',
              'onboarding': {
                'safetyConsentAccepted': false,
                'parentGuardianReviewRequested': false,
              },
            },
      rawBody: '',
    );
    if (fail) {
      throw ApiRequestException(response);
    }
    return response;
  }
}
