import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class CreatorContentRepository {
  final ApiClient _apiClient;

  const CreatorContentRepository(this._apiClient);

  Future<List<CreatorContentItem>> listContent({String? status}) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.creatorContentItems,
      queryParameters: status == null ? null : {'status': status},
    );

    return ApiJson.mapList(
      response.body,
    ).map(CreatorContentItem.fromJson).toList(growable: false);
  }

  Future<CreatorContentItem> getContent(String id) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.creatorContentItem(id),
    );

    return CreatorContentItem.fromJson(ApiJson.map(response.body));
  }

  Future<CreatorContentItem> createContent(
    CreatorContentDraftCommand command,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.creatorContentItems,
      body: command.toJson(),
    );

    return CreatorContentItem.fromJson(ApiJson.map(response.body));
  }

  Future<CreatorContentItem> updateContent(
    String id,
    CreatorContentDraftCommand command,
  ) async {
    final response = await _apiClient.patch(
      LifeNestApiEndpoints.creatorContentItem(id),
      body: command.toJson(),
    );

    return CreatorContentItem.fromJson(ApiJson.map(response.body));
  }

  Future<CreatorContentItem> scheduleContent(
    String id,
    String scheduledFor,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.creatorContentSchedule(id),
      body: {'scheduledFor': scheduledFor},
    );

    return CreatorContentItem.fromJson(ApiJson.map(response.body));
  }

  Future<CreatorContentItem> unscheduleContent(String id) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.creatorContentUnschedule(id),
    );

    return CreatorContentItem.fromJson(ApiJson.map(response.body));
  }

  Future<CreatorContentItem> publishContent(String id) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.creatorContentPublish(id),
    );

    return CreatorContentItem.fromJson(ApiJson.map(response.body));
  }

  Future<CreatorContentItem> archiveContent(String id) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.creatorContentArchive(id),
    );

    return CreatorContentItem.fromJson(ApiJson.map(response.body));
  }

  Future<void> deleteContent(String id) async {
    await _apiClient.delete(LifeNestApiEndpoints.creatorContentItem(id));
  }
}

class CreatorContentDraftCommand {
  final String? title;
  final String? body;
  final String? category;
  final List<String>? tags;

  const CreatorContentDraftCommand({
    this.title,
    this.body,
    this.category,
    this.tags,
  });

  Map<String, Object?> toJson() {
    return {
      if (title != null) 'title': title,
      if (body != null) 'body': body,
      if (category != null) 'category': category,
      if (tags != null) 'tags': tags,
    };
  }
}

class CreatorContentItem {
  final String id;
  final String title;
  final String body;
  final String? category;
  final List<String> tags;
  final String status;
  final String? scheduledFor;
  final String? publishedAt;
  final String createdAt;
  final String updatedAt;

  const CreatorContentItem({
    required this.id,
    required this.title,
    required this.body,
    required this.tags,
    required this.status,
    required this.createdAt,
    required this.updatedAt,
    this.category,
    this.scheduledFor,
    this.publishedAt,
  });

  bool get isDraft => status == 'draft';
  bool get isScheduled => status == 'scheduled';
  bool get isPublished => status == 'published';
  bool get isArchived => status == 'archived';

  factory CreatorContentItem.fromJson(Map<String, Object?> json) {
    return CreatorContentItem(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title']),
      body: ApiJson.stringValue(json['body']),
      category: json['category'] == null
          ? null
          : ApiJson.stringValue(json['category']),
      tags: ApiJson.stringList(json['tags']),
      status: ApiJson.stringValue(json['status'], 'draft'),
      scheduledFor: json['scheduledFor'] == null
          ? null
          : ApiJson.stringValue(json['scheduledFor']),
      publishedAt: json['publishedAt'] == null
          ? null
          : ApiJson.stringValue(json['publishedAt']),
      createdAt: ApiJson.stringValue(json['createdAt']),
      updatedAt: ApiJson.stringValue(json['updatedAt']),
    );
  }
}
