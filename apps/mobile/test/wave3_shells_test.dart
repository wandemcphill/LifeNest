import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';
import 'package:lifenest_mobile/features/wave3/ui/community_learning_shells.dart';

void main() {
  Future<void> pumpWave3Shell(
    WidgetTester tester,
    Widget child, {
    Size size = const Size(1400, 3600),
  }) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(MaterialApp(home: child));
    await tester.pump();
  }

  testWidgets('renders all Wave 3 static preview sections', (tester) async {
    await pumpWave3Shell(tester, const Wave3CommunityLearningShell());

    expect(find.text('Rooms & community'), findsOneWidget);
    expect(find.text("What's inside a district"), findsOneWidget);

    for (final district in DistrictRegistry.districts) {
      expect(find.text('${district.label} district home'), findsOneWidget);
    }

    expect(find.text('Rooms'), findsWidgets);
    expect(find.text('Find a room'), findsOneWidget);
    expect(find.text('Before you join'), findsOneWidget);
    expect(find.text('In the room'), findsOneWidget);
    expect(find.text('Host controls'), findsOneWidget);
    expect(find.text('Room setup'), findsOneWidget);
    expect(find.text('Room replays'), findsOneWidget);

    expect(find.text('Support groups'), findsWidgets);
    expect(find.text('Find your circle'), findsOneWidget);
    expect(find.text('Support group home'), findsOneWidget);
    expect(find.text('Support post detail'), findsOneWidget);

    expect(find.text('Courses'), findsWidgets);
    expect(find.text('Browse courses'), findsWidgets);
    expect(find.text('Course detail'), findsOneWidget);
    expect(find.text('Course player'), findsOneWidget);
    expect(find.text('Course completion'), findsOneWidget);

    expect(find.text('No rooms yet'), findsOneWidget);
    expect(find.text('Could not load courses'), findsOneWidget);
    expect(find.text('Offline mode'), findsOneWidget);
    expect(find.text('Coming soon'), findsWidgets);
  });

  testWidgets('supports rendering only room previews and shared states', (
    tester,
  ) async {
    await pumpWave3Shell(
      tester,
      const Wave3CommunityLearningShell.rooms(showOfflineBanner: true),
      size: const Size(900, 2200),
    );

    expect(find.text('Rooms'), findsOneWidget);
    expect(find.text('Room replays'), findsOneWidget);
    expect(find.text('Shared states'), findsOneWidget);
    expect(
      find.text('Offline preview - community learning actions are paused.'),
      findsOneWidget,
    );

    expect(find.text('Base district template'), findsNothing);
    expect(find.text('Support group discovery'), findsNothing);
    expect(find.text('Course discovery'), findsNothing);
  });
}
