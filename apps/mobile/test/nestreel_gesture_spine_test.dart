import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/features/feed/gesture/nestreel_gesture_spine.dart';

void main() {
  const categories = [
    NestReelCategoryNode(id: 'vively', label: 'Wellness'),
    NestReelCategoryNode(id: 'medsphere', label: 'MedSphere'),
    NestReelCategoryNode(id: 'fitcircle', label: 'FitCircle'),
  ];

  test('NestReel spine keeps vertical moves bounded in category', () {
    final controller = NestReelSpineController(
      categories: categories,
      itemCounts: const {'vively': 2, 'medsphere': 1, 'fitcircle': 3},
      initialCategoryId: 'vively',
    );

    expect(controller.snapshot().positionLabel, 'Wellness reel 1 of 2');
    expect(
      controller.moveVertical(NestReelVerticalDirection.previous),
      isFalse,
    );
    expect(controller.moveVertical(NestReelVerticalDirection.next), isTrue);
    expect(controller.snapshot().positionLabel, 'Wellness reel 2 of 2');
    expect(controller.moveVertical(NestReelVerticalDirection.next), isFalse);
    expect(controller.snapshot().activeCategoryId, 'vively');

    expect(controller.moveHorizontal(NestReelHorizontalDirection.next), isTrue);
    expect(controller.snapshot().positionLabel, 'MedSphere reel 1 of 1');
    expect(
      controller.moveHorizontal(NestReelHorizontalDirection.previous),
      isTrue,
    );
    expect(controller.snapshot().positionLabel, 'Wellness reel 1 of 2');

    controller.dispose();
  });

  testWidgets(
    'NestReel gesture region handles swipes and reduced-motion semantics',
    (tester) async {
      final changes = <String>[];
      final mediaQuery = MediaQueryData.fromView(
        tester.view,
      ).copyWith(disableAnimations: true);

      await tester.pumpWidget(
        MaterialApp(
          home: MediaQuery(
            data: mediaQuery,
            child: Scaffold(
              body: Center(
                child: SizedBox(
                  width: 320,
                  height: 140,
                  child: NestReelGestureSpine(
                    categories: categories,
                    itemCounts: const {
                      'vively': 2,
                      'medsphere': 1,
                      'fitcircle': 1,
                    },
                    initialCategoryId: 'vively',
                    onChanged: (snapshot) {
                      changes.add(snapshot.positionLabel);
                    },
                    builder: (context, snapshot) {
                      return NestReelGestureStatusPanel(snapshot: snapshot);
                    },
                  ),
                ),
              ),
            ),
          ),
        ),
      );

      expect(find.text('Wellness reel 1 of 2'), findsOneWidget);
      expect(
        _semanticsLabelContaining(
          'Reduced motion static fallback active; no video playback',
        ),
        findsOneWidget,
      );

      await tester.drag(
        find.byType(NestReelGestureRegion),
        const Offset(0, -80),
      );
      await tester.pump();

      expect(find.text('Wellness reel 2 of 2'), findsOneWidget);
      expect(changes.last, 'Wellness reel 2 of 2');

      await tester.drag(
        find.byType(NestReelGestureRegion),
        const Offset(-90, 0),
      );
      await tester.pump();

      expect(find.text('MedSphere reel 1 of 1'), findsOneWidget);
      expect(changes.last, 'MedSphere reel 1 of 1');

      await tester.drag(
        find.byType(NestReelGestureRegion),
        const Offset(-90, 0),
      );
      await tester.pump();

      expect(find.text('FitCircle reel 1 of 1'), findsOneWidget);
      expect(changes.last, 'FitCircle reel 1 of 1');
    },
  );
}

Finder _semanticsLabelContaining(String labelPart) {
  return find.byWidgetPredicate(
    (widget) =>
        widget is Semantics &&
        (widget.properties.label ?? '').contains(labelPart),
  );
}
