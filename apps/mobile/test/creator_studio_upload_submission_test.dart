import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/creator_studio/data/creator_upload_moderation_repository.dart';
import 'package:lifenest_mobile/features/creator_studio/models/creator_upload_moderation.dart';
import 'package:lifenest_mobile/features/creator_studio/screens/creator_studio_screen.dart';

void main() {
  Future<void> pumpCreatorStudio(
    WidgetTester tester, {
    CreatorUploadModerationRepository? moderationRepository,
  }) async {
    tester.view.physicalSize = const Size(1000, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: CreatorStudioScreen(moderationRepository: moderationRepository),
        ),
      ),
    );
  }

  testWidgets('creator studio exposes metadata-only upload locks', (
    tester,
  ) async {
    await pumpCreatorStudio(tester);

    expect(find.text('Creator Studio'), findsOneWidget);
    expect(find.text('Metadata only'), findsOneWidget);
    expect(find.text('Media intake'), findsOneWidget);
    expect(find.text('Not requested'), findsOneWidget);
    expect(find.text('Amplification locked'), findsOneWidget);
    expect(find.text('Draft'), findsWidgets);
    expect(find.text('Active'), findsOneWidget);
  });

  testWidgets('metadata submission queues human review without media', (
    tester,
  ) async {
    await pumpCreatorStudio(tester);

    await tester.tap(
      find.byKey(const ValueKey('creator-upload-submit-metadata')),
    );
    await tester.pump();

    expect(find.text('Checking metadata'), findsWidgets);

    await tester.pump(const Duration(milliseconds: 300));
    await tester.pump();

    expect(find.text('Queued for review'), findsWidgets);
    expect(
      find.text('Human review required before publishing'),
      findsOneWidget,
    );
    expect(find.text('Media upload deferred'), findsOneWidget);
    expect(find.text('Not requested'), findsOneWidget);
    expect(find.text('Complete'), findsNWidgets(2));
    expect(find.text('Active'), findsOneWidget);
    expect(find.text('Locked'), findsNWidgets(3));
  });

  testWidgets('health claim submissions route to medical review', (
    tester,
  ) async {
    await pumpCreatorStudio(tester);

    await tester.tap(find.byKey(const ValueKey('creator-health-claim-switch')));
    await tester.pump();
    await tester.tap(
      find.byKey(const ValueKey('creator-upload-submit-metadata')),
    );
    await tester.pump(const Duration(milliseconds: 300));
    await tester.pump();

    expect(find.text('Medical review required'), findsWidgets);
    expect(find.text('Health claim review required'), findsOneWidget);
    expect(find.text('Amplification locked'), findsWidgets);
    expect(find.text('Complete'), findsNWidgets(2));
    expect(find.text('Active'), findsOneWidget);
    expect(find.text('Locked'), findsNWidgets(3));
  });

  testWidgets('missing metadata stays in changes required state', (
    tester,
  ) async {
    await pumpCreatorStudio(tester);

    await tester.enterText(
      find.byKey(const ValueKey('creator-upload-title-field')),
      '',
    );
    await tester.enterText(
      find.byKey(const ValueKey('creator-upload-caption-field')),
      '',
    );
    await tester.tap(
      find.byKey(const ValueKey('creator-upload-submit-metadata')),
    );
    await tester.pump();

    expect(find.text('Changes required'), findsWidgets);
    expect(find.text('Add a title'), findsOneWidget);
    expect(find.text('Add a caption'), findsOneWidget);
  });

  testWidgets('moderation API failures keep metadata in safe local review', (
    tester,
  ) async {
    final repository = _FailingCreatorUploadModerationRepository();
    await pumpCreatorStudio(tester, moderationRepository: repository);

    await tester.tap(
      find.byKey(const ValueKey('creator-upload-submit-metadata')),
    );
    await tester.pump();

    expect(repository.submitted, isTrue);
    expect(find.text('Checking metadata'), findsWidgets);

    await tester.pump(const Duration(milliseconds: 300));
    await tester.pump();

    expect(find.text('Queued for review'), findsWidgets);
    expect(
      find.text('Human review required before publishing'),
      findsOneWidget,
    );
    expect(find.text('Media upload deferred'), findsOneWidget);
    expect(find.text('Amplification locked'), findsWidgets);
  });

  testWidgets(
    'creator media handoff surfaces retry-safe guidance when repository wiring is missing',
    (tester) async {
      await pumpCreatorStudio(tester);
      await tester.drag(
        find.byKey(const ValueKey('creator-studio-scroll')),
        const Offset(0, -1200),
      );
      await tester.pump(const Duration(milliseconds: 200));
      await tester.enterText(
        find.byKey(const ValueKey('creator-upload-creator-id-field')),
        'creator-preview-001',
      );
      await tester.enterText(
        find.byKey(const ValueKey('creator-upload-media-path-field')),
        r'C:\media\reel-preview.mp4',
      );

      await tester.tap(find.byKey(const ValueKey('creator-upload-media-button')));
      await tester.pump();

      expect(
        find.text(
          "Your creator account isn't ready for uploads yet. Please try again shortly.",
        ),
        findsOneWidget,
      );
      expect(find.text('Retry upload'), findsOneWidget);
      expect(find.text('Cancel'), findsOneWidget);
    },
  );
}

class _FailingCreatorUploadModerationRepository
    extends CreatorUploadModerationRepository {
  _FailingCreatorUploadModerationRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  bool submitted = false;

  @override
  Future<CreatorUploadModerationSubmission> submitMetadata(
    CreatorUploadMetadataSubmissionRequest request,
  ) async {
    submitted = true;
    throw StateError('moderation unavailable');
  }
}
