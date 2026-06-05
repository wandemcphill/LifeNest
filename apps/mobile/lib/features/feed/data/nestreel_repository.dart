import 'dart:math';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

typedef NestReelIdempotencyKeyGenerator =
    String Function({required String reelId, required String action});

class NestReelActionAttempt {
  const NestReelActionAttempt({required this.idempotencyKey});

  factory NestReelActionAttempt.create({
    required String reelId,
    required String action,
    NestReelIdempotencyKeyGenerator? keyGenerator,
  }) {
    return NestReelActionAttempt(
      idempotencyKey:
          keyGenerator?.call(reelId: reelId, action: action) ??
          NestReelActionIdempotency.createKey(reelId: reelId, action: action),
    );
  }

  final String idempotencyKey;

  bool get isValid => idempotencyKey.trim().isNotEmpty;
}

class NestReelActionIdempotency {
  static final Random _random = Random.secure();
  static int _sequence = 0;

  static String createKey({required String reelId, required String action}) {
    _sequence += 1;
    final timestamp = DateTime.now().toUtc().microsecondsSinceEpoch;
    final nonce = _random.nextInt(0x7fffffff).toRadixString(36);
    return [
      'nestreel',
      _safePart(reelId),
      _safePart(action),
      timestamp,
      _sequence,
      nonce,
    ].join('-');
  }

  static String _safePart(String value) {
    final normalized = value
        .trim()
        .toLowerCase()
        .replaceAll(RegExp(r'[^a-z0-9]+'), '-')
        .replaceAll(RegExp(r'^-+|-+$'), '');

    return normalized.isEmpty ? 'unknown' : normalized;
  }

  const NestReelActionIdempotency._();
}

class NestReelRepository {
  final ApiClient _apiClient;
  final NestReelFeedCache _cache;

  NestReelRepository(this._apiClient, {NestReelFeedCache? cache})
    : _cache = cache ?? NestReelFeedCache();

  Future<NestReelFeedResponse> fetchFeed({
    String category = LifeNestDistrictCodes.vively,
    String? cursor,
    int limit = 5,
  }) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.nestReelFeed,
      queryParameters: {
        'category': category,
        'limit': limit,
        if (cursor != null) 'cursor': cursor,
      },
    );

    return NestReelFeedResponse.fromJson(ApiJson.map(response.body));
  }

  Future<NestReelFeedResponse> fetchFeedWithFallback({
    String category = LifeNestDistrictCodes.vively,
    String? cursor,
    int limit = 5,
  }) async {
    final normalizedCategory = NestReelFeedContinuity.normalizeCategory(
      category,
    );

    try {
      final response = await fetchFeed(
        category: normalizedCategory,
        cursor: cursor,
        limit: limit,
      );

      if (response.items.isEmpty) {
        return NestReelFeedResponse.lowBandwidthFallback(
          category: response.category,
          reason: 'empty_feed',
        );
      }

      _cache.write(
        category: response.category,
        cursor: cursor,
        limit: limit,
        response: response,
      );

      return response;
    } catch (_) {
      final cached = _cache.read(
        category: normalizedCategory,
        cursor: cursor,
        limit: limit,
      );

      if (cached != null && cached.items.isNotEmpty) {
        return NestReelFeedResponse.cachedFrom(
          cached,
          reason: 'repository_unavailable',
        );
      }

      return NestReelFeedResponse.lowBandwidthFallback(
        category: normalizedCategory,
        reason: 'repository_unavailable',
      );
    }
  }

  Future<NestReelEdgesResponse> fetchEdges(String reelId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.nestReelEdges(reelId),
    );

    return NestReelEdgesResponse.fromJson(ApiJson.map(response.body));
  }

  Future<NestReelActionResult> recordAction(
    String reelId, {
    required String action,
    num? amount,
    String? userId,
    NestReelActionAttempt? attempt,
  }) async {
    final idempotencyKey = attempt?.idempotencyKey.trim();
    final response = await _apiClient.post(
      LifeNestApiEndpoints.nestReelActions(reelId),
      body: {
        'action': action,
        if (amount != null) 'amount': amount,
        if (userId != null) 'userId': userId,
      },
      headers: {
        if (idempotencyKey != null && idempotencyKey.isNotEmpty)
          'Idempotency-Key': idempotencyKey,
      },
    );

    return NestReelActionResult.fromJson(ApiJson.map(response.body));
  }
}

enum NestReelFeedReliability { live, cached, lowBandwidthFallback }

class NestReelFeedCache {
  NestReelFeedCache({this.capacity = 8});

  final int capacity;
  final Map<String, NestReelFeedResponse> _responses =
      <String, NestReelFeedResponse>{};

  NestReelFeedResponse? read({
    required String category,
    required String? cursor,
    required int limit,
  }) {
    final key = _key(category: category, cursor: cursor, limit: limit);
    final response = _responses.remove(key);
    if (response == null) {
      return null;
    }

    _responses[key] = response;
    return response;
  }

  void write({
    required String category,
    required String? cursor,
    required int limit,
    required NestReelFeedResponse response,
  }) {
    if (capacity <= 0) {
      return;
    }

    final key = _key(category: category, cursor: cursor, limit: limit);
    _responses.remove(key);
    _responses[key] = response;

    while (_responses.length > capacity) {
      _responses.remove(_responses.keys.first);
    }
  }

  static String _key({
    required String category,
    required String? cursor,
    required int limit,
  }) {
    return [
      NestReelFeedContinuity.normalizeCategory(category),
      cursor?.trim() ?? '',
      limit,
    ].join('|');
  }
}

enum NestReelCategoryDirection { previous, next }

class NestReelCategoryContinuity {
  const NestReelCategoryContinuity({
    required this.id,
    required this.label,
    required this.previousCategoryId,
    required this.nextCategoryId,
  });

  final String id;
  final String label;
  final String previousCategoryId;
  final String nextCategoryId;
}

class NestReelFeedContinuity {
  static const categories = <NestReelCategoryContinuity>[
    NestReelCategoryContinuity(
      id: LifeNestDistrictCodes.vively,
      label: 'Wellness',
      previousCategoryId: LifeNestDistrictCodes.fitCircle,
      nextCategoryId: LifeNestDistrictCodes.thriveMen,
    ),
    NestReelCategoryContinuity(
      id: LifeNestDistrictCodes.thriveMen,
      label: 'ThriveMen',
      previousCategoryId: LifeNestDistrictCodes.vively,
      nextCategoryId: LifeNestDistrictCodes.nextGen,
    ),
    NestReelCategoryContinuity(
      id: LifeNestDistrictCodes.nextGen,
      label: 'NextGen',
      previousCategoryId: LifeNestDistrictCodes.thriveMen,
      nextCategoryId: LifeNestDistrictCodes.medSphere,
    ),
    NestReelCategoryContinuity(
      id: LifeNestDistrictCodes.medSphere,
      label: 'MedSphere',
      previousCategoryId: LifeNestDistrictCodes.nextGen,
      nextCategoryId: LifeNestDistrictCodes.herbalNest,
    ),
    NestReelCategoryContinuity(
      id: LifeNestDistrictCodes.herbalNest,
      label: 'HerbalNest',
      previousCategoryId: LifeNestDistrictCodes.medSphere,
      nextCategoryId: LifeNestDistrictCodes.fitCircle,
    ),
    NestReelCategoryContinuity(
      id: LifeNestDistrictCodes.fitCircle,
      label: 'FitCircle',
      previousCategoryId: LifeNestDistrictCodes.herbalNest,
      nextCategoryId: LifeNestDistrictCodes.vively,
    ),
  ];

  static NestReelCategoryContinuity categoryFor(String? category) {
    final normalized = '${category ?? ''}'.trim().toLowerCase();

    return categories.firstWhere(
      (item) => item.id == normalized,
      orElse: () => categories.first,
    );
  }

  static String normalizeCategory(String? category) {
    return categoryFor(category).id;
  }

  static String categoryLabel(String? category) {
    return categoryFor(category).label;
  }

  static NestReelCategoryContinuity adjacentCategory(
    String? category,
    NestReelCategoryDirection direction,
  ) {
    final current = categoryFor(category);
    final adjacentId = switch (direction) {
      NestReelCategoryDirection.previous => current.previousCategoryId,
      NestReelCategoryDirection.next => current.nextCategoryId,
    };

    return categoryFor(adjacentId);
  }

  const NestReelFeedContinuity._();
}

class NestReelFeedResponse {
  final String strategy;
  final String category;
  final String generatedAt;
  final int maxDurationSeconds;
  final String? nextCursor;
  final List<NestReelFeedItem> items;
  final NestReelFeedReliability reliability;
  final String? fallbackReason;

  const NestReelFeedResponse({
    required this.strategy,
    required this.category,
    required this.generatedAt,
    required this.maxDurationSeconds,
    required this.items,
    this.nextCursor,
    this.reliability = NestReelFeedReliability.live,
    this.fallbackReason,
  });

  factory NestReelFeedResponse.fromJson(Map<String, Object?> json) {
    return NestReelFeedResponse(
      strategy: ApiJson.stringValue(json['strategy']),
      category: ApiJson.stringValue(
        json['category'],
        LifeNestDistrictCodes.vively,
      ),
      generatedAt: ApiJson.stringValue(json['generatedAt']),
      maxDurationSeconds: ApiJson.intValue(json['maxDurationSeconds'], 180),
      nextCursor: ApiJson.optionalString(json['nextCursor']),
      items: ApiJson.mapList(
        json['items'],
      ).map(NestReelFeedItem.fromJson).toList(growable: false),
    );
  }

  factory NestReelFeedResponse.lowBandwidthFallback({
    String category = LifeNestDistrictCodes.vively,
    String? reason,
  }) {
    final continuity = NestReelFeedContinuity.categoryFor(category);

    return NestReelFeedResponse(
      strategy: 'vertical_contextual_continuity',
      category: continuity.id,
      generatedAt: 'local-low-bandwidth-fallback',
      maxDurationSeconds: 180,
      reliability: NestReelFeedReliability.lowBandwidthFallback,
      fallbackReason: reason,
      items: _fallbackItemsFor(continuity),
    );
  }

  factory NestReelFeedResponse.cachedFrom(
    NestReelFeedResponse response, {
    String? reason,
  }) {
    return NestReelFeedResponse(
      strategy: response.strategy,
      category: response.category,
      generatedAt: response.generatedAt,
      maxDurationSeconds: response.maxDurationSeconds,
      nextCursor: response.nextCursor,
      items: List<NestReelFeedItem>.unmodifiable(response.items),
      reliability: NestReelFeedReliability.cached,
      fallbackReason: reason,
    );
  }

  bool get isFallback {
    return reliability == NestReelFeedReliability.lowBandwidthFallback;
  }

  bool get isCached {
    return reliability == NestReelFeedReliability.cached;
  }

  bool get usesOfflineResilience {
    return isFallback || isCached;
  }

  static List<NestReelFeedItem> _fallbackItemsFor(
    NestReelCategoryContinuity continuity,
  ) {
    final adjacent = NestReelFeedContinuity.categoryFor(
      continuity.nextCategoryId,
    );

    return [
      _fallbackItem(
        id: 'fallback-${continuity.id}-continuity',
        title: '${continuity.label} continuity check-in',
        caption:
            'Low-bandwidth educational card keeping vertical swipes inside ${continuity.label}.',
        category: continuity.id,
        adjacentCategory: adjacent.id,
        durationSeconds: 45,
        thumbnailTone: _fallbackTone(continuity.id),
        tags: ['offline', 'same-category', continuity.id],
      ),
      _fallbackItem(
        id: 'fallback-${continuity.id}-adjacent',
        title: '${continuity.label} adjacent wellness bridge',
        caption:
            'Static fallback showing horizontal discovery toward ${adjacent.label} when the feed cannot refresh.',
        category: continuity.id,
        adjacentCategory: adjacent.id,
        durationSeconds: 60,
        thumbnailTone: _fallbackTone(adjacent.id),
        tags: ['offline', 'adjacent-category', adjacent.id],
      ),
    ];
  }

  static NestReelFeedItem _fallbackItem({
    required String id,
    required String title,
    required String caption,
    required String category,
    required String adjacentCategory,
    required int durationSeconds,
    required String thumbnailTone,
    required List<String> tags,
  }) {
    return NestReelFeedItem(
      id: id,
      title: title,
      caption: caption,
      category: category,
      adjacentCategory: adjacentCategory,
      durationSeconds: durationSeconds,
      creator: const NestReelCreatorSummary(
        id: 'lifenest-offline-fallback',
        displayName: 'LifeNest offline guide',
        trustTier: 'verified_educator',
        verified: true,
      ),
      tags: tags,
      thumbnailTone: thumbnailTone,
      aiConfidence: 0.64,
      professionalEscalationAvailable: true,
      moderation: const NestReelModerationSummary(
        status: 'approved',
        healthClaimReviewRequired: true,
        amplificationAllowed: true,
        publicLabel: 'Offline fallback',
      ),
      visibility: const NestReelVisibility(
        poweredBy: 'nestpulse',
        ordering: 'healthcare_safety_ranked',
      ),
    );
  }

  static String _fallbackTone(String category) {
    return switch (category) {
      LifeNestDistrictCodes.medSphere => 'blue',
      LifeNestDistrictCodes.nextGen => 'amber',
      LifeNestDistrictCodes.herbalNest => 'green',
      LifeNestDistrictCodes.fitCircle => 'teal',
      LifeNestDistrictCodes.thriveMen => 'indigo',
      _ => 'sage',
    };
  }
}

class NestReelEdgesResponse {
  final String reelId;
  final String category;
  final List<NestReelFeedItem> verticalContext;
  final List<NestReelFeedItem> leftAlternative;
  final List<NestReelFeedItem> rightAdjacent;
  final List<NestReelFeedItem> depthChildren;

  const NestReelEdgesResponse({
    required this.reelId,
    required this.category,
    required this.verticalContext,
    required this.leftAlternative,
    required this.rightAdjacent,
    required this.depthChildren,
  });

  factory NestReelEdgesResponse.fromJson(Map<String, Object?> json) {
    List<NestReelFeedItem> items(String key) {
      return ApiJson.mapList(
        json[key],
      ).map(NestReelFeedItem.fromJson).toList(growable: false);
    }

    return NestReelEdgesResponse(
      reelId: ApiJson.stringValue(json['reelId']),
      category: ApiJson.stringValue(json['category']),
      verticalContext: items('verticalContext'),
      leftAlternative: items('leftAlternative'),
      rightAdjacent: items('rightAdjacent'),
      depthChildren: items('depthChildren'),
    );
  }
}

class NestReelFeedItem {
  final String id;
  final String title;
  final String caption;
  final String category;
  final String adjacentCategory;
  final int durationSeconds;
  final NestReelCreatorSummary creator;
  final List<String> tags;
  final String thumbnailTone;
  final String? mediaUrl;
  final double aiConfidence;
  final bool professionalEscalationAvailable;
  final NestReelModerationSummary moderation;
  final NestReelVisibility visibility;
  final NestReelTrustMetadata? trustMetadataOverride;
  final NestReelAiConfidenceMetadata? aiConfidenceMetadataOverride;
  final NestReelActionMetadata? actionMetadataOverride;

  const NestReelFeedItem({
    required this.id,
    required this.title,
    required this.caption,
    required this.category,
    required this.adjacentCategory,
    required this.durationSeconds,
    required this.creator,
    required this.tags,
    required this.thumbnailTone,
    required this.aiConfidence,
    required this.professionalEscalationAvailable,
    required this.moderation,
    required this.visibility,
    this.mediaUrl,
    this.trustMetadataOverride,
    this.aiConfidenceMetadataOverride,
    this.actionMetadataOverride,
  });

  factory NestReelFeedItem.fromJson(Map<String, Object?> json) {
    final creator = NestReelCreatorSummary.fromJson(
      ApiJson.map(json['creator']),
    );
    final moderation = NestReelModerationSummary.fromJson(
      ApiJson.map(json['moderation']),
    );
    final visibility = NestReelVisibility.fromJson(
      ApiJson.map(json['visibility']),
    );
    final aiConfidence = _normalizedUnitInterval(
      ApiJson.doubleValue(json['aiConfidence']),
    );
    final professionalEscalationAvailable = ApiJson.boolValue(
      json['professionalEscalationAvailable'],
    );

    return NestReelFeedItem(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title']),
      caption: ApiJson.stringValue(json['caption']),
      category: ApiJson.stringValue(json['category']),
      adjacentCategory: ApiJson.stringValue(json['adjacentCategory']),
      durationSeconds: ApiJson.intValue(json['durationSeconds']),
      creator: creator,
      tags: ApiJson.stringList(json['tags']),
      thumbnailTone: ApiJson.stringValue(json['thumbnailTone'], 'sage'),
      mediaUrl: ApiJson.optionalString(json['mediaUrl']),
      aiConfidence: aiConfidence,
      professionalEscalationAvailable: professionalEscalationAvailable,
      moderation: moderation,
      visibility: visibility,
      trustMetadataOverride: NestReelTrustMetadata.fromJson(
        ApiJson.optionalMap(json['trust']),
        creator: creator,
        moderation: moderation,
        visibility: visibility,
      ),
      aiConfidenceMetadataOverride: NestReelAiConfidenceMetadata.fromJson(
        ApiJson.optionalMap(json['aiConfidenceMetadata']),
        confidence: aiConfidence,
        professionalEscalationAvailable: professionalEscalationAvailable,
        moderation: moderation,
        visibility: visibility,
      ),
      actionMetadataOverride: NestReelActionMetadata.fromJson(
        ApiJson.optionalMap(json['actionMetadata']),
        moderation: moderation,
      ),
    );
  }

  NestReelTrustMetadata get trustMetadata {
    return trustMetadataOverride ??
        NestReelTrustMetadata.derived(
          creator: creator,
          moderation: moderation,
          visibility: visibility,
        );
  }

  NestReelAiConfidenceMetadata get aiConfidenceMetadata {
    return aiConfidenceMetadataOverride ??
        NestReelAiConfidenceMetadata.derived(
          confidence: aiConfidence,
          professionalEscalationAvailable: professionalEscalationAvailable,
          moderation: moderation,
          visibility: visibility,
        );
  }

  NestReelActionMetadata get actionMetadata {
    return actionMetadataOverride ??
        NestReelActionMetadata.derived(moderation: moderation);
  }
}

class NestReelCreatorSummary {
  final String id;
  final String displayName;
  final String trustTier;
  final bool verified;

  const NestReelCreatorSummary({
    required this.id,
    required this.displayName,
    required this.trustTier,
    required this.verified,
  });

  factory NestReelCreatorSummary.fromJson(Map<String, Object?> json) {
    return NestReelCreatorSummary(
      id: ApiJson.stringValue(json['id']),
      displayName: ApiJson.stringValue(json['displayName']),
      trustTier: ApiJson.stringValue(json['trustTier']),
      verified: ApiJson.boolValue(json['verified']),
    );
  }
}

class NestReelModerationSummary {
  final String status;
  final bool healthClaimReviewRequired;
  final bool amplificationAllowed;
  final String publicLabel;

  const NestReelModerationSummary({
    required this.status,
    required this.healthClaimReviewRequired,
    required this.amplificationAllowed,
    required this.publicLabel,
  });

  factory NestReelModerationSummary.fromJson(Map<String, Object?> json) {
    return NestReelModerationSummary(
      status: ApiJson.stringValue(json['status']),
      healthClaimReviewRequired: ApiJson.boolValue(
        json['healthClaimReviewRequired'],
      ),
      amplificationAllowed: ApiJson.boolValue(json['amplificationAllowed']),
      publicLabel: ApiJson.stringValue(json['publicLabel']),
    );
  }
}

class NestReelVisibility {
  final String poweredBy;
  final String ordering;

  const NestReelVisibility({
    required this.poweredBy,
    this.ordering = 'healthcare_safety_ranked',
  });

  factory NestReelVisibility.fromJson(Map<String, Object?> json) {
    return NestReelVisibility(
      poweredBy: ApiJson.stringValue(json['poweredBy'], 'nestpulse'),
      ordering: ApiJson.stringValue(
        json['ordering'],
        'healthcare_safety_ranked',
      ),
    );
  }
}

class NestReelActionResult {
  final String reelId;
  final String action;
  final bool accepted;
  final NestReelVisibility visibility;
  final NestReelModerationSummary moderation;
  final NestReelActionMetadata? actionMetadataOverride;

  const NestReelActionResult({
    required this.reelId,
    required this.action,
    required this.accepted,
    required this.visibility,
    required this.moderation,
    this.actionMetadataOverride,
  });

  factory NestReelActionResult.fromJson(Map<String, Object?> json) {
    final moderation = NestReelModerationSummary.fromJson(
      ApiJson.map(json['moderation']),
    );

    return NestReelActionResult(
      reelId: ApiJson.stringValue(json['reelId']),
      action: ApiJson.stringValue(json['action']),
      accepted: ApiJson.boolValue(json['accepted']),
      visibility: NestReelVisibility.fromJson(ApiJson.map(json['visibility'])),
      moderation: moderation,
      actionMetadataOverride: NestReelActionMetadata.fromJson(
        ApiJson.optionalMap(json['actionMetadata']),
        moderation: moderation,
      ),
    );
  }

  NestReelActionMetadata get actionMetadata {
    return actionMetadataOverride ??
        NestReelActionMetadata.derived(moderation: moderation);
  }
}

enum NestReelTrustLevel { verified, reviewed, limited, blocked }

class NestReelTrustMetadata {
  final NestReelTrustLevel level;
  final String label;
  final String creatorTrustTier;
  final bool verifiedCreator;
  final bool amplificationAllowed;
  final bool healthClaimReviewRequired;
  final List<String> signals;

  const NestReelTrustMetadata({
    required this.level,
    required this.label,
    required this.creatorTrustTier,
    required this.verifiedCreator,
    required this.amplificationAllowed,
    required this.healthClaimReviewRequired,
    required this.signals,
  });

  factory NestReelTrustMetadata.derived({
    required NestReelCreatorSummary creator,
    required NestReelModerationSummary moderation,
    required NestReelVisibility visibility,
  }) {
    final level = _trustLevel(
      verifiedCreator: creator.verified,
      amplificationAllowed: moderation.amplificationAllowed,
    );

    return NestReelTrustMetadata(
      level: level,
      label: _trustLevelLabel(level),
      creatorTrustTier: creator.trustTier,
      verifiedCreator: creator.verified,
      amplificationAllowed: moderation.amplificationAllowed,
      healthClaimReviewRequired: moderation.healthClaimReviewRequired,
      signals: _trustSignals(
        creator: creator,
        moderation: moderation,
        visibility: visibility,
      ),
    );
  }

  static NestReelTrustMetadata? fromJson(
    Map<String, Object?>? json, {
    required NestReelCreatorSummary creator,
    required NestReelModerationSummary moderation,
    required NestReelVisibility visibility,
  }) {
    if (json == null || json.isEmpty) {
      return null;
    }

    final fallback = NestReelTrustMetadata.derived(
      creator: creator,
      moderation: moderation,
      visibility: visibility,
    );
    final level = _trustLevelFromString(
      ApiJson.optionalString(json['level']),
      fallback.level,
    );

    return NestReelTrustMetadata(
      level: level,
      label: ApiJson.stringValue(json['label'], _trustLevelLabel(level)),
      creatorTrustTier: ApiJson.stringValue(
        json['creatorTrustTier'],
        creator.trustTier,
      ),
      verifiedCreator: ApiJson.boolValue(
        json['verifiedCreator'],
        creator.verified,
      ),
      amplificationAllowed: ApiJson.boolValue(
        json['amplificationAllowed'],
        moderation.amplificationAllowed,
      ),
      healthClaimReviewRequired: ApiJson.boolValue(
        json['healthClaimReviewRequired'],
        moderation.healthClaimReviewRequired,
      ),
      signals: _fallbackStringList(json['signals'], fallback.signals),
    );
  }

  bool get canAmplifySafely {
    return amplificationAllowed && level != NestReelTrustLevel.blocked;
  }
}

enum NestReelAiConfidenceLevel { low, moderate, high }

class NestReelAiConfidenceMetadata {
  final double confidence;
  final NestReelAiConfidenceLevel level;
  final String label;
  final bool professionalEscalationAvailable;
  final bool shouldShowEscalation;
  final List<String> signals;

  const NestReelAiConfidenceMetadata({
    required this.confidence,
    required this.level,
    required this.label,
    required this.professionalEscalationAvailable,
    required this.shouldShowEscalation,
    required this.signals,
  });

  factory NestReelAiConfidenceMetadata.derived({
    required double confidence,
    required bool professionalEscalationAvailable,
    required NestReelModerationSummary moderation,
    required NestReelVisibility visibility,
  }) {
    final normalized = _normalizedUnitInterval(confidence);
    final level = _aiConfidenceLevel(normalized);

    return NestReelAiConfidenceMetadata(
      confidence: normalized,
      level: level,
      label: _aiConfidenceLabel(level),
      professionalEscalationAvailable: professionalEscalationAvailable,
      shouldShowEscalation:
          professionalEscalationAvailable &&
          (level != NestReelAiConfidenceLevel.high ||
              moderation.healthClaimReviewRequired),
      signals: _aiConfidenceSignals(
        moderation: moderation,
        visibility: visibility,
      ),
    );
  }

  static NestReelAiConfidenceMetadata? fromJson(
    Map<String, Object?>? json, {
    required double confidence,
    required bool professionalEscalationAvailable,
    required NestReelModerationSummary moderation,
    required NestReelVisibility visibility,
  }) {
    if (json == null || json.isEmpty) {
      return null;
    }

    final fallback = NestReelAiConfidenceMetadata.derived(
      confidence: confidence,
      professionalEscalationAvailable: professionalEscalationAvailable,
      moderation: moderation,
      visibility: visibility,
    );
    final normalized = _normalizedUnitInterval(
      ApiJson.doubleValue(json['confidence'], fallback.confidence),
    );
    final level = _aiConfidenceLevelFromString(
      ApiJson.optionalString(json['level']),
      _aiConfidenceLevel(normalized),
    );

    return NestReelAiConfidenceMetadata(
      confidence: normalized,
      level: level,
      label: ApiJson.stringValue(json['label'], _aiConfidenceLabel(level)),
      professionalEscalationAvailable: ApiJson.boolValue(
        json['professionalEscalationAvailable'],
        professionalEscalationAvailable,
      ),
      shouldShowEscalation: ApiJson.boolValue(
        json['shouldShowEscalation'],
        fallback.shouldShowEscalation,
      ),
      signals: _fallbackStringList(json['signals'], fallback.signals),
    );
  }
}

class NestReelActionMetadata {
  final List<String> enabledActions;
  final List<String> disabledActions;
  final String? disabledReason;
  final bool requiresProfessionalReview;
  final bool canSave;
  final bool canShare;

  const NestReelActionMetadata({
    required this.enabledActions,
    required this.disabledActions,
    required this.requiresProfessionalReview,
    required this.canSave,
    required this.canShare,
    this.disabledReason,
  });

  factory NestReelActionMetadata.derived({
    required NestReelModerationSummary moderation,
  }) {
    final canAmplify = moderation.amplificationAllowed;
    final enabled = <String>[
      'save',
      'support',
      if (canAmplify) ...['share', 'tip'],
    ];
    final disabled = <String>[
      if (!canAmplify) ...['share', 'tip'],
    ];

    return NestReelActionMetadata(
      enabledActions: List<String>.unmodifiable(enabled),
      disabledActions: List<String>.unmodifiable(disabled),
      disabledReason: canAmplify
          ? null
          : 'Distribution is paused while trust review is active.',
      requiresProfessionalReview: moderation.healthClaimReviewRequired,
      canSave: true,
      canShare: canAmplify,
    );
  }

  static NestReelActionMetadata? fromJson(
    Map<String, Object?>? json, {
    required NestReelModerationSummary moderation,
  }) {
    if (json == null || json.isEmpty) {
      return null;
    }

    final fallback = NestReelActionMetadata.derived(moderation: moderation);
    final enabledActions = _fallbackStringList(
      json['enabledActions'],
      fallback.enabledActions,
    );
    final disabledActions = _fallbackStringList(
      json['disabledActions'],
      fallback.disabledActions,
    );

    return NestReelActionMetadata(
      enabledActions: enabledActions,
      disabledActions: disabledActions,
      disabledReason:
          ApiJson.optionalString(json['disabledReason']) ??
          fallback.disabledReason,
      requiresProfessionalReview: ApiJson.boolValue(
        json['requiresProfessionalReview'],
        moderation.healthClaimReviewRequired,
      ),
      canSave: ApiJson.boolValue(
        json['canSave'],
        enabledActions.contains('save'),
      ),
      canShare: ApiJson.boolValue(
        json['canShare'],
        enabledActions.contains('share'),
      ),
    );
  }

  bool isActionEnabled(String action) {
    return enabledActions.contains(action);
  }
}

double _normalizedUnitInterval(double value) {
  if (!value.isFinite) {
    return 0;
  }

  return value.clamp(0, 1).toDouble();
}

NestReelTrustLevel _trustLevel({
  required bool verifiedCreator,
  required bool amplificationAllowed,
}) {
  if (!amplificationAllowed) {
    return NestReelTrustLevel.blocked;
  }
  if (verifiedCreator) {
    return NestReelTrustLevel.verified;
  }

  return NestReelTrustLevel.reviewed;
}

NestReelTrustLevel _trustLevelFromString(
  String? value,
  NestReelTrustLevel fallback,
) {
  return switch (value?.trim().toLowerCase()) {
    'verified' => NestReelTrustLevel.verified,
    'reviewed' => NestReelTrustLevel.reviewed,
    'limited' => NestReelTrustLevel.limited,
    'blocked' => NestReelTrustLevel.blocked,
    _ => fallback,
  };
}

String _trustLevelLabel(NestReelTrustLevel level) {
  return switch (level) {
    NestReelTrustLevel.verified => 'Verified trust',
    NestReelTrustLevel.reviewed => 'Trust reviewed',
    NestReelTrustLevel.limited => 'Limited trust',
    NestReelTrustLevel.blocked => 'Distribution paused',
  };
}

List<String> _trustSignals({
  required NestReelCreatorSummary creator,
  required NestReelModerationSummary moderation,
  required NestReelVisibility visibility,
}) {
  return List<String>.unmodifiable([
    if (creator.verified) 'Verified creator',
    if (creator.trustTier.isNotEmpty) 'Creator tier: ${creator.trustTier}',
    if (moderation.healthClaimReviewRequired) 'Care review required',
    if (moderation.amplificationAllowed)
      'Safety reviewed'
    else
      'Distribution paused',
    if (visibility.ordering == 'healthcare_safety_ranked')
      'Healthcare-safe ordering',
  ]);
}

NestReelAiConfidenceLevel _aiConfidenceLevel(double confidence) {
  if (confidence >= 0.75) {
    return NestReelAiConfidenceLevel.high;
  }
  if (confidence >= 0.45) {
    return NestReelAiConfidenceLevel.moderate;
  }

  return NestReelAiConfidenceLevel.low;
}

NestReelAiConfidenceLevel _aiConfidenceLevelFromString(
  String? value,
  NestReelAiConfidenceLevel fallback,
) {
  return switch (value?.trim().toLowerCase()) {
    'high' => NestReelAiConfidenceLevel.high,
    'moderate' || 'medium' => NestReelAiConfidenceLevel.moderate,
    'low' => NestReelAiConfidenceLevel.low,
    _ => fallback,
  };
}

String _aiConfidenceLabel(NestReelAiConfidenceLevel level) {
  return switch (level) {
    NestReelAiConfidenceLevel.high => 'Care context reviewed',
    NestReelAiConfidenceLevel.moderate => 'Care context available',
    NestReelAiConfidenceLevel.low => 'Professional review recommended',
  };
}

List<String> _aiConfidenceSignals({
  required NestReelModerationSummary moderation,
  required NestReelVisibility visibility,
}) {
  return List<String>.unmodifiable([
    if (moderation.healthClaimReviewRequired) 'Care review active',
    if (moderation.publicLabel.isNotEmpty) moderation.publicLabel,
    if (visibility.ordering.isNotEmpty) 'Care ordering reviewed',
  ]);
}

List<String> _fallbackStringList(Object? value, List<String> fallback) {
  final values = ApiJson.stringList(value);
  if (values.isEmpty) {
    return List<String>.unmodifiable(fallback);
  }

  return values;
}
