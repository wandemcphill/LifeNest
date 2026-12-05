import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/feed/data/nestreel_repository.dart';
import 'package:lifenest_mobile/features/home/ui/home_feed_shell.dart';

void main() {
  testWidgets('home renders the repository story and save calls the repository', (
    tester,
  ) async {
    final repository = _FakeNestReels();

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: HomeFeedShell(
            activeDistrict: DistrictRegistry.vively,
            nestReelRepository: repository,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(repository.fetchCount, 1);
    expect(find.text('Clinic questions before a checkup'), findsOneWidget);
    expect(find.text('Dr. Test Creator'), findsOneWidget);
    expect(find.text('Vively start here'), findsNothing);
    expect(find.text('Recommended Courses'), findsNothing);

    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();

    expect(repository.saveCount, 1);
    expect(find.text('Saved'), findsOneWidget);
  });
}

class _FakeNestReels extends NestReelRepository {
  _FakeNestReels() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  int fetchCount = 0;
  int saveCount = 0;

  @override
  Future<NestReelFeedResponse> fetchFeed({
    String category = 'vively',
    String? cursor,
    int limit = 5,
  }) async {
    fetchCount += 1;
    return NestReelFeedResponse(
      strategy: 'vertical_contextual_continuity',
      category: category,
      generatedAt: '2026-12-01T00:00:00.000Z',
      maxDurationSeconds: 180,
      items: [
        NestReelFeedItem(
          id: 'reel-test-001',
          title: 'Clinic questions before a checkup',
          caption: 'A question, not a diagnosis.',
          category: category,
          adjacentCategory: 'thrivemen',
          durationSeconds: 72,
          creator: const NestReelCreatorSummary(
            id: 'creator-test-001',
            displayName: 'Dr. Test Creator',
            trustTier: 'verified_educator',
            verified: true,
          ),
          tags: const ['questions'],
          thumbnailTone: 'blue',
          aiConfidence: 0.84,
          professionalEscalationAvailable: true,
          moderation: const NestReelModerationSummary(
            status: 'approved',
            healthClaimReviewRequired: true,
            amplificationAllowed: true,
            publicLabel: 'Verified Educator',
          ),
          visibility: const NestReelVisibility(
            poweredBy: 'nestpulse',
            ordering: 'healthcare_safety_ranked',
          ),
        ),
      ],
    );
  }

  @override
  Future<NestReelActionResult> recordAction(
    String reelId, {
    required String action,
    num? amount,
    String? userId,
    NestReelActionAttempt? attempt,
  }) async {
    saveCount += 1;
    return NestReelActionResult(
      reelId: reelId,
      action: action,
      accepted: true,
      visibility: const NestReelVisibility(
        poweredBy: 'nestpulse',
        ordering: 'healthcare_safety_ranked',
      ),
      moderation: const NestReelModerationSummary(
        status: 'approved',
        healthClaimReviewRequired: true,
        amplificationAllowed: true,
        publicLabel: 'Verified Educator',
      ),
    );
  }
}
