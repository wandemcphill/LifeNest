import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import '../../search/data/search_repository.dart';

const medicalProviderDiscoveryRoutePath = '/medical/search-documents/search';
const medicalProviderDiscoverySafetyCopy =
    'Provider discovery shows approved doctors and hospitals for professional review only. It does not diagnose, prescribe, or decide urgency.';
const medicalProviderDiscoveryAllowedTypes = <String>{
  'professional',
  'hospital',
};

class MedicalProviderDiscoveryRepository {
  const MedicalProviderDiscoveryRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<MedicalProviderDiscoveryResult> searchApprovedProviders(
    MedicalProviderDiscoveryQuery query,
  ) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.medicalSearchApprovedDocuments,
      queryParameters: query.toApiQueryParameters(),
    );

    return MedicalProviderDiscoveryResult.fromJson(ApiJson.map(response.body));
  }
}

class MedicalProviderDiscoveryQuery {
  const MedicalProviderDiscoveryQuery({
    this.query = '',
    this.source,
    this.reportId,
    this.district,
    this.type,
    this.latitude,
    this.longitude,
    this.radiusKm,
    this.providerCategory,
    this.specialization,
    this.homeVisit,
    this.remote,
    this.emergency,
    this.sameDay,
  });

  final String query;
  final String? source;
  final String? reportId;
  final String? district;
  final String? type;
  final double? latitude;
  final double? longitude;
  final double? radiusKm;
  final String? providerCategory;
  final String? specialization;
  final bool? homeVisit;
  final bool? remote;
  final bool? emergency;
  final bool? sameDay;

  factory MedicalProviderDiscoveryQuery.fromLocation(String location) {
    return MedicalProviderDiscoveryQuery.fromUri(Uri.parse(location));
  }

  factory MedicalProviderDiscoveryQuery.fromUri(Uri uri) {
    final params = uri.queryParameters;
    final requestedType = _optionalTrimmed(params['type']);
    final providerType =
        medicalProviderDiscoveryAllowedTypes.contains(requestedType)
        ? requestedType
        : null;

    return MedicalProviderDiscoveryQuery(
      query: _optionalTrimmed(params['q']) ?? '',
      source: _optionalTrimmed(params['source']),
      reportId: _optionalTrimmed(params['reportId']),
      district: _optionalTrimmed(params['district']),
      type: providerType,
      latitude: _finiteDouble(params['lat'] ?? params['latitude']),
      longitude: _finiteDouble(params['lng'] ?? params['longitude']),
      radiusKm: _finiteDouble(params['radiusKm'] ?? params['radius']),
      providerCategory: _optionalTrimmed(params['providerCategory']),
      specialization: _optionalTrimmed(params['specialization']),
      homeVisit: _optionalBool(params['homeVisit']),
      remote: _optionalBool(params['remote']),
      emergency: _optionalBool(params['emergency']),
      sameDay: _optionalBool(params['sameDay']),
    );
  }

  bool get hasGeoFilter => latitude != null && longitude != null;

  Map<String, Object?> toApiQueryParameters() {
    return <String, Object?>{
      if (query.trim().isNotEmpty) 'q': query.trim(),
      if (source != null) 'source': source,
      if (reportId != null) 'reportId': reportId,
      if (district != null) 'district': district,
      if (type != null) 'type': type,
      if (latitude != null) 'lat': latitude,
      if (longitude != null) 'lng': longitude,
      if (radiusKm != null) 'radiusKm': radiusKm,
      if (providerCategory != null) 'providerCategory': providerCategory,
      if (specialization != null) 'specialization': specialization,
      if (homeVisit != null) 'homeVisit': homeVisit,
      if (remote != null) 'remote': remote,
      if (emergency != null) 'emergency': emergency,
      if (sameDay != null) 'sameDay': sameDay,
    };
  }

  Uri toUri() {
    final params = toApiQueryParameters().map(
      (key, value) => MapEntry(key, value.toString()),
    );

    return Uri(
      path: medicalProviderDiscoveryRoutePath,
      queryParameters: params,
    );
  }
}

class MedicalProviderDiscoveryResult {
  const MedicalProviderDiscoveryResult({
    required this.search,
    required this.providerDiscovery,
  });

  final SearchResponse search;
  final MedicalProviderDiscoveryDisclosure providerDiscovery;

  factory MedicalProviderDiscoveryResult.fromJson(Map<String, Object?> json) {
    final searchJson = ApiJson.map(json['search']);
    return MedicalProviderDiscoveryResult(
      search: SearchResponse.fromJson(searchJson.isEmpty ? json : searchJson),
      providerDiscovery: MedicalProviderDiscoveryDisclosure.fromJson(
        ApiJson.map(json['providerDiscovery']),
      ),
    );
  }

  List<SearchResult> get approvedProviders {
    return List<SearchResult>.unmodifiable(
      search.results.where(MedicalProviderDiscoveryProviderPolicy.canDisplay),
    );
  }
}

class MedicalProviderDiscoveryDisclosure {
  const MedicalProviderDiscoveryDisclosure({
    required this.mode,
    required this.allowedTypes,
    required this.queryContext,
    required this.safetyCopy,
  });

  final String mode;
  final List<String> allowedTypes;
  final MedicalProviderDiscoveryContext queryContext;
  final String safetyCopy;

  factory MedicalProviderDiscoveryDisclosure.fromJson(
    Map<String, Object?> json,
  ) {
    return MedicalProviderDiscoveryDisclosure(
      mode: ApiJson.stringValue(json['mode'], 'professional_review'),
      allowedTypes: ApiJson.stringList(json['allowedTypes'])
          .where(medicalProviderDiscoveryAllowedTypes.contains)
          .toList(growable: false),
      queryContext: MedicalProviderDiscoveryContext.fromJson(
        ApiJson.map(json['queryContext']),
      ),
      safetyCopy:
          _optionalTrimmed(json['safetyCopy']) ??
          medicalProviderDiscoverySafetyCopy,
    );
  }
}

class MedicalProviderDiscoveryContext {
  const MedicalProviderDiscoveryContext({
    this.source,
    this.reportId,
    this.district,
    this.latitude,
    this.longitude,
    this.radiusKm,
  });

  final String? source;
  final String? reportId;
  final String? district;
  final double? latitude;
  final double? longitude;
  final double? radiusKm;

  factory MedicalProviderDiscoveryContext.fromJson(Map<String, Object?> json) {
    return MedicalProviderDiscoveryContext(
      source: _optionalTrimmed(json['source']),
      reportId: _optionalTrimmed(json['reportId']),
      district: _optionalTrimmed(json['district']),
      latitude: _finiteDouble(json['lat'] ?? json['latitude']),
      longitude: _finiteDouble(json['lng'] ?? json['longitude']),
      radiusKm: _finiteDouble(json['radiusKm'] ?? json['radius']),
    );
  }
}

class MedicalProviderDiscoveryProviderPolicy {
  const MedicalProviderDiscoveryProviderPolicy._();

  static bool canDisplay(SearchResult result) {
    return medicalProviderDiscoveryAllowedTypes.contains(result.type) &&
        result.approved == true &&
        result.approvalStatus == 'approved' &&
        result.verified &&
        result.moderationSafe;
  }

  static String displayType(SearchResult result) {
    final category = providerCategoryLabel(result);
    if (category != null) {
      return category;
    }

    return switch (result.type) {
      'professional' => 'doctor',
      'hospital' => 'hospital',
      _ => 'provider',
    };
  }

  static String? providerCategoryLabel(SearchResult result) {
    final categories = _facetStringList(result.facets?['providerCategories']);
    if (categories.isEmpty) {
      return null;
    }

    return categories.first.replaceAll('_', ' ');
  }

  static String? priceRangeLabel(SearchResult result) {
    final range = ApiJson.optionalMap(result.facets?['priceRange']);
    if (range == null) {
      return null;
    }

    final min = ApiJson.optionalDouble(range['min']);
    final max = ApiJson.optionalDouble(range['max']);
    final currency = ApiJson.optionalString(range['currency']) ?? 'NGN';
    if (min == null || max == null) {
      return null;
    }

    if (min == max) {
      return '$currency ${min.toStringAsFixed(0)}';
    }

    return '$currency ${min.toStringAsFixed(0)}-${max.toStringAsFixed(0)}';
  }

  static bool facetFlag(SearchResult result, String key) {
    final facets = result.facets;
    return facets != null && facets.containsKey(key)
        ? ApiJson.boolValue(facets[key])
        : false;
  }

  static String accessibilityLabel(SearchResult result) {
    final distance = result.distanceKm == null
        ? ''
        : ', ${result.distanceKm!.toStringAsFixed(1)} kilometers away';
    return '${result.title}, approved ${displayType(result)} for professional review only$distance';
  }
}

String? _optionalTrimmed(Object? value) {
  final text = ApiJson.optionalString(value)?.trim();
  return text == null || text.isEmpty ? null : text;
}

double? _finiteDouble(Object? value) {
  final parsed = ApiJson.optionalDouble(value);
  if (parsed == null || !parsed.isFinite) {
    return null;
  }
  return parsed;
}

bool? _optionalBool(Object? value) {
  if (value == null) {
    return null;
  }

  if (value is bool) {
    return value;
  }

  final text = value.toString().trim().toLowerCase();
  if (text.isEmpty) {
    return null;
  }

  return const {'1', 'true', 'yes', 'on'}.contains(text);
}

List<String> _facetStringList(Object? value) {
  return ApiJson.stringList(value)
      .map((item) => item.replaceAll('_', ' '))
      .toList(growable: false);
}
