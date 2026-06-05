import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/features/feed/ui/fyp_reels_shell.dart';
import 'package:lifenest_mobile/features/health_vault/health_vault.dart';
import 'package:lifenest_mobile/features/preview/ui/wave_preview_hub.dart';
import 'package:lifenest_mobile/features/wave3/ui/community_learning_shells.dart';
import 'package:lifenest_mobile/main.dart';

void main() {
  testWidgets('renders canonical shell destinations', (tester) async {
    await tester.pumpWidget(const LifeNestApp());

    expect(find.text('Home'), findsWidgets);
    expect(find.text('Districts'), findsWidgets);
    expect(find.text('Feed'), findsOneWidget);
    expect(find.text('Rooms'), findsOneWidget);
    expect(find.text('Profile'), findsOneWidget);
  });

  testWidgets('opens global search from header', (tester) async {
    await tester.pumpWidget(const LifeNestApp());

    await tester.tap(find.byTooltip('Search'));
    await tester.pumpAndSettle();

    expect(find.text('Global Search'), findsOneWidget);
    expect(find.text('Search LifeNest marketplace'), findsOneWidget);
  });

  testWidgets('opens health resources from the safety affordance', (
    tester,
  ) async {
    await tester.pumpWidget(const LifeNestApp());

    await tester.tap(find.byTooltip('Safety resources'));
    await tester.pumpAndSettle();

    expect(find.text('Safety resources'), findsOneWidget);
    expect(find.text('Health Vault'), findsOneWidget);
    expect(find.text('Awareness network'), findsOneWidget);

    await tester.tap(find.text('Health Vault'));
    await tester.pumpAndSettle();

    expect(find.byType(HealthVaultShell), findsOneWidget);
    expect(find.text('Private saved health context'), findsOneWidget);
  });

  testWidgets('switches active district from the district rail', (
    tester,
  ) async {
    await tester.pumpWidget(const LifeNestApp());

    await tester.tap(find.byIcon(Icons.grid_view_outlined));
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('district-tile-vively')), findsOneWidget);

    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('district-tile-herbalnest')),
      240,
      scrollable: find.byType(Scrollable).last,
    );
    await tester.tap(find.byKey(const ValueKey('district-tile-herbalnest')));
    await tester.pumpAndSettle();

    expect(find.text('Active'), findsOneWidget);

    await tester.tap(find.text('Home'));
    await tester.pumpAndSettle();

    expect(find.text('HerbalNest start here'), findsOneWidget);
  });

  testWidgets('opens the FYP shell from the feed destination', (tester) async {
    await tester.pumpWidget(const LifeNestApp());

    await tester.tap(find.text('Feed'));
    await tester.pumpAndSettle();

    expect(find.byType(FypReelsShell), findsOneWidget);
  });

  testWidgets('opens Wave 3 rooms and learning shell from rooms destination', (
    tester,
  ) async {
    await tester.pumpWidget(const LifeNestApp());

    await tester.tap(find.text('Rooms'));
    await tester.pumpAndSettle();

    expect(find.byType(Wave3CommunityLearningShell), findsOneWidget);
    expect(find.text('Community learning shells'), findsOneWidget);
  });

  testWidgets('opens Wave 4-6 preview hub from profile destination', (
    tester,
  ) async {
    await tester.pumpWidget(const LifeNestApp());

    await tester.tap(find.text('Profile'));
    await tester.pumpAndSettle();

    expect(find.byType(WavePreviewHub), findsOneWidget);
    expect(find.text('Account'), findsOneWidget);
    expect(find.text('Creator & Commerce'), findsOneWidget);
    expect(find.text('Healthcare'), findsOneWidget);
    expect(find.text('Operations'), findsOneWidget);
  });
}
