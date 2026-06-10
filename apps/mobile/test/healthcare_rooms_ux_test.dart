import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/theme.dart';
import 'package:lifenest_mobile/core/widgets/lifenest_primitives.dart';
import 'package:lifenest_mobile/features/consultations/consultations.dart';
import 'package:lifenest_mobile/features/consultations/consultation_screen.dart';
import 'package:lifenest_mobile/features/consultations/screens/consultation_room_screen.dart';
import 'package:lifenest_mobile/features/live/live_room_screen.dart'
    as root_live;
import 'package:lifenest_mobile/features/live/screens/live_room_screen.dart'
    as routed_live;
import 'package:lifenest_mobile/features/live/widgets/participant_count.dart';
import 'package:lifenest_mobile/features/wave3/ui/community_learning_shells.dart';

void main() {
  Future<void> pumpRoomsWidget(
    WidgetTester tester,
    Widget child, {
    Size size = const Size(1200, 2400),
  }) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(
      MaterialApp(
        theme: LifeNestTheme.light(),
        home: Scaffold(
          body: SafeArea(
            child: SingleChildScrollView(
              child: Padding(padding: const EdgeInsets.all(16), child: child),
            ),
          ),
        ),
      ),
    );
    await tester.pump();
  }

  Future<void> pumpFullScreenWidget(
    WidgetTester tester,
    Widget child, {
    Size size = const Size(1200, 2400),
  }) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(
      MaterialApp(theme: LifeNestTheme.light(), home: child),
    );
    await tester.pump();
  }

  testWidgets('lobby renders room types safely', (tester) async {
    await pumpRoomsWidget(tester, const HealthcareRoomLobby());

    expect(find.text('Room lobby'), findsOneWidget);
    expect(find.text('Consultation'), findsWidgets);
    expect(find.text('Support'), findsWidgets);
    expect(find.text('Live'), findsWidgets);
    expect(find.text('Waiting'), findsWidgets);
    expect(find.text('Verified Provider'), findsWidgets);

    expectForbiddenAudienceCopyAbsent();
  });

  testWidgets('waiting state has calm copy and no countdown pressure', (
    tester,
  ) async {
    await pumpRoomsWidget(
      tester,
      const HealthcareWaitingRoom(providerLate: false),
    );

    expect(find.text('Waiting room'), findsOneWidget);
    expect(find.text('Waiting for your provider...'), findsOneWidget);
    expect(
      find.text(
        'Your room is ready. Notes from your last session are available below.',
      ),
      findsOneWidget,
    );
    expect(
      find.textContaining(
        RegExp(
          r'countdown|estimated wait|hurry|late by|\b\d+\s*(seconds?|minutes?|mins?)\b',
          caseSensitive: false,
        ),
      ),
      findsNothing,
    );
  });

  testWidgets('consent gate blocks entry until required choices', (
    tester,
  ) async {
    await pumpRoomsWidget(tester, const HealthcareConsentGate());

    final enterFinder = find.byKey(const Key('rooms-consent-enter-button'));
    expect(tester.widget<LifeNestButton>(enterFinder).onPressed, isNull);

    await tester.tap(find.byKey(const Key('rooms-consent-room-use-yes')));
    await tester.pump();
    expect(tester.widget<LifeNestButton>(enterFinder).onPressed, isNull);

    await tester.tap(find.byKey(const Key('rooms-consent-history-yes')));
    await tester.pump();
    expect(tester.widget<LifeNestButton>(enterFinder).onPressed, isNull);

    await tester.tap(find.byKey(const Key('rooms-consent-care-team-no')));
    await tester.pump();

    expect(tester.widget<LifeNestButton>(enterFinder).onPressed, isNotNull);
    expect(
      find.text('Your care is not affected by this choice.'),
      findsWidgets,
    );
  });

  testWidgets('reconnect and failed states preserve continuity', (
    tester,
  ) async {
    await pumpRoomsWidget(
      tester,
      const Column(
        children: [
          HealthcareReconnectingState(),
          SizedBox(height: 14),
          HealthcareFailedSessionState(),
        ],
      ),
    );

    expect(
      find.text('Your connection dropped. Trying to reconnect...'),
      findsOneWidget,
    );
    expect(
      find.textContaining('Your room context is preserved.'),
      findsOneWidget,
    );
    expect(
      find.textContaining(
        'Your session notes and chat history have been saved.',
      ),
      findsOneWidget,
    );
    expect(find.textContaining('For care continuity'), findsOneWidget);
  });

  testWidgets('no viewer counts appear in healthcare room surfaces', (
    tester,
  ) async {
    await pumpRoomsWidget(tester, const HealthcareRoomsShell());

    expectForbiddenAudienceCopyAbsent();
    expect(
      find.textContaining(
        RegExp(
          r'HIPAA|NDPR|encrypted|recording|transcript',
          caseSensitive: false,
        ),
      ),
      findsNothing,
    );
  });

  testWidgets('provider unavailable state uses neutral credential copy', (
    tester,
  ) async {
    await pumpRoomsWidget(tester, const HealthcareProviderUnavailableState());

    expect(find.text("This room isn't available right now."), findsOneWidget);
    expect(find.text('Return to rooms'), findsOneWidget);
    expect(find.text('Contact support'), findsOneWidget);
    expect(
      find.textContaining(
        RegExp(
          r'not verified|verification failed|fraud|suspended',
          caseSensitive: false,
        ),
      ),
      findsNothing,
    );
  });

  testWidgets('support room hides moderation internals', (tester) async {
    await pumpRoomsWidget(tester, const HealthcareSupportRoomShell());

    expect(find.text('Support room'), findsOneWidget);
    expect(find.text('Your message is being reviewed.'), findsOneWidget);
    expect(find.text('Under review'), findsOneWidget);
    expect(find.text('Paused'), findsOneWidget);
    expect(
      find.textContaining(
        RegExp(
          r'policy violation|moderation score|audit|reporter',
          caseSensitive: false,
        ),
      ),
      findsNothing,
    );
  });

  testWidgets('session summary avoids ratings and internal note labels', (
    tester,
  ) async {
    await pumpRoomsWidget(tester, const HealthcareSessionSummaryShell());

    expect(find.text('Session ended.'), findsOneWidget);
    expect(
      find.text('Internal care notes stay outside this patient view.'),
      findsOneWidget,
    );
    expect(
      find.textContaining(
        RegExp(
          r'how was your session|rating|clinical notes',
          caseSensitive: false,
        ),
      ),
      findsNothing,
    );
  });

  testWidgets('legacy live room widgets resolve to healthcare rooms', (
    tester,
  ) async {
    await pumpFullScreenWidget(tester, const root_live.LiveRoomScreen());
    expect(find.byType(HealthcareRoomsScaffold), findsOneWidget);
    expectForbiddenAudienceCopyAbsent();

    await pumpFullScreenWidget(tester, const routed_live.LiveRoomScreen());
    expect(find.byType(HealthcareRoomsScaffold), findsOneWidget);
    expectForbiddenAudienceCopyAbsent();
  });

  testWidgets('legacy access badge does not render people counts', (
    tester,
  ) async {
    await pumpRoomsWidget(tester, const ParticipantCount(count: 234));

    expect(find.text('Room access managed'), findsOneWidget);
    expect(find.textContaining('234'), findsNothing);
    expectForbiddenAudienceCopyAbsent();
  });

  testWidgets('Wave 3 rooms shell inherits healthcare-safe room surfaces', (
    tester,
  ) async {
    await pumpFullScreenWidget(
      tester,
      const Wave3CommunityLearningShell.rooms(),
      size: const Size(1400, 3600),
    );

    expect(find.text('Rooms discovery'), findsOneWidget);
    expect(find.text('Room player'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Room lobby'),
      800,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Consent gate'), findsOneWidget);
    expectForbiddenAudienceCopyAbsent();
  });

  testWidgets('consultation screens use safe room components', (tester) async {
    await pumpFullScreenWidget(tester, const ConsultationScreen());
    expect(find.byType(HealthcareConsultationRoom), findsOneWidget);
    expect(find.byType(HealthcareSessionSummaryShell), findsOneWidget);
    expectForbiddenAudienceCopyAbsent();

    await pumpFullScreenWidget(tester, const ConsultationRoomScreen());
    expect(find.byType(HealthcareConsentGate), findsOneWidget);
    expect(find.byType(HealthcareConsultationRoom), findsOneWidget);
    expectForbiddenAudienceCopyAbsent();
  });
}

void expectForbiddenAudienceCopyAbsent() {
  expect(
    find.textContaining(
      RegExp(
        r'234 viewers?|\bviewers?\b|\bparticipants?\b|leaderboards?|reaction bursts?|reactions?|tipping|tip counts?',
        caseSensitive: false,
      ),
    ),
    findsNothing,
  );
}
