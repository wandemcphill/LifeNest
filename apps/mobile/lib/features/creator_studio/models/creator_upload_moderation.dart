import '../../../core/network/api_json.dart';

enum CreatorUploadSubmissionStatus {
  metadataChangesRequired('metadata_changes_required'),
  moderatorReviewQueued('moderator_review_queued'),
  medicalReviewRequired('medical_review_required'),
  safetyEscalated('safety_escalated');

  final String wireName;

  const CreatorUploadSubmissionStatus(this.wireName);

  static CreatorUploadSubmissionStatus fromJson(Object? value) {
    final name = value?.toString();
    return CreatorUploadSubmissionStatus.values.firstWhere(
      (status) => status.wireName == name,
      orElse: () => CreatorUploadSubmissionStatus.moderatorReviewQueued,
    );
  }

  String get label {
    return switch (this) {
      CreatorUploadSubmissionStatus.metadataChangesRequired =>
        'Changes required',
      CreatorUploadSubmissionStatus.moderatorReviewQueued =>
        'Queued for review',
      CreatorUploadSubmissionStatus.medicalReviewRequired =>
        'Medical review required',
      CreatorUploadSubmissionStatus.safetyEscalated => 'Safety review required',
    };
  }
}

enum CreatorUploadReviewGate {
  metadataChanges('metadata_changes'),
  humanReview('human_review'),
  medicalSafetyReview('medical_safety_review'),
  crisisEscalation('crisis_escalation');

  final String wireName;

  const CreatorUploadReviewGate(this.wireName);

  static CreatorUploadReviewGate fromJson(Object? value) {
    final name = value?.toString();
    return CreatorUploadReviewGate.values.firstWhere(
      (gate) => gate.wireName == name,
      orElse: () => CreatorUploadReviewGate.humanReview,
    );
  }

  String get label {
    return switch (this) {
      CreatorUploadReviewGate.metadataChanges => 'Metadata changes',
      CreatorUploadReviewGate.humanReview => 'Human review',
      CreatorUploadReviewGate.medicalSafetyReview => 'Medical safety review',
      CreatorUploadReviewGate.crisisEscalation => 'Safety escalation',
    };
  }
}

enum CreatorUploadMediaUploadState {
  notRequested('not_requested'),
  deferredUntilReview('deferred_until_review');

  final String wireName;

  const CreatorUploadMediaUploadState(this.wireName);

  static CreatorUploadMediaUploadState fromJson(Object? value) {
    final name = value?.toString();
    return CreatorUploadMediaUploadState.values.firstWhere(
      (state) => state.wireName == name,
      orElse: () => CreatorUploadMediaUploadState.notRequested,
    );
  }

  String get label {
    return switch (this) {
      CreatorUploadMediaUploadState.notRequested => 'Not requested',
      CreatorUploadMediaUploadState.deferredUntilReview =>
        'Deferred until review',
    };
  }
}

enum CreatorUploadHealthClaimReviewStatus {
  notRequired('not_required'),
  reviewRequired('review_required'),
  cleared('cleared'),
  escalated('escalated');

  final String wireName;

  const CreatorUploadHealthClaimReviewStatus(this.wireName);

  static CreatorUploadHealthClaimReviewStatus fromJson(
    Object? value, {
    required bool reviewRequired,
    required CreatorUploadSubmissionStatus submissionStatus,
  }) {
    final name = value?.toString();
    final parsed = CreatorUploadHealthClaimReviewStatus.values.where(
      (status) => status.wireName == name,
    );
    if (parsed.isNotEmpty) {
      return parsed.first;
    }

    if (submissionStatus == CreatorUploadSubmissionStatus.safetyEscalated) {
      return CreatorUploadHealthClaimReviewStatus.escalated;
    }

    return reviewRequired
        ? CreatorUploadHealthClaimReviewStatus.reviewRequired
        : CreatorUploadHealthClaimReviewStatus.notRequired;
  }

  String get label {
    return switch (this) {
      CreatorUploadHealthClaimReviewStatus.notRequired => 'Not required',
      CreatorUploadHealthClaimReviewStatus.reviewRequired => 'Review required',
      CreatorUploadHealthClaimReviewStatus.cleared => 'Cleared',
      CreatorUploadHealthClaimReviewStatus.escalated => 'Escalated',
    };
  }
}

class CreatorUploadCaseSummary {
  const CreatorUploadCaseSummary({
    required this.id,
    required this.status,
    required this.content,
    required this.source,
  });

  final String id;
  final String status;
  final String content;
  final String source;

  factory CreatorUploadCaseSummary.fromJson(Map<String, Object?> json) {
    return CreatorUploadCaseSummary(
      id: ApiJson.stringValue(json['id']).trim(),
      status: ApiJson.stringValue(json['status']).trim(),
      content: ApiJson.stringValue(json['content']).trim(),
      source: ApiJson.stringValue(json['source']).trim(),
    );
  }
}

class CreatorUploadMetadataSubmissionRequest {
  final String? uploadId;
  final String? creatorId;
  final String? title;
  final String? caption;
  final String? category;
  final String? district;
  final List<String> tags;
  final List<String> healthClaims;
  final bool declaresHealthClaim;
  final String? visibility;

  const CreatorUploadMetadataSubmissionRequest({
    this.uploadId,
    this.creatorId,
    this.title,
    this.caption,
    this.category,
    this.district,
    this.tags = const <String>[],
    this.healthClaims = const <String>[],
    this.declaresHealthClaim = false,
    this.visibility,
  });

  Map<String, Object?> toJson() {
    final normalizedTags = _cleanList(tags);
    final normalizedHealthClaims = _cleanList(healthClaims);

    return <String, Object?>{
      if (_optionalText(uploadId) case final value?) 'uploadId': value,
      if (_optionalText(creatorId) case final value?) 'creatorId': value,
      if (_optionalText(title) case final value?) 'title': value,
      if (_optionalText(caption) case final value?) 'caption': value,
      if (_optionalText(category) case final value?) 'category': value,
      if (_optionalText(district) case final value?) 'district': value,
      if (normalizedTags.isNotEmpty) 'tags': normalizedTags,
      if (normalizedHealthClaims.isNotEmpty)
        'healthClaims': normalizedHealthClaims,
      'declaresHealthClaim': declaresHealthClaim,
      if (_optionalText(visibility) case final value?) 'visibility': value,
    };
  }

  static String? _optionalText(String? value) {
    final normalized = value?.trim();
    if (normalized == null || normalized.isEmpty) {
      return null;
    }

    return normalized;
  }

  static List<String> _cleanList(List<String> values) {
    return List<String>.unmodifiable(
      values.map((value) => value.trim()).where((value) => value.isNotEmpty),
    );
  }
}

class CreatorUploadModerationSubmission {
  final String resultType;
  final String submissionId;
  final CreatorUploadSubmissionStatus status;
  final CreatorUploadReviewGate reviewGate;
  final bool metadataOnly;
  final bool mediaAccepted;
  final CreatorUploadMediaUploadState mediaUploadState;
  final bool publishAllowed;
  final bool amplificationAllowed;
  final bool reviewRequired;
  final bool humanReviewRequired;
  final bool healthClaimReviewRequired;
  final CreatorUploadHealthClaimReviewStatus healthClaimReviewStatus;
  final bool safeResponseRequired;
  final String? moderationCaseId;
  final String severity;
  final List<String> signalCodes;
  final List<String> requiredActions;
  final String publicGuidance;
  final String receivedAt;

  const CreatorUploadModerationSubmission({
    required this.resultType,
    required this.submissionId,
    required this.status,
    required this.reviewGate,
    required this.metadataOnly,
    required this.mediaAccepted,
    required this.mediaUploadState,
    required this.publishAllowed,
    required this.amplificationAllowed,
    required this.reviewRequired,
    required this.humanReviewRequired,
    required this.healthClaimReviewRequired,
    required this.healthClaimReviewStatus,
    required this.safeResponseRequired,
    required this.moderationCaseId,
    required this.severity,
    required this.signalCodes,
    required this.requiredActions,
    required this.publicGuidance,
    required this.receivedAt,
  });

  factory CreatorUploadModerationSubmission.fromJson(Object? value) {
    final json = ApiJson.map(value);
    final status = CreatorUploadSubmissionStatus.fromJson(json['status']);
    final healthClaimReviewRequired = ApiJson.boolValue(
      json['healthClaimReviewRequired'],
    );

    return CreatorUploadModerationSubmission(
      resultType: ApiJson.stringValue(
        json['resultType'],
        'creator_upload_metadata_submission',
      ),
      submissionId: ApiJson.stringValue(json['submissionId']),
      status: status,
      reviewGate: CreatorUploadReviewGate.fromJson(json['reviewGate']),
      metadataOnly: ApiJson.boolValue(json['metadataOnly'], true),
      mediaAccepted: ApiJson.boolValue(json['mediaAccepted']),
      mediaUploadState: CreatorUploadMediaUploadState.fromJson(
        json['mediaUploadState'],
      ),
      publishAllowed: ApiJson.boolValue(json['publishAllowed']),
      amplificationAllowed: ApiJson.boolValue(json['amplificationAllowed']),
      reviewRequired: ApiJson.boolValue(json['reviewRequired']),
      humanReviewRequired: ApiJson.boolValue(json['humanReviewRequired']),
      healthClaimReviewRequired: healthClaimReviewRequired,
      healthClaimReviewStatus: CreatorUploadHealthClaimReviewStatus.fromJson(
        json['healthClaimReviewStatus'],
        reviewRequired: healthClaimReviewRequired,
        submissionStatus: status,
      ),
      safeResponseRequired: ApiJson.boolValue(json['safeResponseRequired']),
      moderationCaseId: ApiJson.optionalString(json['moderationCaseId']),
      severity: ApiJson.stringValue(json['severity'], 'low'),
      signalCodes: ApiJson.stringList(json['signalCodes']),
      requiredActions: ApiJson.stringList(json['requiredActions']),
      publicGuidance: ApiJson.stringValue(
        json['publicGuidance'],
        _fallbackGuidance(status),
      ),
      receivedAt: ApiJson.stringValue(json['receivedAt']),
    );
  }

  bool get publishLocked => !publishAllowed;

  bool get amplificationLocked => !amplificationAllowed;

  bool get gatedForReview => reviewRequired || publishLocked;

  String get safetyGuidance => publicGuidance;

  List<String> get requiredActionLabels {
    return List<String>.unmodifiable(requiredActions.map(_actionLabel));
  }

  static String _fallbackGuidance(CreatorUploadSubmissionStatus status) {
    return switch (status) {
      CreatorUploadSubmissionStatus.metadataChangesRequired =>
        'Complete the required metadata before moderation intake.',
      CreatorUploadSubmissionStatus.moderatorReviewQueued =>
        'Queued for human review; publishing and amplification stay locked.',
      CreatorUploadSubmissionStatus.medicalReviewRequired =>
        'Hold for medical safety review before publishing or amplification.',
      CreatorUploadSubmissionStatus.safetyEscalated =>
        'Hold publishing, route to safety review, and show crisis or emergency-care guidance if needed.',
    };
  }

  static String _actionLabel(String action) {
    return switch (action) {
      'title_required' => 'Add a title',
      'caption_required' => 'Add a caption',
      'title_too_long' => 'Shorten the title',
      'caption_too_long' => 'Shorten the caption',
      'too_many_tags' => 'Use fewer tags',
      'tag_too_long' => 'Shorten tags',
      'too_many_health_claims' => 'Use fewer health claims',
      'keep_private_until_review' => 'Keep private until review',
      'defer_media_upload' => 'Defer media upload',
      'medical_safety_review_required' => 'Medical safety review required',
      'safe_response_required' => 'Safety guidance required',
      'urgent_safety_triage' => 'Urgent safety triage',
      _ =>
        action
            .split('_')
            .where((part) => part.isNotEmpty)
            .map((part) => '${part[0].toUpperCase()}${part.substring(1)}')
            .join(' '),
    };
  }
}
