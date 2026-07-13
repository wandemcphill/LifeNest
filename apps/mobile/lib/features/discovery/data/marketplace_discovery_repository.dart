import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class MarketplaceDiscoveryRepository {
  const MarketplaceDiscoveryRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<MarketplaceDiscoveryResponse> search(
    MarketplaceDiscoveryQuery query,
  ) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.discoveryMarketplace,
      queryParameters: query.toApiQueryParameters(),
    );

    return MarketplaceDiscoveryResponse.fromJson(ApiJson.map(response.body));
  }

  Future<TopicDetail> getTopicDetail(String topicId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.discoveryTopic(topicId),
    );

    return TopicDetail.fromJson(ApiJson.map(response.body));
  }
}

class TopicDetail {
  const TopicDetail({
    required this.topicId,
    required this.title,
    required this.description,
    required this.relatedCards,
  });

  final String topicId;
  final String title;
  final String description;
  final List<MarketplaceDiscoveryCard> relatedCards;

  factory TopicDetail.fromJson(Map<String, Object?> json) {
    return TopicDetail(
      topicId: ApiJson.stringValue(json['topicId']),
      title: ApiJson.stringValue(json['title']),
      description: ApiJson.stringValue(json['description']),
      relatedCards: ApiJson.mapList(
        json['relatedCards'],
      ).map(MarketplaceDiscoveryCard.fromJson).toList(growable: false),
    );
  }
}

class MarketplaceDiscoveryQuery {
  const MarketplaceDiscoveryQuery({
    this.query = '',
    this.district,
    this.type,
    this.providerCategory,
    this.latitude,
    this.longitude,
    this.radiusKm,
    this.minPrice,
    this.maxPrice,
    this.escrowAvailable,
    this.protectedCheckout,
    this.verifiedOnly,
    this.emergencyProviders,
    this.homeVisits,
    this.remoteConsultations,
    this.specializations = const <String>[],
    this.languages = const <String>[],
    this.qualifications = const <String>[],
    this.availability,
    this.dayNightAvailability,
    this.soloTeamPreference,
    this.limit,
    this.offset,
  });

  final String query;
  final String? district;
  final String? type;
  final String? providerCategory;
  final double? latitude;
  final double? longitude;
  final double? radiusKm;
  final double? minPrice;
  final double? maxPrice;
  final bool? escrowAvailable;
  final bool? protectedCheckout;
  final bool? verifiedOnly;
  final bool? emergencyProviders;
  final bool? homeVisits;
  final bool? remoteConsultations;
  final List<String> specializations;
  final List<String> languages;
  final List<String> qualifications;
  final String? availability;
  final String? dayNightAvailability;
  final String? soloTeamPreference;
  final int? limit;
  final int? offset;

  Map<String, Object?> toApiQueryParameters() {
    return <String, Object?>{
      if (query.trim().isNotEmpty) 'q': query.trim(),
      if (district != null) 'district': district,
      if (type != null) 'type': type,
      if (providerCategory != null) 'providerCategory': providerCategory,
      if (latitude != null) 'lat': latitude,
      if (longitude != null) 'lng': longitude,
      if (radiusKm != null) 'radiusKm': radiusKm,
      if (minPrice != null) 'minPrice': minPrice,
      if (maxPrice != null) 'maxPrice': maxPrice,
      if (escrowAvailable != null) 'escrowAvailable': escrowAvailable,
      if (protectedCheckout != null) 'protectedCheckout': protectedCheckout,
      if (verifiedOnly != null) 'verifiedOnly': verifiedOnly,
      if (emergencyProviders != null) 'emergencyProviders': emergencyProviders,
      if (homeVisits != null) 'homeVisits': homeVisits,
      if (remoteConsultations != null)
        'remoteConsultations': remoteConsultations,
      if (specializations.isNotEmpty)
        'specializations': specializations.join(','),
      if (languages.isNotEmpty) 'languages': languages.join(','),
      if (qualifications.isNotEmpty) 'qualifications': qualifications.join(','),
      if (availability != null) 'availability': availability,
      if (dayNightAvailability != null)
        'dayNightAvailability': dayNightAvailability,
      if (soloTeamPreference != null) 'soloTeamPreference': soloTeamPreference,
      if (limit != null) 'limit': limit,
      if (offset != null) 'offset': offset,
    };
  }
}

class MarketplaceDiscoveryResponse {
  const MarketplaceDiscoveryResponse({
    required this.query,
    required this.filters,
    required this.rankingVersion,
    required this.generatedAt,
    required this.results,
    required this.rails,
    required this.pagination,
    required this.analytics,
    required this.safetyCopy,
  });

  final String query;
  final MarketplaceDiscoveryFilters filters;
  final String rankingVersion;
  final String generatedAt;
  final List<MarketplaceDiscoveryCard> results;
  final List<MarketplaceDiscoveryRail> rails;
  final MarketplaceDiscoveryPagination pagination;
  final MarketplaceDiscoveryAnalytics analytics;
  final String safetyCopy;

  factory MarketplaceDiscoveryResponse.fromJson(Map<String, Object?> json) {
    return MarketplaceDiscoveryResponse(
      query: ApiJson.stringValue(json['query']),
      filters: MarketplaceDiscoveryFilters.fromJson(
        ApiJson.map(json['filters']),
      ),
      rankingVersion: ApiJson.stringValue(
        json['rankingVersion'],
        'discovery-core-v1',
      ),
      generatedAt: ApiJson.stringValue(json['generatedAt']),
      results: ApiJson.mapList(
        json['results'],
      ).map(MarketplaceDiscoveryCard.fromJson).toList(growable: false),
      rails: ApiJson.mapList(
        json['rails'],
      ).map(MarketplaceDiscoveryRail.fromJson).toList(growable: false),
      pagination: MarketplaceDiscoveryPagination.fromJson(
        ApiJson.map(json['pagination']),
      ),
      analytics: MarketplaceDiscoveryAnalytics.fromJson(
        ApiJson.map(json['analytics']),
      ),
      safetyCopy: ApiJson.stringValue(json['safetyCopy']),
    );
  }
}

class MarketplaceDiscoveryFilters {
  const MarketplaceDiscoveryFilters({
    required this.query,
    required this.specializations,
    required this.languages,
    required this.qualifications,
    required this.limit,
    required this.offset,
    this.district,
    this.type,
    this.providerCategory,
    this.latitude,
    this.longitude,
    this.radiusKm,
    this.minPrice,
    this.maxPrice,
    this.escrowAvailable,
    this.protectedCheckout,
    this.verifiedOnly,
    this.emergencyProviders,
    this.homeVisits,
    this.remoteConsultations,
    this.availability,
    this.dayNightAvailability,
    this.soloTeamPreference,
  });

  final String query;
  final String? district;
  final String? type;
  final String? providerCategory;
  final double? latitude;
  final double? longitude;
  final double? radiusKm;
  final double? minPrice;
  final double? maxPrice;
  final bool? escrowAvailable;
  final bool? protectedCheckout;
  final bool? verifiedOnly;
  final bool? emergencyProviders;
  final bool? homeVisits;
  final bool? remoteConsultations;
  final List<String> specializations;
  final List<String> languages;
  final List<String> qualifications;
  final String? availability;
  final String? dayNightAvailability;
  final String? soloTeamPreference;
  final int limit;
  final int offset;

  factory MarketplaceDiscoveryFilters.fromJson(Map<String, Object?> json) {
    return MarketplaceDiscoveryFilters(
      query: ApiJson.stringValue(json['query']),
      district: ApiJson.optionalString(json['district']),
      type: ApiJson.optionalString(json['type']),
      providerCategory: ApiJson.optionalString(json['providerCategory']),
      latitude: ApiJson.optionalDouble(json['latitude']),
      longitude: ApiJson.optionalDouble(json['longitude']),
      radiusKm: ApiJson.optionalDouble(json['radiusKm']),
      minPrice: ApiJson.optionalDouble(json['minPrice']),
      maxPrice: ApiJson.optionalDouble(json['maxPrice']),
      escrowAvailable: _optionalBool(json['escrowAvailable']),
      protectedCheckout: _optionalBool(json['protectedCheckout']),
      verifiedOnly: _optionalBool(json['verifiedOnly']),
      emergencyProviders: _optionalBool(json['emergencyProviders']),
      homeVisits: _optionalBool(json['homeVisits']),
      remoteConsultations: _optionalBool(json['remoteConsultations']),
      specializations: ApiJson.stringList(json['specializations']),
      languages: ApiJson.stringList(json['languages']),
      qualifications: ApiJson.stringList(json['qualifications']),
      availability: ApiJson.optionalString(json['availability']),
      dayNightAvailability: ApiJson.optionalString(
        json['dayNightAvailability'],
      ),
      soloTeamPreference: ApiJson.optionalString(json['soloTeamPreference']),
      limit: ApiJson.intValue(json['limit'], 30),
      offset: ApiJson.intValue(json['offset'], 0),
    );
  }
}

class MarketplaceDiscoveryPagination {
  const MarketplaceDiscoveryPagination({
    required this.limit,
    required this.offset,
    required this.total,
    required this.hasMore,
    this.nextOffset,
  });

  final int limit;
  final int offset;
  final int total;
  final bool hasMore;
  final int? nextOffset;

  factory MarketplaceDiscoveryPagination.fromJson(Map<String, Object?> json) {
    return MarketplaceDiscoveryPagination(
      limit: ApiJson.intValue(json['limit'], 30),
      offset: ApiJson.intValue(json['offset'], 0),
      total: ApiJson.intValue(json['total']),
      hasMore: ApiJson.boolValue(json['hasMore']),
      nextOffset: json['nextOffset'] == null
          ? null
          : ApiJson.intValue(json['nextOffset']),
    );
  }
}

class MarketplaceDiscoveryCard {
  const MarketplaceDiscoveryCard({
    required this.id,
    required this.kind,
    required this.title,
    required this.score,
    required this.rankReasons,
    required this.trust,
    required this.availability,
    required this.commerce,
    required this.healthcare,
    required this.tags,
    required this.source,
    this.subtitle,
    this.category,
    this.providerCategory,
    this.district,
    this.distanceKm,
    this.rating,
    this.routeTarget,
  });

  final String id;
  final String kind;
  final String title;
  final String? subtitle;
  final String? category;
  final String? providerCategory;
  final String? district;
  final double? distanceKm;
  final double? rating;
  final double score;
  final List<String> rankReasons;
  final String? routeTarget;
  final MarketplaceDiscoveryTrust trust;
  final MarketplaceDiscoveryAvailability availability;
  final MarketplaceDiscoveryCommerce commerce;
  final MarketplaceDiscoveryHealthcare healthcare;
  final List<String> tags;
  final String source;

  factory MarketplaceDiscoveryCard.fromJson(Map<String, Object?> json) {
    return MarketplaceDiscoveryCard(
      id: ApiJson.stringValue(json['id']),
      kind: ApiJson.stringValue(json['kind']),
      title: ApiJson.stringValue(json['title']),
      subtitle: ApiJson.optionalString(json['subtitle']),
      category: ApiJson.optionalString(json['category']),
      providerCategory: ApiJson.optionalString(json['providerCategory']),
      district: ApiJson.optionalString(json['district']),
      distanceKm: ApiJson.optionalDouble(json['distanceKm']),
      rating: ApiJson.optionalDouble(json['rating']),
      score: ApiJson.doubleValue(json['score']),
      rankReasons: ApiJson.stringList(json['rankReasons']),
      routeTarget: ApiJson.optionalString(json['routeTarget']),
      trust: MarketplaceDiscoveryTrust.fromJson(ApiJson.map(json['trust'])),
      availability: MarketplaceDiscoveryAvailability.fromJson(
        ApiJson.map(json['availability']),
      ),
      commerce: MarketplaceDiscoveryCommerce.fromJson(
        ApiJson.map(json['commerce']),
      ),
      healthcare: MarketplaceDiscoveryHealthcare.fromJson(
        ApiJson.map(json['healthcare']),
      ),
      tags: ApiJson.stringList(json['tags']),
      source: ApiJson.stringValue(json['source']),
    );
  }
}

class MarketplaceDiscoveryTrust {
  const MarketplaceDiscoveryTrust({
    required this.verified,
    required this.verifiedProvider,
    required this.verifiedPharmacy,
    required this.moderationSafe,
    required this.approved,
    required this.escrowAvailable,
    required this.protectedCheckoutAvailable,
    required this.trustScore,
    required this.safetyHistory,
    required this.badges,
    this.approvedAt,
  });

  final bool verified;
  final bool verifiedProvider;
  final bool verifiedPharmacy;
  final bool moderationSafe;
  final bool approved;
  final bool escrowAvailable;
  final bool protectedCheckoutAvailable;
  final double trustScore;
  final String safetyHistory;
  final List<MarketplaceDiscoveryTrustBadge> badges;
  final String? approvedAt;

  factory MarketplaceDiscoveryTrust.fromJson(Map<String, Object?> json) {
    return MarketplaceDiscoveryTrust(
      verified: ApiJson.boolValue(json['verified']),
      verifiedProvider: ApiJson.boolValue(json['verifiedProvider']),
      verifiedPharmacy: ApiJson.boolValue(json['verifiedPharmacy']),
      moderationSafe: ApiJson.boolValue(json['moderationSafe']),
      approved: ApiJson.boolValue(json['approved']),
      escrowAvailable: ApiJson.boolValue(json['escrowAvailable']),
      protectedCheckoutAvailable: ApiJson.boolValue(
        json['protectedCheckoutAvailable'],
      ),
      trustScore: ApiJson.doubleValue(json['trustScore']),
      safetyHistory: ApiJson.stringValue(json['safetyHistory'], 'clear'),
      badges: ApiJson.mapList(
        json['badges'],
      ).map(MarketplaceDiscoveryTrustBadge.fromJson).toList(growable: false),
      approvedAt: ApiJson.optionalString(json['approvedAt']),
    );
  }
}

class MarketplaceDiscoveryTrustBadge {
  const MarketplaceDiscoveryTrustBadge({
    required this.id,
    required this.label,
    required this.tone,
  });

  final String id;
  final String label;
  final String tone;

  factory MarketplaceDiscoveryTrustBadge.fromJson(Map<String, Object?> json) {
    return MarketplaceDiscoveryTrustBadge(
      id: ApiJson.stringValue(json['id']),
      label: ApiJson.stringValue(json['label']),
      tone: ApiJson.stringValue(json['tone'], 'neutral'),
    );
  }
}

class MarketplaceDiscoveryAvailability {
  const MarketplaceDiscoveryAvailability({
    required this.availableNow,
    required this.emergencyAvailable,
    required this.homeVisits,
    required this.remoteConsultations,
    required this.dayNight,
    this.teamPreference,
    this.responseSpeed,
    this.freshness,
  });

  final bool availableNow;
  final bool emergencyAvailable;
  final bool homeVisits;
  final bool remoteConsultations;
  final String dayNight;
  final String? teamPreference;
  final String? responseSpeed;
  final String? freshness;

  factory MarketplaceDiscoveryAvailability.fromJson(Map<String, Object?> json) {
    return MarketplaceDiscoveryAvailability(
      availableNow: ApiJson.boolValue(json['availableNow']),
      emergencyAvailable: ApiJson.boolValue(json['emergencyAvailable']),
      homeVisits: ApiJson.boolValue(json['homeVisits']),
      remoteConsultations: ApiJson.boolValue(json['remoteConsultations']),
      dayNight: ApiJson.stringValue(json['dayNight'], 'unknown'),
      teamPreference: ApiJson.optionalString(json['teamPreference']),
      responseSpeed: ApiJson.optionalString(json['responseSpeed']),
      freshness: ApiJson.optionalString(json['freshness']),
    );
  }
}

class MarketplaceDiscoveryCommerce {
  const MarketplaceDiscoveryCommerce({
    required this.escrowAvailable,
    required this.protectedCheckoutAvailable,
    this.price,
    this.currency,
    this.checkoutCopy,
    this.stockStatus,
  });

  final double? price;
  final String? currency;
  final bool escrowAvailable;
  final bool protectedCheckoutAvailable;
  final String? checkoutCopy;
  final String? stockStatus;

  factory MarketplaceDiscoveryCommerce.fromJson(Map<String, Object?> json) {
    return MarketplaceDiscoveryCommerce(
      price: ApiJson.optionalDouble(json['price']),
      currency: ApiJson.optionalString(json['currency']),
      escrowAvailable: ApiJson.boolValue(json['escrowAvailable']),
      protectedCheckoutAvailable: ApiJson.boolValue(
        json['protectedCheckoutAvailable'],
      ),
      checkoutCopy: ApiJson.optionalString(json['checkoutCopy']),
      stockStatus: ApiJson.optionalString(json['stockStatus']),
    );
  }
}

class MarketplaceDiscoveryHealthcare {
  const MarketplaceDiscoveryHealthcare({
    required this.specializations,
    required this.languages,
    required this.qualifications,
    this.yearsExperience,
    this.completedVisits,
    this.serviceRadiusKm,
  });

  final List<String> specializations;
  final List<String> languages;
  final List<String> qualifications;
  final int? yearsExperience;
  final int? completedVisits;
  final double? serviceRadiusKm;

  factory MarketplaceDiscoveryHealthcare.fromJson(Map<String, Object?> json) {
    return MarketplaceDiscoveryHealthcare(
      specializations: ApiJson.stringList(json['specializations']),
      languages: ApiJson.stringList(json['languages']),
      qualifications: ApiJson.stringList(json['qualifications']),
      yearsExperience: _optionalInt(json['yearsExperience']),
      completedVisits: _optionalInt(json['completedVisits']),
      serviceRadiusKm: ApiJson.optionalDouble(json['serviceRadiusKm']),
    );
  }
}

class MarketplaceDiscoveryRail {
  const MarketplaceDiscoveryRail({
    required this.id,
    required this.title,
    required this.items,
  });

  final String id;
  final String title;
  final List<MarketplaceDiscoveryCard> items;

  factory MarketplaceDiscoveryRail.fromJson(Map<String, Object?> json) {
    return MarketplaceDiscoveryRail(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title']),
      items: ApiJson.mapList(
        json['items'],
      ).map(MarketplaceDiscoveryCard.fromJson).toList(growable: false),
    );
  }
}

class MarketplaceDiscoveryAnalytics {
  const MarketplaceDiscoveryAnalytics({
    required this.accepted,
    required this.events,
  });

  final int accepted;
  final List<MarketplaceDiscoveryAnalyticsEvent> events;

  factory MarketplaceDiscoveryAnalytics.fromJson(Map<String, Object?> json) {
    return MarketplaceDiscoveryAnalytics(
      accepted: ApiJson.intValue(json['accepted']),
      events: ApiJson.mapList(json['events'])
          .map(MarketplaceDiscoveryAnalyticsEvent.fromJson)
          .toList(growable: false),
    );
  }
}

class MarketplaceDiscoveryAnalyticsEvent {
  const MarketplaceDiscoveryAnalyticsEvent({
    required this.id,
    required this.eventName,
  });

  final String id;
  final String eventName;

  factory MarketplaceDiscoveryAnalyticsEvent.fromJson(
    Map<String, Object?> json,
  ) {
    return MarketplaceDiscoveryAnalyticsEvent(
      id: ApiJson.stringValue(json['id']),
      eventName: ApiJson.stringValue(json['eventName']),
    );
  }
}

bool? _optionalBool(Object? value) {
  if (value == null) {
    return null;
  }
  return ApiJson.boolValue(value);
}

int? _optionalInt(Object? value) {
  if (value == null) {
    return null;
  }
  return ApiJson.intValue(value);
}
