import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/analytics/data/analytics_repository.dart';
import 'package:lifenest_mobile/features/analytics/ui/analytics_overview_screen.dart';
import 'package:lifenest_mobile/features/consultations/data/consultation_media_connector.dart';
import 'package:lifenest_mobile/features/consultations/data/consultation_repository.dart';
import 'package:lifenest_mobile/features/consultations/data/consultation_video_repository.dart';
import 'package:lifenest_mobile/features/consultations/ui/consultation_detail_screen.dart';
import 'package:lifenest_mobile/features/consultations/ui/video_consultation_session_screen.dart';
import 'package:lifenest_mobile/features/creator_studio/data/creator_scheduling_repository.dart';
import 'package:lifenest_mobile/features/creator_studio/data/creator_upload_moderation_repository.dart';
import 'package:lifenest_mobile/features/creator_studio/models/creator_upload_moderation.dart';
import 'package:lifenest_mobile/features/creator_studio/screens/creator_library_screens.dart';
import 'package:lifenest_mobile/features/live/data/live_room_repository.dart';
import 'package:lifenest_mobile/features/live/data/replay_repository.dart';
import 'package:lifenest_mobile/features/live/data/support_group_repository.dart';
import 'package:lifenest_mobile/features/rooms/ui/live_rooms_board.dart';
import 'package:lifenest_mobile/features/search/data/search_repository.dart';
import 'package:lifenest_mobile/features/search/ui/global_search_shell.dart';
import 'package:lifenest_mobile/features/support/ui/anonymous_support_thread_screen.dart';

void main() {
  test('analytics repository reads report, creator, rooms, and replays', () async {
    final api = _ScriptedApi((method, path, body) async {
      if (path.endsWith('/analytics/report')) {
        return _ok(<String, Object?>{
          'generatedAt': '2026-12-05T00:00:00.000Z',
          'totals': <String, Object?>{'events': 4},
          'engagement': <String, Object?>{'roomJoins': 2},
          'retention': <String, Object?>{'retentionRate': 0.5, 'cohorts': <Object?>[]},
        });
      }
      if (path.endsWith('/analytics/creators/creator-1')) {
        return _ok(<String, Object?>{
          'creatorId': 'creator-1',
          'trackedEvents': 3,
          'topRooms': <Object?>[
            <String, Object?>{'id': 'room-1', 'title': 'Evening', 'type': 'room'},
          ],
          'topReplays': <Object?>[],
        });
      }
      if (path.endsWith('/analytics/active/rooms')) {
        return _ok(<Object?>[
          <String, Object?>{'id': 'room-9', 'title': 'Open room', 'type': 'room', 'score': 1},
        ]);
      }
      if (path.endsWith('/analytics/active/replays')) {
        return _ok(<Object?>[]);
      }
      return _ok(<String, Object?>{});
    });
    final repository = AnalyticsRepository(api);

    final report = await repository.report();
    final creator = await repository.creatorInsights('creator-1');
    final rooms = await repository.activeRooms();
    final replays = await repository.activeReplays();

    expect(report.present, isTrue);
    expect(report.totals['events'], 4);
    expect(report.engagement['roomJoins'], 2);
    expect(report.retention.containsKey('cohorts'), isFalse);
    expect(report.retention['retentionRate'], 0.5);
    expect(creator.metrics['trackedEvents'], 3);
    expect(creator.topRooms.single.title, 'Evening');
    expect(rooms.single.title, 'Open room');
    expect(replays, isEmpty);
    expect(api.calls, contains('GET /analytics/report'));
    expect(api.calls, contains('GET /analytics/creators/creator-1'));
    expect(api.calls, contains('GET /analytics/active/rooms'));
    expect(api.calls, contains('GET /analytics/active/replays'));
  });

  test('empty analytics payload does not invent metrics', () async {
    final repository = AnalyticsRepository(
      _ScriptedApi((method, path, body) async => _ok(<String, Object?>{})),
    );

    final report = await repository.report();

    expect(report.present, isFalse);
    expect(report.totals, isEmpty);
    expect(report.engagement, isEmpty);
  });

  test('consultation actions call the Nest routes without a signature', () async {
    Object? prescriptionBody;
    final api = _ScriptedApi((method, path, body) async {
      if (path.endsWith('/prescriptions')) {
        prescriptionBody = body;
        return _ok(<String, Object?>{
          'id': 'rx-9',
          'consultationId': 'c1',
          'status': 'issued',
          'items': <Object?>[],
        });
      }
      return _ok(<String, Object?>{
        'id': 'c1',
        'professionalId': 'prof-1',
        'status': 'confirmed',
        'mode': 'video',
        'scheduledFor': '2026-12-07T09:00:00.000Z',
      });
    });
    final repository = ConsultationRepository(api);

    await repository.pay('c1');
    await repository.start('c1');
    await repository.complete('c1');
    await repository.reschedule('c1', scheduledFor: '2026-12-08T09:00:00.000Z');
    final issued = await repository.issuePrescription(
      'c1',
      const IssuePrescriptionCommand(
        diagnosis: 'Follow-up',
        items: <PrescriptionLine>[
          PrescriptionLine(medicineName: 'Item on file', dosage: 'As written'),
        ],
      ),
    );

    expect(api.calls, contains('POST /consultations/c1/pay'));
    expect(api.calls, contains('POST /consultations/c1/start'));
    expect(api.calls, contains('POST /consultations/c1/complete'));
    expect(api.calls, contains('POST /consultations/c1/reschedule'));
    expect(api.calls, contains('POST /consultations/c1/prescriptions'));
    expect(issued.status, 'issued');
    final body = prescriptionBody! as Map<String, Object?>;
    expect(body.containsKey('signature'), isFalse);
    expect(body.containsKey('signed'), isFalse);
    expect(body['diagnosis'], 'Follow-up');
  });

  test('anonymous labels drop names, emails, and account ids', () {
    expect(
      anonymousParticipantLabel(<String, Object?>{
        'authorAlias': 'Quiet Harbor',
        'name': 'Ada Lovelace',
        'displayName': 'Ada Lovelace',
        'email': 'ada@example.com',
        'authorId': 'user-1',
      }),
      'Quiet Harbor',
    );
    expect(
      anonymousParticipantLabel(<String, Object?>{
        'authorAlias': 'ada@example.com',
        'name': 'Ada Lovelace',
      }),
      'Anonymous',
    );
    expect(
      anonymousParticipantLabel(<String, Object?>{'name': 'Ada Lovelace'}),
      'Anonymous',
    );
  });

  test('anonymous read uses the support group and redacts the payload', () async {
    Object? posted;
    final api = _ScriptedApi((method, path, body) async {
      if (method == 'POST' && path.endsWith('/anonymous-messages')) {
        posted = body;
        return _ok(<String, Object?>{
          'message': <String, Object?>{
            'id': 'm2',
            'authorAlias': 'Quiet Harbor',
            'name': 'Ada Lovelace',
            'body': 'Thanks',
          },
        });
      }
      if (method == 'POST' && path.endsWith('/community/support-threads')) {
        return _ok(<String, Object?>{
          'anonymous': true,
          'participantNamesHidden': true,
          'threadOnly': true,
        });
      }
      return _ok(<String, Object?>{
        'id': 'group-1',
        'title': 'Circle',
        'thread': <Object?>[
          <String, Object?>{
            'id': 'm1',
            'authorAlias': 'Quiet Harbor',
            'name': 'Ada Lovelace',
            'authorId': 'user-1',
            'body': 'Hello',
          },
        ],
      });
    });
    final repository = SupportGroupRepository(api);

    final thread = await repository.readAnonymousThread('group-1');
    final sent = await repository.postAnonymousMessage(
      'group-1',
      body: 'Thanks',
      userId: 'user-1',
    );
    final receipt = await repository.openCommunitySupportThread();

    expect(thread.messages.single.label, 'Quiet Harbor');
    expect(thread.messages.single.body, 'Hello');
    expect(sent.label, 'Quiet Harbor');
    expect(receipt.anonymous, isTrue);
    expect(receipt.messages, isEmpty);
    final postBody = posted! as Map<String, Object?>;
    expect(postBody.containsKey('name'), isFalse);
    expect(postBody['anonymous'], isTrue);
    expect(api.calls, contains('GET /support-groups/group-1'));
    expect(api.calls, contains('POST /support-groups/group-1/anonymous-messages'));
    expect(api.calls, contains('POST /community/support-threads'));
  });

  testWidgets('platform analytics shows feed numbers and stays empty without a repository', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(home: AnalyticsOverviewScreen(title: 'Platform analytics')),
    );

    expect(find.text('Platform analytics'), findsOneWidget);
    expect(find.text('Analytics data unavailable'), findsOneWidget);
    expect(find.textContaining('80'), findsNothing);

    await tester.pumpWidget(
      MaterialApp(
        key: const ValueKey('analytics-live'),
        home: AnalyticsOverviewScreen(
          title: 'Platform analytics',
          repository: _Analytics(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Events'), findsOneWidget);
    expect(find.text('4'), findsOneWidget);
    expect(find.text('No Active rooms'), findsOneWidget);
    expect(find.textContaining('readiness'), findsNothing);
  });

  testWidgets('search is empty on a miss and lists a real hit', (tester) async {
    final search = _Search(<Map<String, Object?>>[]);
    await tester.pumpWidget(
      MaterialApp(home: GlobalSearchShell(searchRepository: search)),
    );

    expect(find.text('No matches'), findsOneWidget);
    await tester.enterText(find.byKey(const ValueKey('global-search-nest-input')), 'thyroid');
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await tester.pumpAndSettle();

    expect(search.lastQuery, 'thyroid');
    expect(find.text('Search returned no results for that query.'), findsOneWidget);
    expect(find.text('Verified physiotherapist nearby'), findsNothing);

    final hit = _Search(<Map<String, Object?>>[
      <String, Object?>{
        'id': 'doc-1',
        'type': 'professional',
        'title': 'Clinic desk',
        'score': 1,
        'textScore': 1,
      },
    ]);
    await tester.pumpWidget(
      MaterialApp(home: GlobalSearchShell(searchRepository: hit)),
    );
    await tester.enterText(find.byKey(const ValueKey('global-search-nest-input')), 'clinic');
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await tester.pumpAndSettle();

    expect(find.text('Clinic desk'), findsOneWidget);
  });

  testWidgets('anonymous thread renders the alias and hides the name', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(home: AnonymousSupportThreadScreen(threadId: 'thread_demo')),
    );
    expect(find.text('Messages unavailable'), findsOneWidget);
    expect(find.byType(FilledButton), findsNothing);

    await tester.pumpWidget(
      MaterialApp(
        home: AnonymousSupportThreadScreen(
          threadId: 'group-1',
          repository: _AnonymousGroups(),
          accountId: 'user-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Quiet Harbor'), findsOneWidget);
    expect(find.text('Hello'), findsOneWidget);
    expect(find.text('Ada Lovelace'), findsNothing);
    expect(find.textContaining('ada@'), findsNothing);
    expect(find.text('user-1'), findsNothing);
  });

  testWidgets('visit screen pays, issues a prescription, and does not sign it', (
    tester,
  ) async {
    final repository = _Visits();
    await tester.pumpWidget(
      MaterialApp(
        home: ConsultationDetailScreen(
          consultationId: 'c1',
          repository: repository,
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Pay visit'), findsOneWidget);
    expect(find.text('Cancel visit'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('consult-empty-Intake')),
      240,
    );
    expect(find.byKey(const ValueKey('consult-empty-Intake')), findsOneWidget);
    await tester.drag(find.byType(ListView), const Offset(0, 1200));
    await tester.pumpAndSettle();
    expect(find.textContaining('Signed'), findsNothing);

    await tester.tap(find.text('Pay visit'));
    await tester.pumpAndSettle();
    expect(repository.pays, 1);

    await tester.tap(find.text('Issue prescription'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const ValueKey('consult-rx-medicine')), 'Item on file');
    await tester.tap(find.text('Issue'));
    await tester.pumpAndSettle();
    await _confirmSecurityPin(tester);

    expect(repository.issued?.items.single.medicineName, 'Item on file');
    expect(repository.issuedPin, '2468');
    expect(repository.issued!.toJson().containsKey('signature'), isFalse);
    expect(find.textContaining('is issued'), findsOneWidget);
    expect(find.textContaining('Signed'), findsNothing);
  });

  testWidgets('video token failure is not a connected session', (tester) async {
    final connector = _Connector(_MediaLink());
    await tester.pumpWidget(
      MaterialApp(
        home: VideoConsultationSessionScreen(
          consultationId: 'c1',
          participantId: 'patient-1',
          video: _Video(
            ConsultationMediaSession.unavailable(
              consultationId: 'c1',
              statusLine: 'Media token failed. upstream',
            ),
          ),
          connector: connector,
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Media token failed'), findsOneWidget);
    expect(find.text('Connected'), findsNothing);
    expect(connector.connects, 0);

    await tester.tap(find.byKey(const Key('video-session-mute')));
    await tester.pump();
    expect(find.text('Tracks are not attached.'), findsOneWidget);
  });

  testWidgets('video mute changes the track and end completes then leaves', (tester) async {
    final link = _MediaLink();
    final consultations = _VisitComplete();
    final rooms = _LeavingRooms();
    await tester.pumpWidget(
      MaterialApp(
        home: VideoConsultationSessionScreen(
          consultationId: 'c1',
          participantId: 'patient-1',
          video: _Video(
            ConsultationMediaSession.fromToken(
              consultationId: 'c1',
              roomId: 'consult-c1',
              role: 'patient',
              json: <String, Object?>{
                'token': 'secret-token-value',
                'serverUrl': 'wss://media.example',
                'roomName': 'consult-c1',
              },
            ),
          ),
          consultations: consultations,
          liveRooms: rooms,
          connector: _Connector(link),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Connected'), findsOneWidget);
    expect(find.text('secret-token-value'), findsNothing);

    await tester.tap(find.byKey(const Key('video-session-mute')));
    await tester.pumpAndSettle();
    expect(link.microphone, <bool>[true]);

    await tester.tap(find.byKey(const Key('video-session-end')));
    await tester.pumpAndSettle();
    await _confirmSecurityPin(tester);

    expect(consultations.completed, 'c1');
    expect(consultations.completedPin, '2468');
    expect(rooms.leftRoomId, 'consult-c1');
    expect(rooms.leftUserId, 'patient-1');
    expect(link.disconnects, 1);
    expect(find.text('Connected'), findsNothing);
  });

  testWidgets('live board creates and joins a room from the repository', (tester) async {
    final rooms = _BoardRooms();
    await tester.pumpWidget(
      MaterialApp(
        home: LiveRoomsBoard(
          liveRoomRepository: rooms,
          supportGroupRepository: _BoardGroups(),
          replayRepository: _BoardReplays(),
          accountId: 'member-1',
          focus: LiveRoomsBoardFocus.liveRooms,
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.enterText(find.byKey(const ValueKey('create-live-room-title')), 'Morning circle');
    await tester.tap(find.byKey(const ValueKey('create-live-room')));
    await tester.pumpAndSettle();
    expect(rooms.created, <String>['Morning circle']);

    await tester.tap(find.byKey(const ValueKey('join-Evening circle')));
    await tester.pumpAndSettle();
    expect(rooms.joined, <String>['room-1']);
  });

  testWidgets('creator content stays empty and scheduling follows can-host', (tester) async {
    final uploads = _Uploads();
    await tester.pumpWidget(
      MaterialApp(
        home: CreatorContentScreen(repository: uploads, creatorId: 'creator-1'),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('No content listed'), findsOneWidget);

    await tester.enterText(find.byKey(const ValueKey('creator-content-title')), 'Stretch notes');
    await tester.tap(find.byKey(const ValueKey('creator-content-submit')));
    await tester.pumpAndSettle();
    expect(uploads.titles, <String>['Stretch notes']);
    expect(find.text('sub-1'), findsOneWidget);

    final rooms = _BoardRooms();
    await tester.pumpWidget(
      MaterialApp(
        home: CreatorSchedulingScreen(
          scheduling: _Scheduling(hostingEnabled: false),
          liveRooms: rooms,
          creatorId: 'creator-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Hosting is not enabled'), findsOneWidget);
    expect(find.text('No sessions scheduled'), findsOneWidget);
    final create = tester.widget<FilledButton>(
      find.byKey(const ValueKey('creator-schedule-create-room')),
    );
    expect(create.onPressed, isNull);
    expect(rooms.created, isEmpty);
  });
}

class _ScriptedApi extends ApiClient {
  _ScriptedApi(this.handler) : super(baseUri: Uri.parse('http://localhost/api'));

  final Future<ApiResponse> Function(String method, String path, Object? body) handler;
  final calls = <String>[];

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) {
    return _send('GET', path, null);
  }

  @override
  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) {
    return _send('POST', path, body);
  }

  Future<ApiResponse> _send(String method, String path, Object? body) {
    calls.add('$method $path');
    return handler(method, path, body);
  }
}

ApiResponse _ok(Object? body) {
  return ApiResponse(
    uri: Uri.parse('http://localhost/api'),
    statusCode: 200,
    headers: const <String, List<String>>{},
    body: body,
    rawBody: '',
  );
}

class _Analytics extends AnalyticsRepository {
  _Analytics() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  @override
  Future<AnalyticsReport> report({
    String? district,
    String? creatorId,
    String? since,
    String? until,
  }) async {
    return AnalyticsReport.fromJson(<String, Object?>{
      'generatedAt': '2026-12-05T00:00:00.000Z',
      'totals': <String, Object?>{'events': 4},
      'engagement': <String, Object?>{},
      'retention': <String, Object?>{},
    });
  }

  @override
  Future<List<AnalyticsActiveEntity>> activeRooms({String? district, int? limit}) async {
    return const <AnalyticsActiveEntity>[];
  }

  @override
  Future<List<AnalyticsActiveEntity>> activeReplays({String? district, int? limit}) async {
    return const <AnalyticsActiveEntity>[];
  }
}

class _Search extends SearchRepository {
  _Search(this.results) : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final List<Map<String, Object?>> results;
  String? lastQuery;

  @override
  Future<SearchResponse> rankedSearch({
    String query = '',
    SearchFilters filters = const SearchFilters(),
    SearchRankingContext ranking = const SearchRankingContext(),
  }) async {
    lastQuery = query;
    return SearchResponse.fromJson(<String, Object?>{
      'query': query,
      'filters': filters.toJson(),
      'ranking': ranking.toJson(),
      'results': results,
    });
  }

  @override
  Future<SearchResponse> search(
    String query, {
    String? district,
    String? type,
    double? latitude,
    double? longitude,
    double? radiusKm,
  }) async {
    lastQuery = query;
    return SearchResponse.fromJson(<String, Object?>{
      'query': query,
      'filters': <String, Object?>{},
      'ranking': <String, Object?>{},
      'results': results,
    });
  }
}

class _AnonymousGroups extends SupportGroupRepository {
  _AnonymousGroups() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  @override
  Future<AnonymousThreadRead> readAnonymousThread(String threadId) async {
    return AnonymousThreadRead.fromJson(
      <String, Object?>{
        'id': threadId,
        'thread': <Object?>[
          <String, Object?>{
            'id': 'm1',
            'authorAlias': 'Quiet Harbor',
            'name': 'Ada Lovelace',
            'email': 'ada@example.com',
            'authorId': 'user-1',
            'body': 'Hello',
          },
        ],
      },
      fallbackId: threadId,
    );
  }
}

Future<void> _confirmSecurityPin(WidgetTester tester) async {
  expect(find.byKey(const ValueKey('security-pin-field')), findsOneWidget);
  await tester.enterText(find.byKey(const ValueKey('security-pin-field')), '2468');
  await tester.tap(find.byKey(const ValueKey('security-pin-confirm')));
  await tester.pumpAndSettle();
}

class _Visits extends ConsultationRepository {
  _Visits() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  int pays = 0;
  IssuePrescriptionCommand? issued;
  String? issuedPin;

  ConsultationRecord _record() {
    return const ConsultationRecord(
      id: 'c1',
      patientId: 'patient-1',
      professionalId: 'prof-1',
      status: 'confirmed',
      mode: 'video',
      scheduledFor: '2026-12-06T09:00:00.000Z',
      found: true,
      paymentStatus: 'pending',
    );
  }

  @override
  Future<ConsultationRecord> getConsultation(String consultationId) async => _record();

  @override
  Future<List<PrescriptionRecord>> listPrescriptions(String consultationId) async {
    return const <PrescriptionRecord>[];
  }

  @override
  Future<List<ClinicalIntakeRecord>> listIntake(String consultationId) async {
    return const <ClinicalIntakeRecord>[];
  }

  @override
  Future<List<ClinicalNoteRecord>> listNotes(String consultationId) async {
    return const <ClinicalNoteRecord>[];
  }

  @override
  Future<List<ClinicalTimelineEvent>> listTimeline(String consultationId) async {
    return const <ClinicalTimelineEvent>[];
  }

  @override
  Future<List<LabTestOrderRecord>> listTests(String consultationId) async {
    return const <LabTestOrderRecord>[];
  }

  @override
  Future<ConsultationRecord> pay(String consultationId) async {
    pays += 1;
    return _record();
  }

  @override
  Future<PrescriptionRecord> issuePrescription(
    String consultationId,
    IssuePrescriptionCommand command, {
    String? pin,
  }) async {
    issued = command;
    issuedPin = pin;
    return PrescriptionRecord(
      id: 'rx-9',
      consultationId: consultationId,
      status: 'issued',
      items: command.items,
      found: true,
    );
  }
}

class _VisitComplete extends ConsultationRepository {
  _VisitComplete() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  String? completed;
  String? completedPin;

  @override
  Future<ConsultationRecord> complete(
    String consultationId, {
    String? pin,
  }) async {
    completed = consultationId;
    completedPin = pin;
    return ConsultationRecord(
      id: consultationId,
      professionalId: 'prof-1',
      status: 'completed',
      mode: 'video',
      scheduledFor: '2026-12-06T09:00:00.000Z',
      found: true,
    );
  }
}

class _Video extends ConsultationVideoRepository {
  _Video(this.session) : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final ConsultationMediaSession session;

  @override
  Future<ConsultationMediaSession> openSession({
    required String consultationId,
    String? roomId,
    String patientId = '',
    String professionalId = '',
    String participantId = 'member',
    String role = 'patient',
  }) async {
    return session;
  }
}

class _Connector implements ConsultationMediaConnector {
  _Connector(this.link);

  final _MediaLink link;
  int connects = 0;

  @override
  Future<ConsultationMediaLink> connect({
    required String serverUrl,
    required String token,
  }) async {
    connects += 1;
    expect(token, 'secret-token-value');
    expect(serverUrl, 'wss://media.example');
    return link;
  }
}

class _MediaLink extends ConsultationMediaLink {
  final microphone = <bool>[];
  int disconnects = 0;

  @override
  Future<void> setMicrophoneEnabled(bool enabled) async {
    microphone.add(enabled);
  }

  @override
  Future<void> setCameraEnabled(bool enabled) async {}

  @override
  Future<void> disconnect() async {
    disconnects += 1;
  }
}

class _LeavingRooms extends LiveRoomRepository {
  _LeavingRooms() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  String? leftRoomId;
  String? leftUserId;

  @override
  Future<void> leaveRoom(String roomId, LiveParticipantCommand command) async {
    leftRoomId = roomId;
    leftUserId = command.userId;
  }
}

LiveRoom _room(String id, String title) {
  return LiveRoom.fromJson(<String, Object?>{
    'id': id,
    'roomNumber': 7,
    'title': title,
    'creatorId': 'host',
    'visibility': 'public',
    'mode': 'live',
    'threadOnly': false,
    'supportMode': false,
    'platform': 'LifeNest',
    'participants': <Object?>[],
    'participantCount': 1,
    'stage': <String, Object?>{},
    'requests': <Object?>[],
    'thread': <Object?>[],
    'createdAt': '2026-12-01T00:00:00.000Z',
  });
}

class _BoardRooms extends LiveRoomRepository {
  _BoardRooms() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final created = <String>[];
  final joined = <String>[];

  @override
  Future<List<LiveRoom>> listRooms() async => <LiveRoom>[_room('room-1', 'Evening circle')];

  @override
  Future<LiveRoom> createRoom(CreateLiveRoomRequest request) async {
    created.add(request.title);
    return _room('room-new', request.title);
  }

  @override
  Future<LiveRoomJoinResult> joinRoom(
    String roomId,
    LiveParticipantCommand command,
  ) async {
    joined.add(roomId);
    return LiveRoomJoinResult(
      event: 'joined',
      room: _room(roomId, 'Evening circle'),
      participant: const LiveRoomParticipant(
        userId: 'member-1',
        alias: 'Member',
        displayName: 'Member',
        role: 'listener',
        audioEnabled: false,
        handRaised: false,
        joinedAt: '2026-12-05T00:00:00.000Z',
      ),
    );
  }
}

class _BoardGroups extends SupportGroupRepository {
  _BoardGroups() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  @override
  Future<List<SupportGroup>> listSupportGroups() async => const <SupportGroup>[];
}

class _BoardReplays extends ReplayRepository {
  _BoardReplays() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  @override
  Future<List<ReplayRecord>> listReplays({String? roomId}) async {
    return const <ReplayRecord>[];
  }
}

class _Uploads extends CreatorUploadModerationRepository {
  _Uploads() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final titles = <String>[];

  @override
  Future<List<CreatorUploadCaseSummary>> listCreatorUploadCases() async {
    return const <CreatorUploadCaseSummary>[];
  }

  @override
  Future<CreatorUploadModerationSubmission> submitMetadata(
    CreatorUploadMetadataSubmissionRequest request,
  ) async {
    titles.add(request.title ?? '');
    return CreatorUploadModerationSubmission.fromJson(<String, Object?>{
      'submissionId': 'sub-1',
      'status': 'moderator_review_queued',
      'publicGuidance': 'Queued for human review.',
    });
  }
}

class _Scheduling extends CreatorSchedulingRepository {
  _Scheduling({required this.hostingEnabled})
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final bool hostingEnabled;

  @override
  Future<CreatorHostReadiness> canHost(String creatorId) async {
    return CreatorHostReadiness(
      present: true,
      creatorId: creatorId,
      canHost: hostingEnabled,
      activeRoomRentals: 0,
      rule: 'Users become creators only after renting rooms.',
    );
  }

  @override
  Future<CreatorEconomySnapshot> metrics({String? creatorId}) async {
    return CreatorEconomySnapshot(
      present: true,
      creatorId: creatorId ?? '',
      roomRentalCount: 0,
      rentals: const <CreatorRoomRental>[],
    );
  }
}
