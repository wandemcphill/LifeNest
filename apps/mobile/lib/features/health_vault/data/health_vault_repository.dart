import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class HealthVaultRepository {
  static const String snapshotPath = LifeNestApiEndpoints.healthVaultSnapshot;
  static const String policyPath = LifeNestApiEndpoints.healthVaultPolicy;
  static const String savedReelsPath =
      LifeNestApiEndpoints.healthVaultSavedReels;
  static const String aiExplanationsPath =
      LifeNestApiEndpoints.healthVaultAiExplanations;
  static const String reportsPath = LifeNestApiEndpoints.healthVaultReports;
  static const String milestonesPath =
      LifeNestApiEndpoints.healthVaultMilestones;

  final ApiClient _apiClient;
  final HealthVaultSnapshotCache _cache;

  HealthVaultRepository(this._apiClient, {HealthVaultSnapshotCache? cache})
    : _cache = cache ?? HealthVaultSnapshotCache();

  Future<HealthVaultSnapshot> fetchSnapshot() async {
    final response = await _apiClient.get(snapshotPath);
    return HealthVaultSnapshot.fromJson(ApiJson.map(response.body));
  }

  Future<HealthVaultSnapshot> fetchSnapshotWithFallback({
    HealthVaultSnapshot? fallback,
  }) async {
    try {
      final snapshot = await fetchSnapshot();
      _cache.write(snapshot);
      return snapshot;
    } catch (_) {
      final cached = _cache.read();
      if (cached != null) {
        return HealthVaultSnapshot.cachedFrom(
          cached,
          reason: 'repository_unavailable',
        );
      }

      return HealthVaultSnapshot.offlineFallback(
        fallback ?? HealthVaultSnapshot.empty(),
        reason: 'repository_unavailable',
      );
    }
  }

  Future<HealthVaultPolicyBundle> fetchPolicy() async {
    final response = await _apiClient.get(policyPath);
    return HealthVaultPolicyBundle.fromJson(ApiJson.map(response.body));
  }

  Future<HealthVaultSavedReel> saveReel(CreateSavedReelInput input) async {
    final response = await _apiClient.post(
      savedReelsPath,
      body: input.toJson(),
    );
    return HealthVaultSavedReel.fromJson(ApiJson.map(response.body));
  }

  Future<void> removeSavedReel(String id) async {
    await _apiClient.delete(LifeNestApiEndpoints.healthVaultSavedReel(id));
  }

  Future<void> removeSavedAiExplanation(String id) async {
    await _apiClient.delete(
      '$aiExplanationsPath/${Uri.encodeComponent(id)}',
    );
  }

  Future<HealthVaultSavedAiExplanation> saveAiExplanation(
    CreateSavedAiExplanationInput input,
  ) async {
    final response = await _apiClient.post(
      aiExplanationsPath,
      body: input.toJson(),
    );
    return HealthVaultSavedAiExplanation.fromJson(ApiJson.map(response.body));
  }

  Future<void> removeReportMetadata(String id) async {
    await _apiClient.delete(
      '$reportsPath/${Uri.encodeComponent(id)}',
    );
  }

  Future<HealthVaultReportMetadataEntry> addReportMetadata(
    CreateReportMetadataInput input,
  ) async {
    final response = await _apiClient.post(reportsPath, body: input.toJson());
    return HealthVaultReportMetadataEntry.fromJson(ApiJson.map(response.body));
  }

  Future<void> removeMilestone(String id) async {
    await _apiClient.delete(
      '$milestonesPath/${Uri.encodeComponent(id)}',
    );
  }

  Future<HealthVaultMilestone> addMilestone(CreateMilestoneInput input) async {
    final response = await _apiClient.post(
      milestonesPath,
      body: input.toJson(),
    );
    return HealthVaultMilestone.fromJson(ApiJson.map(response.body));
  }
}

class HealthVaultSnapshotCache {
  HealthVaultSnapshot? _snapshot;

  HealthVaultSnapshot? read() {
    final snapshot = _snapshot;
    return snapshot == null ? null : HealthVaultSnapshot.cachedFrom(snapshot);
  }

  void write(HealthVaultSnapshot snapshot) {
    _snapshot = HealthVaultSnapshot.liveFrom(snapshot);
  }

  void clear() {
    _snapshot = null;
  }
}

enum HealthVaultSnapshotReliability { live, cached, offlineFallback }

class HealthVaultSnapshot {
  final String generatedAt;
  final HealthVaultPolicy policy;
  final HealthVaultSafetyNotice safety;
  final HealthVaultCounts counts;
  final List<HealthVaultSavedReel> savedReels;
  final List<HealthVaultSavedAiExplanation> savedAiExplanations;
  final List<HealthVaultReportMetadataEntry> reportMetadataEntries;
  final List<HealthVaultMilestone> milestones;
  final HealthVaultSnapshotReliability reliability;
  final String? fallbackReason;

  const HealthVaultSnapshot({
    required this.generatedAt,
    required this.policy,
    required this.safety,
    required this.counts,
    required this.savedReels,
    required this.savedAiExplanations,
    required this.reportMetadataEntries,
    required this.milestones,
    this.reliability = HealthVaultSnapshotReliability.live,
    this.fallbackReason,
  });

  factory HealthVaultSnapshot.fromJson(Map<String, Object?> json) {
    return HealthVaultSnapshot(
      generatedAt: ApiJson.stringValue(json['generatedAt']),
      policy: HealthVaultPolicy.fromJson(ApiJson.map(json['policy'])),
      safety: HealthVaultSafetyNotice.fromJson(ApiJson.map(json['safety'])),
      counts: HealthVaultCounts.fromJson(ApiJson.map(json['counts'])),
      savedReels: ApiJson.mapList(
        json['savedReels'],
      ).map(HealthVaultSavedReel.fromJson).toList(growable: false),
      savedAiExplanations: ApiJson.mapList(
        json['savedAiExplanations'],
      ).map(HealthVaultSavedAiExplanation.fromJson).toList(growable: false),
      reportMetadataEntries: ApiJson.mapList(
        json['reportMetadataEntries'],
      ).map(HealthVaultReportMetadataEntry.fromJson).toList(growable: false),
      milestones: ApiJson.mapList(
        json['milestones'],
      ).map(HealthVaultMilestone.fromJson).toList(growable: false),
    );
  }

  factory HealthVaultSnapshot.liveFrom(HealthVaultSnapshot snapshot) {
    return snapshot.copyWith(
      reliability: HealthVaultSnapshotReliability.live,
      fallbackReason: null,
    );
  }

  factory HealthVaultSnapshot.cachedFrom(
    HealthVaultSnapshot snapshot, {
    String? reason,
  }) {
    return snapshot.copyWith(
      reliability: HealthVaultSnapshotReliability.cached,
      fallbackReason: reason ?? snapshot.fallbackReason,
    );
  }

  factory HealthVaultSnapshot.offlineFallback(
    HealthVaultSnapshot snapshot, {
    String? reason,
  }) {
    return snapshot.copyWith(
      reliability: HealthVaultSnapshotReliability.offlineFallback,
      fallbackReason: reason ?? snapshot.fallbackReason,
    );
  }

  factory HealthVaultSnapshot.demo() {
    const policy = HealthVaultPolicy(
      classification: 'health_sensitive',
      persistence: 'in_memory_until_restart',
      defaultVisibility: 'private',
      fileBodiesStored: false,
      extractedReportValuesStored: false,
      diagnosticUseAllowed: false,
      sharingRequiresExplicitConsent: true,
    );
    const safety = HealthVaultSafetyNotice(
      diagnosticLanguageAllowed: false,
      emergencyUseAllowed: false,
      aiExplanationsRequireConfidenceLabel: true,
      professionalEscalationCopy:
          'For symptoms, urgent concerns, medication, diagnosis, or treatment decisions, contact a qualified professional or local emergency services.',
    );
    const savedReels = [
      HealthVaultSavedReel(
        id: 'seed-reel-blood-pressure-questions',
        reelId: 'reel-vively-blood-pressure',
        title: 'Blood pressure signs worth checking',
        creatorName: 'Dr. Amara Nwosu',
        district: 'vively',
        tags: ['education', 'questions', 'clinic-check'],
        savedAt: '2026-05-20T09:00:00.000Z',
        source: 'nestreel',
        safetyLabel: 'education_only',
        privacy: HealthVaultRecordPrivacy(
          visibility: 'private',
          containsPhi: false,
          shareableByDefault: false,
          diagnosticUseAllowed: false,
        ),
      ),
    ];
    const explanations = [
      HealthVaultSavedAiExplanation(
        id: 'seed-ai-hydration-context',
        explanationId: 'ai-exp-hydration-context',
        sourceType: 'reel',
        sourceId: 'reel-vively-hydration',
        promptSummary: 'Hydration reminder context',
        explanationSummary:
            'General education about hydration reminders, rest, and when a professional check-in may be appropriate.',
        confidenceLabel: 'medium',
        clinicianReviewRecommended: true,
        savedAt: '2026-05-21T13:30:00.000Z',
        tags: ['education', 'ai-summary'],
        safetyLabel: 'ai_explanation_not_medical_advice',
        privacy: HealthVaultRecordPrivacy(
          visibility: 'private',
          containsPhi: true,
          shareableByDefault: false,
          diagnosticUseAllowed: false,
        ),
      ),
    ];
    const reports = [
      HealthVaultReportMetadataEntry(
        id: 'seed-report-annual-labs',
        displayName: 'Annual lab report metadata',
        reportKind: 'lab_result',
        issuerName: 'Mainland Diagnostics',
        documentDate: '2026-05-08T00:00:00.000Z',
        uploadedAt: '2026-05-22T10:15:00.000Z',
        status: 'metadata_only',
        file: HealthVaultReportFileMetadata(
          fileName: 'annual-labs.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: 184320,
          checksum: null,
        ),
        contentStored: false,
        extractedValuesStored: false,
        privacy: HealthVaultRecordPrivacy(
          visibility: 'private',
          containsPhi: true,
          shareableByDefault: false,
          diagnosticUseAllowed: false,
        ),
      ),
    ];
    const milestones = [
      HealthVaultMilestone(
        id: 'seed-milestone-wellness-check',
        title: 'Wellness check booked',
        category: 'appointment',
        status: 'planned',
        occurredAt: null,
        dueAt: '2026-06-03T09:30:00.000Z',
        noteSummary: 'Bring saved questions and report metadata.',
        createdAt: '2026-05-22T10:20:00.000Z',
        privacy: HealthVaultRecordPrivacy(
          visibility: 'private',
          containsPhi: true,
          shareableByDefault: false,
          diagnosticUseAllowed: false,
        ),
      ),
    ];

    return HealthVaultSnapshot(
      generatedAt: '2026-05-27T00:00:00.000Z',
      policy: policy,
      safety: safety,
      counts: HealthVaultCounts(
        savedReels: savedReels.length,
        savedAiExplanations: explanations.length,
        reportMetadataEntries: reports.length,
        milestones: milestones.length,
      ),
      savedReels: savedReels,
      savedAiExplanations: explanations,
      reportMetadataEntries: reports,
      milestones: milestones,
      reliability: HealthVaultSnapshotReliability.offlineFallback,
      fallbackReason: 'demo_seed',
    );
  }

  factory HealthVaultSnapshot.empty() {
    return HealthVaultSnapshot(
      generatedAt: '',
      policy: const HealthVaultPolicy(
        classification: 'health_sensitive',
        persistence: 'in_memory_until_restart',
        defaultVisibility: 'private',
        fileBodiesStored: false,
        extractedReportValuesStored: false,
        diagnosticUseAllowed: false,
        sharingRequiresExplicitConsent: true,
      ),
      safety: const HealthVaultSafetyNotice(
        diagnosticLanguageAllowed: false,
        emergencyUseAllowed: false,
        aiExplanationsRequireConfidenceLabel: true,
        professionalEscalationCopy:
            'Saved context stays private. This vault does not diagnose.',
      ),
      counts: const HealthVaultCounts(
        savedReels: 0,
        savedAiExplanations: 0,
        reportMetadataEntries: 0,
        milestones: 0,
      ),
      savedReels: const [],
      savedAiExplanations: const [],
      reportMetadataEntries: const [],
      milestones: const [],
    );
  }

  bool get isCached => reliability == HealthVaultSnapshotReliability.cached;

  bool get isOfflineFallback =>
      reliability == HealthVaultSnapshotReliability.offlineFallback;

  bool get usesOfflineResilience => isCached || isOfflineFallback;

  bool get keepsReportBodiesOutOfSnapshots =>
      policy.reportBodiesExcluded &&
      policy.reportValuesExcluded &&
      reportMetadataEntries.every((entry) => entry.storesOnlyMetadata);

  bool get nonDiagnosticUseOnly =>
      policy.nonDiagnosticOnly &&
      !safety.diagnosticLanguageAllowed &&
      reportMetadataEntries.every((entry) => entry.privacy.nonDiagnosticOnly);

  String get resilienceLabel {
    return switch (reliability) {
      HealthVaultSnapshotReliability.live => 'Live data cached',
      HealthVaultSnapshotReliability.cached => 'Cached snapshot',
      HealthVaultSnapshotReliability.offlineFallback => 'Offline fallback',
    };
  }

  String get resilienceDescription {
    return switch (reliability) {
      HealthVaultSnapshotReliability.live =>
        'Repository data is available and the safe snapshot can be reused while offline.',
      HealthVaultSnapshotReliability.cached =>
        'Showing the last hydrated safe snapshot while the repository is unavailable.',
      HealthVaultSnapshotReliability.offlineFallback =>
        'Showing bundled safe Health Vault context until repository data returns.',
    };
  }

  HealthVaultSnapshot copyWith({
    String? generatedAt,
    HealthVaultPolicy? policy,
    HealthVaultSafetyNotice? safety,
    HealthVaultCounts? counts,
    List<HealthVaultSavedReel>? savedReels,
    List<HealthVaultSavedAiExplanation>? savedAiExplanations,
    List<HealthVaultReportMetadataEntry>? reportMetadataEntries,
    List<HealthVaultMilestone>? milestones,
    HealthVaultSnapshotReliability? reliability,
    Object? fallbackReason = _sentinel,
  }) {
    return HealthVaultSnapshot(
      generatedAt: generatedAt ?? this.generatedAt,
      policy: policy ?? this.policy,
      safety: safety ?? this.safety,
      counts: counts ?? this.counts,
      savedReels: List<HealthVaultSavedReel>.unmodifiable(
        savedReels ?? this.savedReels,
      ),
      savedAiExplanations: List<HealthVaultSavedAiExplanation>.unmodifiable(
        savedAiExplanations ?? this.savedAiExplanations,
      ),
      reportMetadataEntries: List<HealthVaultReportMetadataEntry>.unmodifiable(
        reportMetadataEntries ?? this.reportMetadataEntries,
      ),
      milestones: List<HealthVaultMilestone>.unmodifiable(
        milestones ?? this.milestones,
      ),
      reliability: reliability ?? this.reliability,
      fallbackReason: fallbackReason == _sentinel
          ? this.fallbackReason
          : fallbackReason as String?,
    );
  }
}

const Object _sentinel = Object();

class HealthVaultPolicyBundle {
  final HealthVaultPolicy policy;
  final HealthVaultSafetyNotice safety;

  const HealthVaultPolicyBundle({required this.policy, required this.safety});

  factory HealthVaultPolicyBundle.fromJson(Map<String, Object?> json) {
    return HealthVaultPolicyBundle(
      policy: HealthVaultPolicy.fromJson(ApiJson.map(json['policy'])),
      safety: HealthVaultSafetyNotice.fromJson(ApiJson.map(json['safety'])),
    );
  }
}

class HealthVaultPolicy {
  final String classification;
  final String persistence;
  final String defaultVisibility;
  final bool fileBodiesStored;
  final bool extractedReportValuesStored;
  final bool diagnosticUseAllowed;
  final bool sharingRequiresExplicitConsent;

  const HealthVaultPolicy({
    required this.classification,
    required this.persistence,
    required this.defaultVisibility,
    required this.fileBodiesStored,
    required this.extractedReportValuesStored,
    required this.diagnosticUseAllowed,
    required this.sharingRequiresExplicitConsent,
  });

  factory HealthVaultPolicy.fromJson(Map<String, Object?> json) {
    return HealthVaultPolicy(
      classification: ApiJson.stringValue(
        json['classification'],
        'health_sensitive',
      ),
      persistence: ApiJson.stringValue(
        json['persistence'],
        'in_memory_until_restart',
      ),
      defaultVisibility: ApiJson.stringValue(
        json['defaultVisibility'],
        'private',
      ),
      fileBodiesStored: ApiJson.boolValue(json['fileBodiesStored']),
      extractedReportValuesStored: ApiJson.boolValue(
        json['extractedReportValuesStored'],
      ),
      diagnosticUseAllowed: ApiJson.boolValue(json['diagnosticUseAllowed']),
      sharingRequiresExplicitConsent: ApiJson.boolValue(
        json['sharingRequiresExplicitConsent'],
        true,
      ),
    );
  }

  bool get privateByDefault =>
      _normalizedHealthVaultToken(defaultVisibility) == 'private';

  bool get reportBodiesExcluded => !fileBodiesStored;

  bool get reportValuesExcluded => !extractedReportValuesStored;

  bool get nonDiagnosticOnly => !diagnosticUseAllowed;

  String get visibilityLabel => _readableHealthVaultToken(defaultVisibility);
}

class HealthVaultSafetyNotice {
  final bool diagnosticLanguageAllowed;
  final bool emergencyUseAllowed;
  final bool aiExplanationsRequireConfidenceLabel;
  final String professionalEscalationCopy;

  const HealthVaultSafetyNotice({
    required this.diagnosticLanguageAllowed,
    required this.emergencyUseAllowed,
    required this.aiExplanationsRequireConfidenceLabel,
    required this.professionalEscalationCopy,
  });

  factory HealthVaultSafetyNotice.fromJson(Map<String, Object?> json) {
    return HealthVaultSafetyNotice(
      diagnosticLanguageAllowed: ApiJson.boolValue(
        json['diagnosticLanguageAllowed'],
      ),
      emergencyUseAllowed: ApiJson.boolValue(json['emergencyUseAllowed']),
      aiExplanationsRequireConfidenceLabel: ApiJson.boolValue(
        json['aiExplanationsRequireConfidenceLabel'],
        true,
      ),
      professionalEscalationCopy: ApiJson.stringValue(
        json['professionalEscalationCopy'],
      ),
    );
  }
}

class HealthVaultCounts {
  final int savedReels;
  final int savedAiExplanations;
  final int reportMetadataEntries;
  final int milestones;

  const HealthVaultCounts({
    required this.savedReels,
    required this.savedAiExplanations,
    required this.reportMetadataEntries,
    required this.milestones,
  });

  factory HealthVaultCounts.fromJson(Map<String, Object?> json) {
    return HealthVaultCounts(
      savedReels: ApiJson.intValue(json['savedReels']),
      savedAiExplanations: ApiJson.intValue(json['savedAiExplanations']),
      reportMetadataEntries: ApiJson.intValue(json['reportMetadataEntries']),
      milestones: ApiJson.intValue(json['milestones']),
    );
  }
}

class HealthVaultRecordPrivacy {
  final String visibility;
  final bool containsPhi;
  final bool shareableByDefault;
  final bool diagnosticUseAllowed;

  const HealthVaultRecordPrivacy({
    required this.visibility,
    required this.containsPhi,
    required this.shareableByDefault,
    required this.diagnosticUseAllowed,
  });

  factory HealthVaultRecordPrivacy.fromJson(Map<String, Object?> json) {
    return HealthVaultRecordPrivacy(
      visibility: ApiJson.stringValue(json['visibility'], 'private'),
      containsPhi: ApiJson.boolValue(json['containsPhi']),
      shareableByDefault: ApiJson.boolValue(json['shareableByDefault']),
      diagnosticUseAllowed: ApiJson.boolValue(json['diagnosticUseAllowed']),
    );
  }

  bool get requiresConsentBeforeSharing => !shareableByDefault;

  bool get nonDiagnosticOnly => !diagnosticUseAllowed;

  String get visibilityLabel => _readableHealthVaultToken(visibility);
}

class HealthVaultSavedReel {
  final String id;
  final String reelId;
  final String title;
  final String creatorName;
  final String district;
  final List<String> tags;
  final String savedAt;
  final String source;
  final String safetyLabel;
  final HealthVaultRecordPrivacy privacy;

  const HealthVaultSavedReel({
    required this.id,
    required this.reelId,
    required this.title,
    required this.creatorName,
    required this.district,
    required this.tags,
    required this.savedAt,
    required this.source,
    required this.safetyLabel,
    required this.privacy,
  });

  factory HealthVaultSavedReel.fromJson(Map<String, Object?> json) {
    return HealthVaultSavedReel(
      id: ApiJson.stringValue(json['id']),
      reelId: ApiJson.stringValue(json['reelId']),
      title: ApiJson.stringValue(json['title']),
      creatorName: ApiJson.stringValue(json['creatorName']),
      district: ApiJson.stringValue(json['district'], 'vively'),
      tags: ApiJson.stringList(json['tags']),
      savedAt: ApiJson.stringValue(json['savedAt']),
      source: ApiJson.stringValue(json['source'], 'nestreel'),
      safetyLabel: ApiJson.stringValue(json['safetyLabel'], 'education_only'),
      privacy: HealthVaultRecordPrivacy.fromJson(ApiJson.map(json['privacy'])),
    );
  }
}

class HealthVaultSavedAiExplanation {
  final String id;
  final String explanationId;
  final String sourceType;
  final String? sourceId;
  final String promptSummary;
  final String explanationSummary;
  final String confidenceLabel;
  final bool clinicianReviewRecommended;
  final String savedAt;
  final List<String> tags;
  final String safetyLabel;
  final HealthVaultRecordPrivacy privacy;

  const HealthVaultSavedAiExplanation({
    required this.id,
    required this.explanationId,
    required this.sourceType,
    required this.promptSummary,
    required this.explanationSummary,
    required this.confidenceLabel,
    required this.clinicianReviewRecommended,
    required this.savedAt,
    required this.tags,
    required this.safetyLabel,
    required this.privacy,
    this.sourceId,
  });

  factory HealthVaultSavedAiExplanation.fromJson(Map<String, Object?> json) {
    return HealthVaultSavedAiExplanation(
      id: ApiJson.stringValue(json['id']),
      explanationId: ApiJson.stringValue(json['explanationId']),
      sourceType: ApiJson.stringValue(json['sourceType'], 'general'),
      sourceId: ApiJson.optionalString(json['sourceId']),
      promptSummary: ApiJson.stringValue(json['promptSummary']),
      explanationSummary: ApiJson.stringValue(json['explanationSummary']),
      confidenceLabel: ApiJson.stringValue(json['confidenceLabel'], 'low'),
      clinicianReviewRecommended: ApiJson.boolValue(
        json['clinicianReviewRecommended'],
        true,
      ),
      savedAt: ApiJson.stringValue(json['savedAt']),
      tags: ApiJson.stringList(json['tags']),
      safetyLabel: ApiJson.stringValue(
        json['safetyLabel'],
        'ai_explanation_not_medical_advice',
      ),
      privacy: HealthVaultRecordPrivacy.fromJson(ApiJson.map(json['privacy'])),
    );
  }
}

class HealthVaultReportFileMetadata {
  final String fileName;
  final String mimeType;
  final int fileSizeBytes;
  final String? checksum;

  const HealthVaultReportFileMetadata({
    required this.fileName,
    required this.mimeType,
    required this.fileSizeBytes,
    this.checksum,
  });

  factory HealthVaultReportFileMetadata.fromJson(Map<String, Object?> json) {
    return HealthVaultReportFileMetadata(
      fileName: ApiJson.stringValue(json['fileName']),
      mimeType: ApiJson.stringValue(json['mimeType']),
      fileSizeBytes: ApiJson.intValue(json['fileSizeBytes']),
      checksum: ApiJson.optionalString(json['checksum']),
    );
  }
}

class HealthVaultReportMetadataEntry {
  final String id;
  final String displayName;
  final String reportKind;
  final String? issuerName;
  final String? documentDate;
  final String uploadedAt;
  final String status;
  final HealthVaultReportFileMetadata file;
  final bool contentStored;
  final bool extractedValuesStored;
  final HealthVaultRecordPrivacy privacy;

  const HealthVaultReportMetadataEntry({
    required this.id,
    required this.displayName,
    required this.reportKind,
    required this.uploadedAt,
    required this.status,
    required this.file,
    required this.contentStored,
    required this.extractedValuesStored,
    required this.privacy,
    this.issuerName,
    this.documentDate,
  });

  factory HealthVaultReportMetadataEntry.fromJson(Map<String, Object?> json) {
    return HealthVaultReportMetadataEntry(
      id: ApiJson.stringValue(json['id']),
      displayName: ApiJson.stringValue(json['displayName']),
      reportKind: ApiJson.stringValue(json['reportKind'], 'other'),
      issuerName: ApiJson.optionalString(json['issuerName']),
      documentDate: ApiJson.optionalString(json['documentDate']),
      uploadedAt: ApiJson.stringValue(json['uploadedAt']),
      status: ApiJson.stringValue(json['status'], 'metadata_only'),
      file: HealthVaultReportFileMetadata.fromJson(ApiJson.map(json['file'])),
      contentStored: ApiJson.boolValue(json['contentStored']),
      extractedValuesStored: ApiJson.boolValue(json['extractedValuesStored']),
      privacy: HealthVaultRecordPrivacy.fromJson(ApiJson.map(json['privacy'])),
    );
  }

  bool get storesOnlyMetadata => !contentStored && !extractedValuesStored;

  bool get canRequestNonDiagnosticInterpretation =>
      storesOnlyMetadata && privacy.nonDiagnosticOnly;

  String get storageLabel {
    if (storesOnlyMetadata) {
      return 'metadata only';
    }

    if (contentStored && extractedValuesStored) {
      return 'body and values stored';
    }

    if (contentStored) {
      return 'report body stored';
    }

    return 'values stored';
  }

  String get diagnosticLabel =>
      privacy.nonDiagnosticOnly ? 'diagnostic use off' : 'diagnostic use on';
}

class HealthVaultMilestone {
  final String id;
  final String title;
  final String category;
  final String status;
  final String? occurredAt;
  final String? dueAt;
  final String? noteSummary;
  final String createdAt;
  final HealthVaultRecordPrivacy privacy;

  const HealthVaultMilestone({
    required this.id,
    required this.title,
    required this.category,
    required this.status,
    required this.createdAt,
    required this.privacy,
    this.occurredAt,
    this.dueAt,
    this.noteSummary,
  });

  factory HealthVaultMilestone.fromJson(Map<String, Object?> json) {
    return HealthVaultMilestone(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title']),
      category: ApiJson.stringValue(json['category'], 'other'),
      status: ApiJson.stringValue(json['status'], 'planned'),
      occurredAt: ApiJson.optionalString(json['occurredAt']),
      dueAt: ApiJson.optionalString(json['dueAt']),
      noteSummary: ApiJson.optionalString(json['noteSummary']),
      createdAt: ApiJson.stringValue(json['createdAt']),
      privacy: HealthVaultRecordPrivacy.fromJson(ApiJson.map(json['privacy'])),
    );
  }
}

class CreateSavedReelInput {
  final String reelId;
  final String title;
  final String creatorName;
  final String district;
  final List<String> tags;

  const CreateSavedReelInput({
    required this.reelId,
    required this.title,
    required this.creatorName,
    this.district = 'vively',
    this.tags = const [],
  });

  Map<String, Object?> toJson() {
    return {
      'reelId': reelId,
      'title': title,
      'creatorName': creatorName,
      'district': district,
      'tags': tags,
    };
  }
}

class CreateSavedAiExplanationInput {
  final String promptSummary;
  final String explanationSummary;
  final String confidenceLabel;
  final String sourceType;
  final String? sourceId;
  final List<String> tags;

  const CreateSavedAiExplanationInput({
    required this.promptSummary,
    required this.explanationSummary,
    this.confidenceLabel = 'low',
    this.sourceType = 'general',
    this.sourceId,
    this.tags = const [],
  });

  Map<String, Object?> toJson() {
    return {
      'promptSummary': promptSummary,
      'explanationSummary': explanationSummary,
      'confidenceLabel': confidenceLabel,
      'sourceType': sourceType,
      if (sourceId != null) 'sourceId': sourceId,
      'tags': tags,
    };
  }
}

class CreateReportMetadataInput {
  final String displayName;
  final String reportKind;
  final String fileName;
  final String mimeType;
  final int fileSizeBytes;
  final String? issuerName;
  final String? documentDate;

  const CreateReportMetadataInput({
    required this.displayName,
    required this.fileName,
    required this.mimeType,
    required this.fileSizeBytes,
    this.reportKind = 'other',
    this.issuerName,
    this.documentDate,
  });

  Map<String, Object?> toJson() {
    return {
      'displayName': displayName,
      'reportKind': reportKind,
      'fileName': fileName,
      'mimeType': mimeType,
      'fileSizeBytes': fileSizeBytes,
      if (issuerName != null) 'issuerName': issuerName,
      if (documentDate != null) 'documentDate': documentDate,
    };
  }
}

class CreateMilestoneInput {
  final String title;
  final String category;
  final String status;
  final String? occurredAt;
  final String? dueAt;
  final String? noteSummary;

  const CreateMilestoneInput({
    required this.title,
    this.category = 'other',
    this.status = 'planned',
    this.occurredAt,
    this.dueAt,
    this.noteSummary,
  });

  Map<String, Object?> toJson() {
    return {
      'title': title,
      'category': category,
      'status': status,
      if (occurredAt != null) 'occurredAt': occurredAt,
      if (dueAt != null) 'dueAt': dueAt,
      if (noteSummary != null) 'noteSummary': noteSummary,
    };
  }
}

String _normalizedHealthVaultToken(String value) {
  return value.trim().replaceAll('-', '_').toLowerCase();
}

String _readableHealthVaultToken(String value) {
  final normalized = _normalizedHealthVaultToken(value);
  if (normalized.isEmpty) {
    return 'unknown';
  }

  return normalized.replaceAll('_', ' ');
}
