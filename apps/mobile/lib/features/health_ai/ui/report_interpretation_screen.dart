import 'package:flutter/material.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../data/report_interpretation_repository.dart';
import '../models/report_interpretation.dart';
import '../widgets/report_interpretation_result_panel.dart';

const healthAiReportInterpretationRoutePath =
    '/health-ai/report-interpretation';

class HealthAiReportInterpretationScreen extends StatefulWidget {
  const HealthAiReportInterpretationScreen({
    super.key,
    required this.request,
    this.repository,
    this.initialInterpretation,
    this.interpretationId,
  });

  final CreateReportInterpretationRequest request;
  final ReportInterpretationRepository? repository;
  final ReportInterpretation? initialInterpretation;
  final String? interpretationId;

  static CreateReportInterpretationRequest requestFromLocation(
    String location,
  ) {
    return requestFromUri(Uri.parse(location));
  }

  static String? interpretationIdFromLocation(String location) {
    return _optionalTrimmed(Uri.parse(location).queryParameters['interpretationId']);
  }

  static CreateReportInterpretationRequest requestFromUri(Uri uri) {
    final params = uri.queryParameters;
    final reportId = _optionalTrimmed(params['reportId']);
    final sourceLabel =
        _optionalTrimmed(params['sourceLabel']) ??
        _optionalTrimmed(params['displayName']) ??
        'Report metadata';
    final sourceType =
        _optionalTrimmed(params['sourceType']) ??
        _optionalTrimmed(params['reportKind']) ??
        'other';
    final district = _optionalTrimmed(params['district']);
    final fileName = _optionalTrimmed(params['fileName']);
    final issuerName = _optionalTrimmed(params['issuerName']);
    final documentDate = _optionalTrimmed(params['documentDate']);

    return CreateReportInterpretationRequest(
      reportId: reportId,
      healthRecordId: _optionalTrimmed(params['healthRecordId']),
      sourceLabel: sourceLabel,
      sourceType: sourceType,
      professionalReviewRequested: true,
      observations: <String>[
        'Report metadata was saved without report values or file body.',
        if (issuerName != null) 'Issuer metadata: $issuerName',
        if (documentDate != null) 'Document date metadata: $documentDate',
      ],
      questions: const <String>[
        'What context should I ask a professional to review?',
        'Are there follow-up questions I should prepare?',
      ],
      metadata: <String, Object?>{
        if (district != null) 'district': district,
        if (fileName != null) 'fileName': fileName,
        'metadataOnly': true,
      },
    );
  }

  static String locationForReportMetadata({
    required String reportId,
    required String displayName,
    required String reportKind,
    String? fileName,
    String? issuerName,
    String? documentDate,
    String? district,
  }) {
    return Uri(
      path: healthAiReportInterpretationRoutePath,
      queryParameters: <String, String>{
        'reportId': reportId,
        'sourceLabel': displayName,
        'sourceType': reportKind,
        if (fileName != null && fileName.trim().isNotEmpty)
          'fileName': fileName.trim(),
        if (issuerName != null && issuerName.trim().isNotEmpty)
          'issuerName': issuerName.trim(),
        if (documentDate != null && documentDate.trim().isNotEmpty)
          'documentDate': documentDate.trim(),
        if (district != null && district.trim().isNotEmpty)
          'district': district.trim(),
      },
    ).toString();
  }

  @override
  State<HealthAiReportInterpretationScreen> createState() =>
      _HealthAiReportInterpretationScreenState();
}

class _HealthAiReportInterpretationScreenState
    extends State<HealthAiReportInterpretationScreen> {
  Future<ReportInterpretation>? _interpretationFuture;

  @override
  void initState() {
    super.initState();
    _interpretationFuture = _loadInterpretation();
  }

  @override
  void didUpdateWidget(HealthAiReportInterpretationScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.request != widget.request ||
        oldWidget.initialInterpretation != widget.initialInterpretation ||
        oldWidget.interpretationId != widget.interpretationId) {
      _interpretationFuture = _loadInterpretation();
    }
  }

  Future<ReportInterpretation>? _loadInterpretation() {
    final repository = widget.repository;
    if (repository == null || widget.initialInterpretation != null) {
      return null;
    }

    final interpretationId = widget.interpretationId?.trim();
    if (interpretationId != null && interpretationId.isNotEmpty) {
      return repository.fetchReportInterpretation(interpretationId);
    }

    return repository.createReportInterpretation(widget.request);
  }

  void _retry() {
    setState(() {
      _interpretationFuture = _loadInterpretation();
    });
  }

  @override
  Widget build(BuildContext context) {
    final future = _interpretationFuture;
    if (future == null) {
      return _ReportInterpretationScaffold(
        request: widget.request,
        interpretation: widget.initialInterpretation,
      );
    }

    return FutureBuilder<ReportInterpretation>(
      future: future,
      builder: (context, snapshot) {
        return _ReportInterpretationScaffold(
          request: widget.request,
          interpretation: snapshot.data ?? widget.initialInterpretation,
          loading: snapshot.connectionState != ConnectionState.done,
          error: snapshot.hasError,
          onRetry: _retry,
        );
      },
    );
  }
}

class _ReportInterpretationScaffold extends StatelessWidget {
  const _ReportInterpretationScaffold({
    required this.request,
    this.interpretation,
    this.loading = false,
    this.error = false,
    this.onRetry,
  });

  final CreateReportInterpretationRequest request;
  final ReportInterpretation? interpretation;
  final bool loading;
  final bool error;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAF7),
      appBar: AppBar(title: const Text('Report interpretation')),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            final wide = constraints.maxWidth >= 820;
            final horizontalPadding = wide ? 32.0 : 18.0;

            return ListView(
              padding: EdgeInsets.fromLTRB(
                horizontalPadding,
                20,
                horizontalPadding,
                36,
              ),
              children: [
                _ReportInterpretationHeader(request: request, loading: loading),
                const SizedBox(height: 14),
                const _MetadataOnlyNotice(),
                const SizedBox(height: 14),
                if (error)
                  LifeNestStatePanel.error(
                    title: 'Unable to prepare interpretation',
                    body:
                        'The AI health service could not review this metadata. Try again when the connection is ready.',
                    onAction: onRetry,
                  )
                else if (loading && interpretation == null)
                  const LifeNestStatePanel(
                    icon: Icons.sync_outlined,
                    title: 'Preparing educational interpretation',
                    body:
                        'Only report metadata is sent. File bodies and extracted values stay out of this request.',
                  )
                else if (interpretation == null)
                  const LifeNestStatePanel.locked(
                    icon: Icons.psychology_alt_outlined,
                    title: 'Metadata ready',
                    body:
                        'Connect the report interpretation repository to prepare a non-diagnostic educational summary.',
                  )
                else
                  ReportInterpretationResultPanel(
                    interpretation: interpretation!,
                    onEscalate: () {
                      Navigator.of(
                        context,
                      ).pushNamed(interpretation!.escalationRouteHint);
                    },
                    onOpenProviderDiscovery: (route) {
                      Navigator.of(context).pushNamed(route);
                    },
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _ReportInterpretationHeader extends StatelessWidget {
  const _ReportInterpretationHeader({
    required this.request,
    required this.loading,
  });

  final CreateReportInterpretationRequest request;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final label = request.sourceLabel?.trim().isNotEmpty == true
        ? request.sourceLabel!.trim()
        : 'Report metadata';

    return Semantics(
      container: true,
      liveRegion: loading,
      label: 'Metadata-only AI report interpretation',
      child: LifeNestSurfaceCard(
        backgroundColor: const Color(0xFFEFF6F3),
        borderColor: const Color(0xFFCFE7DD),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: const Color(0xFF0F766E),
                borderRadius: BorderRadius.circular(8),
              ),
              child: const Icon(
                Icons.psychology_alt_outlined,
                color: Colors.white,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Metadata-only AI interpretation',
                    style: theme.textTheme.titleLarge?.copyWith(
                      color: const Color(0xFF10201D),
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    label,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: const Color(0xFF4B5F58),
                      height: 1.35,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      const LifeNestStatusBadge(
                        label: 'Non-diagnostic',
                        icon: Icons.health_and_safety_outlined,
                        color: Color(0xFF0F766E),
                      ),
                      const LifeNestStatusBadge(
                        label: 'Metadata only',
                        icon: Icons.visibility_off_outlined,
                        color: Color(0xFF1A5F7A),
                      ),
                      if (request.reportId?.trim().isNotEmpty == true)
                        const LifeNestStatusBadge(
                          label: 'Report context',
                          icon: Icons.description_outlined,
                          color: Color(0xFFB45309),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MetadataOnlyNotice extends StatelessWidget {
  const _MetadataOnlyNotice();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFFFFBEB),
      borderColor: const Color(0xFFFDE68A),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.privacy_tip_outlined, color: Color(0xFFB45309)),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              reportInterpretationNonDiagnosticCopy,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: const Color(0xFF4B5F58),
                height: 1.35,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

String? _optionalTrimmed(Object? value) {
  final text = value?.toString().trim();
  return text == null || text.isEmpty ? null : text;
}
