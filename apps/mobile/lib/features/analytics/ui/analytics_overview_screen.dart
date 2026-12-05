import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/network/api_client.dart';
import '../data/analytics_repository.dart';

const _paper = Color(0xFFF6F4F0);

class AnalyticsOverviewScreen extends StatefulWidget {
  const AnalyticsOverviewScreen({
    super.key,
    required this.title,
    this.repository,
    this.creatorId,
    this.creatorMode = false,
  });

  final String title;
  final AnalyticsRepository? repository;
  final String? creatorId;
  final bool creatorMode;

  @override
  State<AnalyticsOverviewScreen> createState() =>
      _AnalyticsOverviewScreenState();
}

class _AnalyticsOverviewScreenState extends State<AnalyticsOverviewScreen> {
  late Future<_AnalyticsBoard?> _future = _load();

  @override
  void didUpdateWidget(AnalyticsOverviewScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.creatorId != widget.creatorId ||
        oldWidget.creatorMode != widget.creatorMode) {
      _future = _load();
    }
  }

  Future<_AnalyticsBoard?> _load() async {
    final repository = widget.repository;
    final creatorId = widget.creatorId?.trim() ?? '';
    if (repository == null || (widget.creatorMode && creatorId.isEmpty)) {
      return null;
    }
    if (widget.creatorMode) {
      try {
        return _AnalyticsBoard(
          insights: await repository.creatorInsights(creatorId),
        );
      } catch (error) {
        return _AnalyticsBoard(
          error: apiFailureText(
            error,
            fallback: 'Creator metrics could not be loaded.',
          ),
        );
      }
    }

    AnalyticsReport? report;
    String? reportError;
    List<AnalyticsActiveEntity>? rooms;
    String? roomsError;
    List<AnalyticsActiveEntity>? replays;
    String? replaysError;
    try {
      report = await repository.report();
    } catch (error) {
      reportError = apiFailureText(
        error,
        fallback: 'The analytics report could not be loaded.',
      );
    }
    try {
      rooms = await repository.activeRooms();
    } catch (error) {
      roomsError = apiFailureText(
        error,
        fallback: 'Active rooms could not be loaded.',
      );
    }
    try {
      replays = await repository.activeReplays();
    } catch (error) {
      replaysError = apiFailureText(
        error,
        fallback: 'Active replays could not be loaded.',
      );
    }
    return _AnalyticsBoard(
      report: report,
      reportError: reportError,
      rooms: rooms,
      roomsError: roomsError,
      replays: replays,
      replaysError: replaysError,
    );
  }

  @override
  Widget build(BuildContext context) {
    final creatorId = widget.creatorId?.trim() ?? '';
    return Scaffold(
      backgroundColor: _paper,
      body: SafeArea(
        child: FutureBuilder<_AnalyticsBoard?>(
          future: _future,
          builder: (context, snapshot) {
            final waiting =
                widget.repository != null &&
                !(widget.creatorMode && creatorId.isEmpty) &&
                snapshot.connectionState != ConnectionState.done;
            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                LifeNestPageHeader(
                  title: widget.title,
                  line: widget.creatorMode
                      ? 'Creator metrics from the analytics feed.'
                      : 'Platform metrics from the analytics feed.',
                ),
                if (creatorId.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  LifeNestRecordCard(title: 'Creator scope', detail: creatorId),
                ],
                const SizedBox(height: 16),
                if (waiting)
                  const LifeNestStatusMessage(
                    title: 'Loading analytics',
                    body: 'Waiting for the analytics feed.',
                  )
                else if (snapshot.data == null)
                  LifeNestStatusMessage(
                    title: 'Analytics data unavailable',
                    body: widget.repository == null
                        ? 'No analytics repository is attached, so no metrics are shown.'
                        : 'A creator id is required before creator metrics can load.',
                  )
                else
                  _BoardView(board: snapshot.data!),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _BoardView extends StatelessWidget {
  const _BoardView({required this.board});

  final _AnalyticsBoard board;

  @override
  Widget build(BuildContext context) {
    final insights = board.insights;
    if (insights != null || board.error != null && board.report == null) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (board.error != null)
            LifeNestStatusMessage(
              title: 'Creator metrics unavailable',
              body: board.error!,
            )
          else if (insights == null || !insights.present)
            const LifeNestStatusMessage(
              title: 'Creator metrics empty',
              body: 'The creator analytics feed returned no metrics.',
            )
          else ...[
            _MetricBlock(title: 'Creator metrics', values: insights.metrics),
            _EntityBlock(
              title: 'Top rooms',
              entities: insights.topRooms,
              emptyBody: 'No top rooms were returned for this creator.',
            ),
            _EntityBlock(
              title: 'Top replays',
              entities: insights.topReplays,
              emptyBody: 'No top replays were returned for this creator.',
            ),
          ],
        ],
      );
    }

    final report = board.report;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (board.reportError != null)
          LifeNestStatusMessage(
            title: 'Report unavailable',
            body: board.reportError!,
          )
        else if (report == null || !report.present)
          const LifeNestStatusMessage(
            title: 'Report empty',
            body: 'The analytics report returned no metrics.',
          )
        else ...[
          if (report.generatedAt.isNotEmpty)
            LifeNestRecordCard(
              title: 'Generated',
              detail: report.generatedAt,
            ),
          _MetricBlock(title: 'Totals', values: report.totals),
          _MetricBlock(title: 'Engagement', values: report.engagement),
          _MetricBlock(title: 'Retention', values: report.retention),
        ],
        _EntityBlock(
          title: 'Active rooms',
          entities: board.rooms,
          error: board.roomsError,
          emptyBody: 'No active rooms were returned.',
        ),
        _EntityBlock(
          title: 'Active replays',
          entities: board.replays,
          error: board.replaysError,
          emptyBody: 'No active replays were returned.',
        ),
      ],
    );
  }
}

class _MetricBlock extends StatelessWidget {
  const _MetricBlock({required this.title, required this.values});

  final String title;
  final Map<String, num> values;

  @override
  Widget build(BuildContext context) {
    return LifeNestSection(
      title: title,
      child: values.isEmpty
          ? LifeNestStatusMessage(
              title: 'No $title',
              body: 'This part of the feed did not include numbers.',
            )
          : Column(
              children: [
                for (final entry in values.entries)
                  LifeNestRecordCard(
                    title: _metricLabel(entry.key),
                    detail: _metricValue(entry.value),
                  ),
              ],
            ),
    );
  }
}

class _EntityBlock extends StatelessWidget {
  const _EntityBlock({
    required this.title,
    required this.emptyBody,
    this.entities,
    this.error,
  });

  final String title;
  final String emptyBody;
  final List<AnalyticsActiveEntity>? entities;
  final String? error;

  @override
  Widget build(BuildContext context) {
    final items = entities;
    return LifeNestSection(
      title: title,
      child: error != null
          ? LifeNestStatusMessage(title: '$title unavailable', body: error!)
          : items == null || items.isEmpty
          ? LifeNestStatusMessage(title: 'No $title', body: emptyBody)
          : Column(
              children: [
                for (final item in items)
                  LifeNestRecordCard(
                    title: item.title.isEmpty ? item.id : item.title,
                    detail: _entityDetail(item),
                  ),
              ],
            ),
    );
  }
}

class _AnalyticsBoard {
  const _AnalyticsBoard({
    this.report,
    this.reportError,
    this.rooms,
    this.roomsError,
    this.replays,
    this.replaysError,
    this.insights,
    this.error,
  });

  final AnalyticsReport? report;
  final String? reportError;
  final List<AnalyticsActiveEntity>? rooms;
  final String? roomsError;
  final List<AnalyticsActiveEntity>? replays;
  final String? replaysError;
  final CreatorInsights? insights;
  final String? error;
}

String _metricLabel(String key) {
  final spaced = key
      .replaceAll('_', ' ')
      .replaceAllMapped(RegExp(r'([a-z])([A-Z])'), (match) {
        return '${match[1]} ${match[2]}';
      });
  if (spaced.isEmpty) {
    return key;
  }
  return '${spaced[0].toUpperCase()}${spaced.substring(1)}';
}

String _metricValue(num value) {
  if (value is int) {
    return value.toString();
  }
  return value.toString();
}

String _entityDetail(AnalyticsActiveEntity item) {
  final parts = <String>[
    if (item.type.isNotEmpty) item.type,
    if (item.score != null) 'score ${item.score}',
    if (item.lastActivityAt.isNotEmpty) item.lastActivityAt,
    for (final entry in item.metrics.entries)
      '${entry.key} ${_metricValue(entry.value)}',
  ];
  return parts.join(' · ');
}
