import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import '../data/care_record_source.dart';
import 'care_paper.dart';

class ContentDetailRepository {
  ContentDetailRepository(this.client);

  final ApiClient client;

  Future<List<ContentArticle>> listFeed({String? district}) async {
    final response = await client.get(
      LifeNestApiEndpoints.feedHome,
      queryParameters: {
        'limit': 50,
        if (district != null && district.trim().isNotEmpty) 'district': district.trim(),
      },
    );
    return _articles(response.body);
  }

  Future<ContentListSnapshot> listDistrictWithFallback(String district) async {
    try {
      final articles = await listFeed(district: district);
      return ContentListSnapshot(articles: articles);
    } catch (_) {
      return ContentListSnapshot(
        articles: ContentArticle.demoCatalog
            .where((item) => item.district == district)
            .toList(growable: false),
        source: CareRecordSource.offlineFallback,
        fallbackReason: 'repository_unavailable',
      );
    }
  }

  /// Scans the home feed, including section items, for [contentId].
  Future<ContentArticle> findById(String contentId) async {
    final id = contentId.trim();
    if (id.isEmpty) {
      return ContentArticle.missing(
        '',
        source: CareRecordSource.offlineFallback,
        fallbackReason: 'missing_id',
      );
    }
    try {
      final articles = await listFeed();
      final match = firstMatch(articles, (item) => item.id == id);
      if (match != null) {
        return match.asLive();
      }
      return ContentArticle.missing(id, source: CareRecordSource.live);
    } catch (_) {
      return ContentArticle.demoById(id) ??
          ContentArticle.missing(
            id,
            source: CareRecordSource.offlineFallback,
            fallbackReason: 'repository_unavailable',
          );
    }
  }

  List<ContentArticle> _articles(Object? body) {
    final map = ApiJson.map(body);
    final direct = readApiRecords(map['items'] ?? body);
    final fromSections = <Map<String, Object?>>[
      for (final section in readApiRecords(map['sections']))
        ...readApiRecords(section['items']),
    ];
    final seen = <String>{};
    final articles = <ContentArticle>[];
    for (final json in <Map<String, Object?>>[...direct, ...fromSections]) {
      final article = ContentArticle.fromJson(json);
      if (article.id.isEmpty || !seen.add(article.id)) {
        continue;
      }
      articles.add(article);
    }
    return List<ContentArticle>.unmodifiable(articles);
  }
}

class ContentArticle {
  const ContentArticle({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.found,
    this.type = 'note',
    this.district = '',
    this.route = '',
    this.source = CareRecordSource.live,
    this.fallbackReason,
  });

  final String id;
  final String title;
  final String subtitle;
  final String type;
  final String district;
  final String route;
  final bool found;
  final CareRecordSource source;
  final String? fallbackReason;

  factory ContentArticle.fromJson(Map<String, Object?> json) {
    final id = ApiJson.stringValue(json['id']);
    final title = ApiJson.stringValue(json['title'], 'Content');
    return ContentArticle(
      id: id,
      title: title,
      subtitle: ApiJson.stringValue(json['subtitle']),
      type: ApiJson.stringValue(json['type'], 'note'),
      district: ApiJson.stringValue(json['district']),
      route: ApiJson.stringValue(json['route']),
      found: id.isNotEmpty,
    );
  }

  ContentArticle asLive() {
    return ContentArticle(
      id: id,
      title: title,
      subtitle: subtitle,
      type: type,
      district: district,
      route: route,
      found: found,
    );
  }

  static const List<ContentArticle> demoCatalog = <ContentArticle>[
    ContentArticle(
      id: 'content-medsphere-visit',
      title: 'What to bring to a visit',
      subtitle: 'A short note on arrival, questions, and follow-up.',
      type: 'note',
      district: LifeNestDistrictCodes.medSphere,
      route: '/consultations',
      found: true,
      source: CareRecordSource.offlineFallback,
      fallbackReason: 'demo_seed',
    ),
    ContentArticle(
      id: 'content-medsphere-video',
      title: 'How a video visit works',
      subtitle: 'Lobby, token, and the controls you will see on screen.',
      type: 'note',
      district: LifeNestDistrictCodes.medSphere,
      route: '/consultations',
      found: true,
      source: CareRecordSource.offlineFallback,
      fallbackReason: 'demo_seed',
    ),
  ];

  static ContentArticle? demoById(String contentId) {
    return firstMatch(demoCatalog, (item) => item.id == contentId.trim());
  }

  static ContentArticle missing(
    String contentId, {
    required CareRecordSource source,
    String? fallbackReason,
  }) {
    return ContentArticle(
      id: contentId,
      title: 'Content unavailable',
      subtitle: '',
      found: false,
      source: source,
      fallbackReason: fallbackReason,
    );
  }
}

class ContentListSnapshot {
  const ContentListSnapshot({
    required this.articles,
    this.source = CareRecordSource.live,
    this.fallbackReason,
  });

  final List<ContentArticle> articles;
  final CareRecordSource source;
  final String? fallbackReason;

  factory ContentListSnapshot.demo({String reason = 'demo_seed'}) {
    return ContentListSnapshot(
      articles: ContentArticle.demoCatalog,
      source: CareRecordSource.offlineFallback,
      fallbackReason: reason,
    );
  }
}

class ContentDetailScreen extends StatefulWidget {
  const ContentDetailScreen({
    super.key,
    required this.contentId,
    this.repository,
  });

  final String contentId;
  final ContentDetailRepository? repository;

  @override
  State<ContentDetailScreen> createState() => _ContentDetailScreenState();
}

class _ContentDetailScreenState extends State<ContentDetailScreen> {
  late Future<ContentArticle> _future = _load();

  Future<ContentArticle> _load() async {
    final repository = widget.repository;
    final id = widget.contentId.trim();
    if (repository == null) {
      return ContentArticle.demoById(id) ??
          ContentArticle.missing(
            id,
            source: CareRecordSource.offlineFallback,
            fallbackReason: 'demo_seed',
          );
    }
    return repository.findById(id);
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<ContentArticle>(
      future: _future,
      builder: (context, snapshot) {
        final article = snapshot.data ??
            ContentArticle.missing(
              widget.contentId,
              source: CareRecordSource.offlineFallback,
              fallbackReason: 'pending',
            );
        final loading = snapshot.connectionState != ConnectionState.done &&
            widget.repository != null;
        return CarePaperPage(
          pageKey: const Key('content-detail'),
          children: [
            const LifeNestPageHeader(
              title: 'Content detail',
              line: 'A note from the LifeNest feed.',
            ),
            const SizedBox(height: 16),
            careSourceStatus(article.source, loading: loading),
            const SizedBox(height: 16),
            if (!article.found)
              LifeNestStatusMessage(
                title: 'Content unavailable',
                body: 'Content ${widget.contentId} was not in the feed.',
              )
            else ...[
              LifeNestRecordCard(
                kicker: article.district.isEmpty ? article.type : article.district,
                title: article.title,
                detail: article.subtitle,
              ),
              if (article.route.startsWith('/')) ...[
                const SizedBox(height: 12),
                TextButton(
                  style: careTextButton,
                  onPressed: () => openCareRoute(context, article.route),
                  child: const Text('Open linked route'),
                ),
              ],
            ],
          ],
        );
      },
    );
  }
}
