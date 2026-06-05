import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/creator_studio/data/creator_upload_moderation_repository.dart';
import 'package:lifenest_mobile/features/creator_studio/models/creator_upload_moderation.dart';

void main() {
  group('CreatorUploadModerationRepository', () {
    test(
      'posts metadata-only creator submissions to moderation endpoint',
      () async {
        final apiClient = _FakeApiClient(postBody: _submissionJson());
        final repository = CreatorUploadModerationRepository(apiClient);

        final submission = await repository.submitMetadata(
          const CreatorUploadMetadataSubmissionRequest(
            uploadId: ' draft-upload-1 ',
            creatorId: ' creator-1 ',
            title: ' Postnatal breathing reset ',
            caption: ' Gentle grounding before a live room. ',
            category: 'General wellness',
            district: 'vively',
            tags: <String>[' breathing ', '', 'postnatal'],
            declaresHealthClaim: true,
            visibility: 'private',
          ),
        );

        expect(
          apiClient.lastPostPath,
          LifeNestApiEndpoints.moderationCreatorUploadSubmissions,
        );

        final body = apiClient.lastPostBody as Map<String, Object?>;
        expect(body['uploadId'], 'draft-upload-1');
        expect(body['creatorId'], 'creator-1');
        expect(body['title'], 'Postnatal breathing reset');
        expect(body['caption'], 'Gentle grounding before a live room.');
        expect(body['tags'], <String>['breathing', 'postnatal']);
        expect(body['declaresHealthClaim'], isTrue);
        expect(body['visibility'], 'private');
        expect(body.containsKey('media'), isFalse);
        expect(body.containsKey('file'), isFalse);

        expect(
          submission.status,
          CreatorUploadSubmissionStatus.medicalReviewRequired,
        );
        expect(
          submission.reviewGate,
          CreatorUploadReviewGate.medicalSafetyReview,
        );
        expect(submission.metadataOnly, isTrue);
        expect(submission.mediaAccepted, isFalse);
        expect(submission.publishLocked, isTrue);
        expect(submission.amplificationLocked, isTrue);
        expect(submission.healthClaimReviewRequired, isTrue);
        expect(
          submission.healthClaimReviewStatus,
          CreatorUploadHealthClaimReviewStatus.reviewRequired,
        );
        expect(submission.requiredActionLabels, contains('Defer media upload'));
        expect(
          submission.safetyGuidance,
          'Hold for medical safety review before publishing or amplification.',
        );
      },
    );

    test('maps metadata changes into required action labels', () {
      final submission = CreatorUploadModerationSubmission.fromJson(
        _submissionJson(
          status: 'metadata_changes_required',
          reviewGate: 'metadata_changes',
          mediaUploadState: 'not_requested',
          reviewRequired: false,
          humanReviewRequired: false,
          healthClaimReviewRequired: false,
          requiredActions: <String>['title_required', 'caption_required'],
          publicGuidance:
              'Complete the required metadata before moderation intake.',
        ),
      );

      expect(submission.reviewGate, CreatorUploadReviewGate.metadataChanges);
      expect(submission.requiredActionLabels, <String>[
        'Add a title',
        'Add a caption',
      ]);
      expect(
        submission.healthClaimReviewStatus,
        CreatorUploadHealthClaimReviewStatus.notRequired,
      );
      expect(submission.publishLocked, isTrue);
      expect(submission.amplificationLocked, isTrue);
    });
  });
}

Map<String, Object?> _submissionJson({
  String status = 'medical_review_required',
  String reviewGate = 'medical_safety_review',
  String mediaUploadState = 'deferred_until_review',
  bool reviewRequired = true,
  bool humanReviewRequired = true,
  bool healthClaimReviewRequired = true,
  List<String> requiredActions = const <String>[
    'keep_private_until_review',
    'defer_media_upload',
    'medical_safety_review_required',
  ],
  String publicGuidance =
      'Hold for medical safety review before publishing or amplification.',
}) {
  return <String, Object?>{
    'resultType': 'creator_upload_metadata_submission',
    'submissionId': 'creator-upload-0001',
    'status': status,
    'reviewGate': reviewGate,
    'metadataOnly': true,
    'mediaAccepted': false,
    'mediaUploadState': mediaUploadState,
    'publishAllowed': false,
    'amplificationAllowed': false,
    'reviewRequired': reviewRequired,
    'humanReviewRequired': humanReviewRequired,
    'healthClaimReviewRequired': healthClaimReviewRequired,
    'safeResponseRequired': healthClaimReviewRequired,
    'moderationCaseId': 'mod-case-1',
    'severity': healthClaimReviewRequired ? 'medium' : 'low',
    'signalCodes': healthClaimReviewRequired
        ? const <String>['medical_health_claim']
        : const <String>[],
    'requiredActions': requiredActions,
    'publicGuidance': publicGuidance,
    'receivedAt': '2026-05-28T10:00:00.000Z',
  };
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({required this.postBody})
    : super(baseUri: Uri.parse('http://localhost/api'));

  final Object? postBody;
  String? lastPostPath;
  Object? lastPostBody;

  @override
  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    lastPostPath = path;
    lastPostBody = body;

    return ApiResponse(
      uri: Uri.parse('http://localhost/api$path'),
      statusCode: 201,
      headers: const <String, List<String>>{},
      body: postBody,
      rawBody: '',
    );
  }
}
