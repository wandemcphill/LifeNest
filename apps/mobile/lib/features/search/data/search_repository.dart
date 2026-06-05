import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class SearchEntityTypes {
  static const room = 'room';
  static const professional = 'professional';
  static const storefront = 'storefront';
  static const hospital = 'hospital';
  static const laboratory = 'laboratory';
  static const supportGroup = 'support_group';

  static const all = <String>[
    room,
    professional,
    storefront,
    hospital,
    laboratory,
    supportGroup,
  ];

  const SearchEntityTypes._();
}

class SearchRepository {
  final ApiClient _apiClient;

  const SearchRepository(this._apiClient);

  Future<SearchResponse> search(
    String query, {
    String? district,
    String? type,
    double? latitude,
    double? longitude,
    double? radiusKm,
  }) async {
    final response = await _apiClient.get(
      LifeNestApiRoutes.search,
      queryParameters: {
        'q': query,
        'district': district,
        'type': type,
        'lat': latitude,
        'lng': longitude,
        'radiusKm': radiusKm,
      },
    );

    return SearchResponse.fromJson(ApiJson.map(response.body));
  }

  Future<SearchResponse> rankedSearch({
    String query = '',
    SearchFilters filters = const SearchFilters(),
    SearchRankingContext ranking = const SearchRankingContext(),
  }) async {
    final response = await _apiClient.post(
      '${LifeNestApiRoutes.search}/ranked',
      body: {
        'query': query,
        'filters': filters.toJson(),
        'ranking': ranking.toJson(),
      },
    );

    return SearchResponse.fromJson(ApiJson.map(response.body));
  }

  Future<SearchIndexResult> indexDocument(SearchDocument document) async {
    final response = await _apiClient.post(
      '${LifeNestApiRoutes.search}/index',
      body: document.toJson(),
    );

    return SearchIndexResult.fromJson(ApiJson.map(response.body));
  }

  Future<List<String>> listSearchableEntities() async {
    final response = await _apiClient.get(
      '${LifeNestApiRoutes.search}/entities',
    );
    return ApiJson.stringList(response.body);
  }

  Future<SearchIndexingPolicy> getIndexingPolicy() async {
    final response = await _apiClient.get(
      '${LifeNestApiRoutes.search}/indexing-policy',
    );

    return SearchIndexingPolicy.fromJson(ApiJson.map(response.body));
  }
}

class SearchFilters {
  final String? district;
  final String? type;
  final String? approvalStatus;

  const SearchFilters({this.district, this.type, this.approvalStatus});

  Map<String, Object?> toJson() {
    return {
      if (district != null) 'district': district,
      if (type != null) 'type': type,
      if (approvalStatus != null) 'approvalStatus': approvalStatus,
    };
  }

  factory SearchFilters.fromJson(Map<String, Object?> json) {
    return SearchFilters(
      district: ApiJson.optionalString(json['district']),
      type: ApiJson.optionalString(json['type']),
      approvalStatus: ApiJson.optionalString(json['approvalStatus']),
    );
  }
}

class SearchRankingContext {
  final SemanticRankingSignal? semantic;
  final GeoRankingSignal? geo;
  final Map<String, double>? weights;

  const SearchRankingContext({this.semantic, this.geo, this.weights});

  Map<String, Object?> toJson() {
    return {
      if (semantic != null) 'semantic': semantic!.toJson(),
      if (geo != null) 'geo': geo!.toJson(),
      if (weights != null) 'weights': weights,
    };
  }

  factory SearchRankingContext.fromJson(Map<String, Object?> json) {
    final semanticJson = ApiJson.optionalMap(json['semantic']);
    final geoJson = ApiJson.optionalMap(json['geo']);
    final weightsJson = ApiJson.optionalMap(json['weights']);

    return SearchRankingContext(
      semantic: semanticJson == null
          ? null
          : SemanticRankingSignal.fromJson(semanticJson),
      geo: geoJson == null ? null : GeoRankingSignal.fromJson(geoJson),
      weights: weightsJson == null
          ? null
          : weightsJson.map(
              (key, value) => MapEntry(key, ApiJson.doubleValue(value)),
            ),
    );
  }
}

class SemanticRankingSignal {
  final List<double>? embedding;
  final List<String>? keywords;
  final double? weight;

  const SemanticRankingSignal({this.embedding, this.keywords, this.weight});

  Map<String, Object?> toJson() {
    return {
      if (embedding != null) 'embedding': embedding,
      if (keywords != null) 'keywords': keywords,
      if (weight != null) 'weight': weight,
    };
  }

  factory SemanticRankingSignal.fromJson(Map<String, Object?> json) {
    return SemanticRankingSignal(
      embedding: _doubleList(json['embedding']),
      keywords: ApiJson.stringList(json['keywords']),
      weight: ApiJson.optionalDouble(json['weight']),
    );
  }
}

class GeoRankingSignal {
  final GeoPoint? origin;
  final double? radiusKm;
  final double? weight;

  const GeoRankingSignal({this.origin, this.radiusKm, this.weight});

  Map<String, Object?> toJson() {
    return {
      if (origin != null) 'origin': origin!.toJson(),
      if (radiusKm != null) 'radiusKm': radiusKm,
      if (weight != null) 'weight': weight,
    };
  }

  factory GeoRankingSignal.fromJson(Map<String, Object?> json) {
    final originJson = ApiJson.optionalMap(json['origin']);

    return GeoRankingSignal(
      origin: originJson == null ? null : GeoPoint.fromJson(originJson),
      radiusKm: ApiJson.optionalDouble(json['radiusKm']),
      weight: ApiJson.optionalDouble(json['weight']),
    );
  }
}

class GeoPoint {
  final double latitude;
  final double longitude;

  const GeoPoint({required this.latitude, required this.longitude});

  Map<String, Object?> toJson() {
    return {'latitude': latitude, 'longitude': longitude};
  }

  factory GeoPoint.fromJson(Map<String, Object?> json) {
    return GeoPoint(
      latitude: ApiJson.doubleValue(json['latitude']),
      longitude: ApiJson.doubleValue(json['longitude']),
    );
  }
}

class SearchResponse {
  final String query;
  final SearchFilters filters;
  final SearchRankingContext ranking;
  final List<SearchResult> results;

  const SearchResponse({
    required this.query,
    required this.filters,
    required this.ranking,
    required this.results,
  });

  factory SearchResponse.fromJson(Map<String, Object?> json) {
    return SearchResponse(
      query: ApiJson.stringValue(json['query']),
      filters: SearchFilters.fromJson(ApiJson.map(json['filters'])),
      ranking: SearchRankingContext.fromJson(ApiJson.map(json['ranking'])),
      results: ApiJson.mapList(
        json['results'],
      ).map(SearchResult.fromJson).toList(growable: false),
    );
  }
}

class SearchDocument {
  final String id;
  final String type;
  final String title;
  final String? district;
  final bool verified;
  final double? rating;
  final bool moderationSafe;
  final bool? approved;
  final String? approvalStatus;
  final String? approvedBy;
  final String? approvedAt;
  final GeoPoint? coordinates;
  final List<double>? semanticVector;
  final List<String>? languages;
  final Map<String, Object?>? facets;
  final List<String> tags;

  const SearchDocument({
    required this.id,
    required this.type,
    required this.title,
    this.district,
    this.verified = false,
    this.rating,
    this.moderationSafe = true,
    this.approved,
    this.approvalStatus,
    this.approvedBy,
    this.approvedAt,
    this.coordinates,
    this.semanticVector,
    this.languages,
    this.facets,
    this.tags = const <String>[],
  });

  Map<String, Object?> toJson() {
    return {
      'id': id,
      'type': type,
      'title': title,
      if (district != null) 'district': district,
      'verified': verified,
      if (rating != null) 'rating': rating,
      'moderationSafe': moderationSafe,
      if (approved != null) 'approved': approved,
      if (approvalStatus != null) 'approvalStatus': approvalStatus,
      if (approvedBy != null) 'approvedBy': approvedBy,
      if (approvedAt != null) 'approvedAt': approvedAt,
      if (coordinates != null) 'coordinates': coordinates!.toJson(),
      if (semanticVector != null) 'semanticVector': semanticVector,
      if (languages != null) 'languages': languages,
      if (facets != null) 'facets': facets,
      'tags': tags,
    };
  }

  factory SearchDocument.fromJson(Map<String, Object?> json) {
    final coordinatesJson = ApiJson.optionalMap(json['coordinates']);

    return SearchDocument(
      id: ApiJson.stringValue(json['id']),
      type: ApiJson.stringValue(json['type']),
      title: ApiJson.stringValue(json['title']),
      district: ApiJson.optionalString(json['district']),
      verified: ApiJson.boolValue(json['verified']),
      rating: ApiJson.optionalDouble(json['rating']),
      moderationSafe: ApiJson.boolValue(json['moderationSafe']),
      approved: json.containsKey('approved')
          ? ApiJson.boolValue(json['approved'])
          : null,
      approvalStatus: ApiJson.optionalString(json['approvalStatus']),
      approvedBy: ApiJson.optionalString(json['approvedBy']),
      approvedAt: ApiJson.optionalString(json['approvedAt']),
      coordinates: coordinatesJson == null
          ? null
          : GeoPoint.fromJson(coordinatesJson),
      semanticVector: _doubleList(json['semanticVector']),
      languages: ApiJson.stringList(json['languages']),
      facets: ApiJson.optionalMap(json['facets']),
      tags: ApiJson.stringList(json['tags']),
    );
  }
}

class SearchResult extends SearchDocument {
  final double? distanceKm;
  final List<String> rankReasons;
  final double score;
  final double? semanticScore;
  final double textScore;

  const SearchResult({
    required super.id,
    required super.type,
    required super.title,
    super.district,
    super.verified,
    super.rating,
    super.moderationSafe,
    super.approved,
    super.approvalStatus,
    super.approvedBy,
    super.approvedAt,
    super.coordinates,
    super.semanticVector,
    super.languages,
    super.facets,
    super.tags,
    this.distanceKm,
    this.rankReasons = const <String>[],
    this.score = 0,
    this.semanticScore,
    this.textScore = 0,
  });

  factory SearchResult.fromJson(Map<String, Object?> json) {
    final document = SearchDocument.fromJson(json);

    return SearchResult(
      id: document.id,
      type: document.type,
      title: document.title,
      district: document.district,
      verified: document.verified,
      rating: document.rating,
      moderationSafe: document.moderationSafe,
      approved: document.approved,
      approvalStatus: document.approvalStatus,
      approvedBy: document.approvedBy,
      approvedAt: document.approvedAt,
      coordinates: document.coordinates,
      semanticVector: document.semanticVector,
      languages: document.languages,
      facets: document.facets,
      tags: document.tags,
      distanceKm: ApiJson.optionalDouble(json['distanceKm']),
      rankReasons: ApiJson.stringList(json['rankReasons']),
      score: ApiJson.doubleValue(json['score']),
      semanticScore: ApiJson.optionalDouble(json['semanticScore']),
      textScore: ApiJson.doubleValue(json['textScore']),
    );
  }
}

class SearchIndexResult {
  final bool indexed;
  final String? reason;
  final List<String> rejectionReasons;
  final SearchDocument? document;

  const SearchIndexResult({
    required this.indexed,
    this.reason,
    this.rejectionReasons = const <String>[],
    this.document,
  });

  factory SearchIndexResult.fromJson(Map<String, Object?> json) {
    final documentJson = ApiJson.optionalMap(json['document']);

    return SearchIndexResult(
      indexed: ApiJson.boolValue(json['indexed']),
      reason: ApiJson.optionalString(json['reason']),
      rejectionReasons: ApiJson.stringList(json['rejectionReasons']),
      document: documentJson == null
          ? null
          : SearchDocument.fromJson(documentJson),
    );
  }
}

class SearchIndexingPolicy {
  final bool approvalRequired;
  final List<String> indexedStatuses;
  final List<String> requirements;
  final List<String> rankingSignals;

  const SearchIndexingPolicy({
    required this.approvalRequired,
    required this.indexedStatuses,
    required this.requirements,
    required this.rankingSignals,
  });

  factory SearchIndexingPolicy.fromJson(Map<String, Object?> json) {
    return SearchIndexingPolicy(
      approvalRequired: ApiJson.boolValue(json['approvalRequired']),
      indexedStatuses: ApiJson.stringList(json['indexedStatuses']),
      requirements: ApiJson.stringList(json['requirements']),
      rankingSignals: ApiJson.stringList(json['rankingSignals']),
    );
  }
}

List<double>? _doubleList(Object? value) {
  if (value is! Iterable) {
    return null;
  }

  return List<double>.unmodifiable(
    value.map((item) => ApiJson.doubleValue(item)),
  );
}
