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

  testWidgets('metadata submission fails closed without moderation repository', (
    tester,
  ) async {
    await pumpCreatorStudio(tester);

    await tester.enterText(
      find.byKey(const ValueKey('creator-upload-title-field')),
      'Evening stretch reset',
    );
    await tester.enterText(
      find.byKey(const ValueKey('creator-upload-caption-field')),
      'A calm creator note for grounding before a live room.',
    );
    await tester.tap(
      find.byKey(const ValueKey('creator-upload-submit-metadata')),
    );
    await tester.pump();

    expect(find.text('Changes required'), findsWidgets);
    expect(find.text('Moderation intake is unavailable'), findsOneWidget);
    expect(find.text('No local submission id was invented'), findsOneWidget);
  });

  testWidgets('health claim submissions still fail closed without repository', (
    tester,
  ) async {
    await pumpCreatorStudio(tester);

    await tester.enterText(
      find.byKey(const ValueKey('creator-upload-title-field')),
      'Evening stretch reset',
    );
    await tester.enterText(
      find.byKey(const ValueKey('creator-upload-caption-field')),
      'A calm creator note for grounding before a live room.',
    );
    await tester.tap(find.byKey(const ValueKey('creator-health-claim-switch')));
    await tester.pump();
    await tester.tap(
      find.byKey(const ValueKey('creator-upload-submit-metadata')),
    );
    await tester.pump();

    expect(find.text('Changes required'), findsWidgets);
    expect(find.text('Moderation intake is unavailable'), findsOneWidget);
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

  testWidgets('moderation API failures fail closed without invented ids', (
    tester,
  ) async {
    final repository = _FailingCreatorUploadModerationRepository();
    await pumpCreatorStudio(tester, moderationRepository: repository);

    await tester.enterText(
      find.byKey(const ValueKey('creator-upload-title-field')),
      'Evening stretch reset',
    );
    await tester.enterText(
      find.byKey(const ValueKey('creator-upload-caption-field')),
      'A calm creator note for grounding before a live room.',
    );
    await tester.tap(
      find.byKey(const ValueKey('creator-upload-submit-metadata')),
    );
    await tester.pump();

    expect(repository.submitted, isTrue);

    await tester.pumpAndSettle();

    expect(find.text('Changes required'), findsWidgets);
    expect(find.text('Moderation intake is unavailable'), findsOneWidget);
    expect(find.text('No local submission id was invented'), findsOneWidget);
  });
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
