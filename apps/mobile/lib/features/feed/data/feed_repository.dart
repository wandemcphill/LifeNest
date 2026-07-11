import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class FeedRepository {
  const FeedRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<FeedResult> getFeed({
    String? district,
    String? userId,
    int? limit,
  }) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.feedHome,
      queryParameters: {
        if (district != null) 'district': district,
        if (userId != null) 'userId': userId,
        if (limit != null) 'limit': '$limit',
      },
    );
    return FeedResult.fromJson(ApiJson.map(response.body));
  }
}

class FeedResult {
  const FeedResult({required this.items, required this.sections});

  final List<FeedItem> items;
  final List<FeedSection> sections;

  factory FeedResult.fromJson(Map<String, Object?> json) {
    return FeedResult(
      items: ApiJson.mapList(json['items']).map(FeedItem.fromJson).toList(
        growable: false,
      ),
      sections: ApiJson.mapList(
        json['sections'],
      ).map(FeedSection.fromJson).toList(growable: false),
    );
  }
}

class FeedSection {
  const FeedSection({
    required this.id,
    required this.title,
    required this.items,
  });

  final String id;
  final String title;
  final List<FeedItem> items;

  factory FeedSection.fromJson(Map<String, Object?> json) {
    return FeedSection(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title']),
      items: ApiJson.mapList(
        json['items'],
      ).map(FeedItem.fromJson).toList(growable: false),
    );
  }
}

class FeedItem {
  const FeedItem({
    required this.id,
    required this.type,
    required this.district,
    required this.title,
    required this.subtitle,
    required this.route,
    required this.tags,
  });

  final String id;
  final String type;
  final String district;
  final String title;
  final String subtitle;
  final String route;
  final List<String> tags;

  factory FeedItem.fromJson(Map<String, Object?> json) {
    return FeedItem(
      id: ApiJson.stringValue(json['id']),
      type: ApiJson.stringValue(json['type']),
      district: ApiJson.stringValue(json['district']),
      title: ApiJson.stringValue(json['title']),
      subtitle: ApiJson.stringValue(json['subtitle']),
      route: ApiJson.stringValue(json['route']),
      tags: ApiJson.stringList(json['tags']),
    );
  }
}
