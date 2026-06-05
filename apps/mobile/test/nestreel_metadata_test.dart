import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/features/feed/data/nestreel_repository.dart';

void main() {
  test('NestReel feed item derives trust, confidence, and action metadata', () {
    final item = NestReelFeedItem.fromJson(_feedItemJson());

    expect(item.aiConfidence, 1);
    expect(item.trustMetadata.level, NestReelTrustLevel.verified);
    expect(item.trustMetadata.canAmplifySafely, isTrue);
    expect(item.aiConfidenceMetadata.level, NestReelAiConfidenceLevel.high);
    expect(item.aiConfidenceMetadata.shouldShowEscalation, isFalse);
    expect(item.actionMetadata.isActionEnabled('tip'), isTrue);
    expect(item.actionMetadata.disabledActions, isEmpty);
  });

  test('NestReel feed item honors backend metadata overrides', () {
    final item = NestReelFeedItem.fromJson({
      ..._feedItemJson(
        aiConfidence: 0.31,
        amplificationAllowed: false,
        healthClaimReviewRequired: true,
      ),
      'trust': {
        'level': 'limited',
        'label': 'Needs review',
        'signals': ['manual review'],
      },
      'aiConfidenceMetadata': {
        'confidence': 0.31,
        'level': 'low',
        'shouldShowEscalation': true,
        'signals': ['low agreement'],
      },
      'actionMetadata': {
        'enabledActions': ['save', 'support'],
        'disabledActions': ['tip', 'share'],
        'disabledReason': 'Review pending.',
        'canShare': false,
      },
    });

    expect(item.trustMetadata.level, NestReelTrustLevel.limited);
    expect(item.trustMetadata.label, 'Needs review');
    expect(item.trustMetadata.signals, ['manual review']);
    expect(item.aiConfidenceMetadata.level, NestReelAiConfidenceLevel.low);
    expect(item.aiConfidenceMetadata.shouldShowEscalation, isTrue);
    expect(item.actionMetadata.isActionEnabled('tip'), isFalse);
    expect(item.actionMetadata.disabledReason, 'Review pending.');
  });

  test('NestReel legacy rejected boost result exposes safe metadata', () {
    final result = NestReelActionResult.fromJson({
      'reelId': 'reel-1',
      'action': 'boost',
      'accepted': false,
      'visibility': _visibilityJson(ordering: 'not_publicly_amplified'),
      'moderation': _moderationJson(amplificationAllowed: false),
    });

    expect(result.actionMetadata.isActionEnabled('boost'), isFalse);
    expect(result.actionMetadata.disabledActions, contains('tip'));
  });
}

Map<String, Object?> _feedItemJson({
  double aiConfidence = 1.4,
  bool amplificationAllowed = true,
  bool healthClaimReviewRequired = false,
}) {
  return {
    'id': 'reel-1',
    'title': 'Hydration basics',
    'caption': 'Educational hydration reminder.',
    'category': 'vively',
    'adjacentCategory': 'fitcircle',
    'durationSeconds': 45,
    'creator': {
      'id': 'creator-1',
      'displayName': 'LifeNest educator',
      'trustTier': 'verified_educator',
      'verified': true,
    },
    'tags': ['education'],
    'thumbnailTone': 'sage',
    'aiConfidence': aiConfidence,
    'professionalEscalationAvailable': true,
    'moderation': _moderationJson(
      amplificationAllowed: amplificationAllowed,
      healthClaimReviewRequired: healthClaimReviewRequired,
    ),
    'visibility': _visibilityJson(),
  };
}

Map<String, Object?> _moderationJson({
  bool amplificationAllowed = true,
  bool healthClaimReviewRequired = false,
}) {
  return {
    'status': 'approved',
    'healthClaimReviewRequired': healthClaimReviewRequired,
    'amplificationAllowed': amplificationAllowed,
    'publicLabel': 'Trust reviewed',
  };
}

Map<String, Object?> _visibilityJson({
  String ordering = 'healthcare_safety_ranked',
}) {
  return {
    'poweredBy': 'nestpulse',
    'ordering': ordering,
  };
}
