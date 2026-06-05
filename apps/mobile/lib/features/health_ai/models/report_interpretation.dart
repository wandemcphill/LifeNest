const reportInterpretationNonDiagnosticCopy =
    'Use this to prepare questions for a professional. It is not a diagnosis, treatment plan, or urgent-care decision.';

const reportInterpretationEscalationRoute = '/consultations/triage/specialist';

const reportInterpretationProviderDiscoveryCopy =
    'Use provider discovery to find approved nearby doctors or hospitals for professional review. This does not diagnose, prescribe, or decide urgency.';

const reportInterpretationProviderDiscoveryRoute =
    '/medical/search-documents/search?source=report_interpretation';

enum ReportInterpretationConfidenceLevel {
  low('low'),
  moderate('moderate'),
  high('high');

  const ReportInterpretationConfidenceLevel(this.wireName);

  final String wireName;

  static ReportInterpretationConfidenceLevel fromWire(Object? value) {
    final normalized = _optionalString(value)?.toLowerCase();

    return ReportInterpretationConfidenceLevel.values.firstWhere(
      (level) => level.wireName == normalized,
      orElse: () => ReportInterpretationConfidenceLevel.low,
    );
  }
}

class ReportInterpretationSafetyException implements Exception {
  const ReportInterpretationSafetyException(this.message);

  final String message;

  @override
  String toString() => 'ReportInterpretationSafetyException: $message';
}

class CreateReportInterpretationRequest {
  const CreateReportInterpretationRequest({
    this.userId,
    this.reportId,
    this.healthRecordId,
    this.sourceLabel,
    this.sourceType,
    this.locale,
    this.consentScope = 'report_interpretation',
    this.professionalReviewRequested = false,
    this.observations = const <String>[],
    this.questions = const <String>[],
    this.metadata,
  });

  final String? userId;
  final String? reportId;
  final String? healthRecordId;
  final String? sourceLabel;
  final String? sourceType;
  final String? locale;
  final String consentScope;
  final bool professionalReviewRequested;
  final List<String> observations;
  final List<String> questions;
  final Map<String, Object?>? metadata;

  Map<String, Object?> toJson() {
    HealthAiReportCopyGuard.assertMetadataOnly(metadata);
    HealthAiReportCopyGuard.assertEducationalTextList(
      observations,
      fieldName: 'observations',
    );
    HealthAiReportCopyGuard.assertEducationalTextList(
      questions,
      fieldName: 'questions',
    );

    final json = <String, Object?>{};

    void putText(String key, String? value) {
      final trimmed = value?.trim();
      if (trimmed != null && trimmed.isNotEmpty) {
        json[key] = trimmed;
      }
    }

    putText('userId', userId);
    putText('reportId', reportId);
    putText('healthRecordId', healthRecordId);
    putText('sourceLabel', sourceLabel);
    putText('sourceType', sourceType);
    putText('locale', locale);
    putText('consentScope', consentScope);

    if (professionalReviewRequested) {
      json['professionalReviewRequested'] = professionalReviewRequested;
    }

    final safeObservations = _trimmedList(observations);
    if (safeObservations.isNotEmpty) {
      json['observations'] = safeObservations;
    }

    final safeQuestions = _trimmedList(questions);
    if (safeQuestions.isNotEmpty) {
      json['questions'] = safeQuestions;
    }

    final safeMetadata = metadata;
    if (safeMetadata != null && safeMetadata.isNotEmpty) {
      json['metadata'] = safeMetadata;
    }

    return json;
  }
}

class ReportInterpretation {
  const ReportInterpretation({
    required this.id,
    required this.reportId,
    required this.generatedAt,
    required this.generatedAtRaw,
    required this.summary,
    required this.observations,
    required this.suggestedQuestions,
    required this.safetyNotes,
    required this.professionalReviewRequested,
    required this.confidenceDisclosure,
    this.healthRecordId,
    this.sourceLabel,
    this.sourceType,
  });

  final String id;
  final String reportId;
  final String? healthRecordId;
  final DateTime? generatedAt;
  final String? generatedAtRaw;
  final String? sourceLabel;
  final String? sourceType;
  final String summary;
  final List<String> observations;
  final List<String> suggestedQuestions;
  final List<String> safetyNotes;
  final bool professionalReviewRequested;
  final ReportInterpretationConfidenceDisclosure confidenceDisclosure;

  factory ReportInterpretation.fromJson(Object? value) {
    final map = _jsonMap(value, 'report interpretation');
    final generatedAtRaw = _optionalString(map['generatedAt']);

    return ReportInterpretation(
      id: _requiredString(map['id'], 'id'),
      reportId: _requiredString(map['reportId'], 'reportId'),
      healthRecordId: _optionalString(map['healthRecordId']),
      generatedAt: _dateTimeOrNull(generatedAtRaw),
      generatedAtRaw: generatedAtRaw,
      sourceLabel: _optionalString(map['sourceLabel']),
      sourceType: _optionalString(map['sourceType']),
      summary: HealthAiReportCopyGuard.safeEducationalText(
        _optionalString(map['summary']),
        fallback:
            'Educational interpretation prepared for professional review.',
      ),
      observations: HealthAiReportCopyGuard.safeEducationalTextList(
        _stringList(map['observations']),
      ),
      suggestedQuestions: HealthAiReportCopyGuard.safeEducationalTextList(
        _stringList(map['suggestedQuestions']),
      ),
      safetyNotes: HealthAiReportCopyGuard.safeEducationalTextList(
        _stringList(map['safetyNotes']),
      ),
      professionalReviewRequested: _boolValue(
        map['professionalReviewRequested'],
      ),
      confidenceDisclosure: ReportInterpretationConfidenceDisclosure.fromJson(
        map['confidenceDisclosure'],
      ),
    );
  }

  String get escalationRouteHint => confidenceDisclosure.escalationRouteHint;

  String get providerDiscoveryRouteHint =>
      confidenceDisclosure.providerDiscoveryRouteHint;

  bool get shouldOfferProfessionalReview =>
      professionalReviewRequested ||
      confidenceDisclosure.professionalEscalationAvailable ||
      confidenceDisclosure.confidence < 0.5;

  List<String> get displaySignals {
    final signals = <String>[...confidenceDisclosure.reasons, ...safetyNotes];

    return List<String>.unmodifiable(signals.take(4));
  }
}

class ReportInterpretationConfidenceDisclosure {
  const ReportInterpretationConfidenceDisclosure({
    required this.context,
    required this.confidence,
    required this.level,
    required this.label,
    required this.nonDiagnosticCopy,
    required this.professionalEscalationAvailable,
    required this.reasons,
    this.escalationLabel,
    this.escalationRoute,
    this.providerDiscoveryHint = reportInterpretationProviderDiscoveryCopy,
    this.providerDiscoveryRoute,
    this.generatedAt,
    this.generatedAtRaw,
  });

  final String context;
  final double confidence;
  final ReportInterpretationConfidenceLevel level;
  final String label;
  final String nonDiagnosticCopy;
  final bool professionalEscalationAvailable;
  final String? escalationLabel;
  final String? escalationRoute;
  final String providerDiscoveryHint;
  final String? providerDiscoveryRoute;
  final DateTime? generatedAt;
  final String? generatedAtRaw;
  final List<String> reasons;

  factory ReportInterpretationConfidenceDisclosure.fromJson(Object? value) {
    final map = _jsonMap(value, 'confidence disclosure');
    final level = ReportInterpretationConfidenceLevel.fromWire(map['level']);
    final generatedAtRaw = _optionalString(map['generatedAt']);

    return ReportInterpretationConfidenceDisclosure(
      context: _optionalString(map['context']) ?? 'report_interpretation',
      confidence: _normalizedConfidence(map['confidence']),
      level: level,
      label: HealthAiReportCopyGuard.safeEducationalText(
        _optionalString(map['label']),
        fallback: _defaultConfidenceLabel(level),
      ),
      nonDiagnosticCopy: HealthAiReportCopyGuard.safeNonDiagnosticCopy(
        _optionalString(map['nonDiagnosticCopy']),
      ),
      professionalEscalationAvailable: _boolValue(
        map['professionalEscalationAvailable'],
        fallback: true,
      ),
      escalationLabel:
          _optionalString(map['escalationLabel']) ?? 'Review with professional',
      escalationRoute: _optionalString(map['escalationRoute']),
      providerDiscoveryHint: HealthAiReportCopyGuard.safeProviderDiscoveryHint(
        _optionalString(map['providerDiscoveryHint']),
      ),
      providerDiscoveryRoute: _optionalString(map['providerDiscoveryRoute']),
      generatedAt: _dateTimeOrNull(generatedAtRaw),
      generatedAtRaw: generatedAtRaw,
      reasons: HealthAiReportCopyGuard.safeEducationalTextList(
        _stringList(map['reasons']),
      ),
    );
  }

  String get escalationRouteHint {
    final route = escalationRoute?.trim();
    if (route != null && route.isNotEmpty) {
      return route;
    }

    return reportInterpretationEscalationRoute;
  }

  String get providerDiscoveryRouteHint {
    final route = providerDiscoveryRoute?.trim();
    if (route != null && route.isNotEmpty) {
      return route;
    }

    return reportInterpretationProviderDiscoveryRoute;
  }
}

class HealthAiReportCopyGuard {
  const HealthAiReportCopyGuard._();

  static const blockedMetadataFields = <String>{
    'extractedtext',
    'values',
    'results',
    'findings',
    'diagnosis',
    'recommendation',
    'treatmentplan',
    'prescription',
    'medications',
  };

  static final List<RegExp> _assertiveClinicalPatterns = <RegExp>[
    RegExp(r'\bdiagnosis\s*[:=]\s*', caseSensitive: false),
    RegExp(r'\bdiagnosed\s+with\b', caseSensitive: false),
    RegExp(r'\btreatment\s+plan\s*[:=]\s*', caseSensitive: false),
    RegExp(r'\bprescription\s*[:=]\s*', caseSensitive: false),
    RegExp(r'\bprescribed\s*[:=]\s*', caseSensitive: false),
  ];

  static void assertMetadataOnly(Map<String, Object?>? metadata) {
    if (metadata == null || metadata.isEmpty) {
      return;
    }

    final blockedPaths = _blockedMetadataPaths(metadata).toList();
    if (blockedPaths.isNotEmpty) {
      throw ReportInterpretationSafetyException(
        'Report interpretations accept metadata only. Remove: ${blockedPaths.join(', ')}.',
      );
    }
  }

  static void assertEducationalTextList(
    List<String> values, {
    required String fieldName,
  }) {
    for (final value in values) {
      if (hasAssertiveClinicalLanguage(value)) {
        throw ReportInterpretationSafetyException(
          '$fieldName must be phrased as educational context, not a diagnosis, prescription, or treatment plan.',
        );
      }
    }
  }

  static bool hasAssertiveClinicalLanguage(String? value) {
    final text = value?.trim();
    if (text == null || text.isEmpty) {
      return false;
    }

    return _assertiveClinicalPatterns.any((pattern) => pattern.hasMatch(text));
  }

  static String safeEducationalText(String? value, {String fallback = ''}) {
    final trimmed = value?.trim();
    if (trimmed == null || trimmed.isEmpty) {
      return fallback;
    }

    var output = trimmed
        .replaceAll(
          RegExp(r'\bdiagnosis\s*[:=]\s*', caseSensitive: false),
          'Clinical note to review: ',
        )
        .replaceAll(
          RegExp(r'\bdiagnosed\s+with\b', caseSensitive: false),
          'asked to review possible context for',
        )
        .replaceAll(
          RegExp(r'\btreatment\s+plan\s*[:=]\s*', caseSensitive: false),
          'Care-plan question to review: ',
        )
        .replaceAll(
          RegExp(r'\bprescription\s*[:=]\s*', caseSensitive: false),
          'Medication question to verify: ',
        )
        .replaceAll(
          RegExp(r'\bprescribed\s*[:=]\s*', caseSensitive: false),
          'Medication question to verify: ',
        );

    output = output.replaceAll(RegExp(r'\s{2,}'), ' ').trim();
    return output.isEmpty ? fallback : output;
  }

  static List<String> safeEducationalTextList(List<String> values) {
    return List<String>.unmodifiable(
      values
          .map((value) => safeEducationalText(value))
          .where((value) => value.isNotEmpty),
    );
  }

  static String safeNonDiagnosticCopy(String? value) {
    final trimmed = value?.trim();
    if (trimmed == null || trimmed.isEmpty) {
      return reportInterpretationNonDiagnosticCopy;
    }

    final lower = trimmed.toLowerCase();
    final hasSafetyBoundary =
        lower.contains('not a diagnosis') ||
        lower.contains('not medical advice') ||
        lower.contains('educational');

    return hasSafetyBoundary ? trimmed : reportInterpretationNonDiagnosticCopy;
  }

  static String safeProviderDiscoveryHint(String? value) {
    final cleaned = safeEducationalText(
      value,
      fallback: reportInterpretationProviderDiscoveryCopy,
    );
    final lower = cleaned.toLowerCase();
    final keepsBoundary =
        lower.contains('professional review') &&
        (lower.contains('does not diagnose') ||
            lower.contains('not a diagnosis') ||
            lower.contains('educational'));
    final mentionsProviderDiscovery =
        lower.contains('provider discovery') ||
        lower.contains('doctor') ||
        lower.contains('hospital') ||
        lower.contains('professional');

    return keepsBoundary && mentionsProviderDiscovery
        ? cleaned
        : reportInterpretationProviderDiscoveryCopy;
  }

  static Iterable<String> _blockedMetadataPaths(
    Object? value, [
    String prefix = 'metadata',
  ]) sync* {
    if (value is Map) {
      for (final entry in value.entries) {
        final key = entry.key.toString();
        final path = '$prefix.$key';
        if (blockedMetadataFields.contains(_normalizedFieldKey(key))) {
          yield path;
        }

        yield* _blockedMetadataPaths(entry.value, path);
      }
    } else if (value is Iterable) {
      var index = 0;
      for (final child in value) {
        yield* _blockedMetadataPaths(child, '$prefix[$index]');
        index += 1;
      }
    }
  }

  static String _normalizedFieldKey(String key) {
    return key.replaceAll(RegExp(r'[^a-zA-Z0-9]'), '').toLowerCase();
  }
}

Map<String, Object?> _jsonMap(Object? value, String context) {
  if (value is Map) {
    return value.map<String, Object?>(
      (key, value) => MapEntry(key.toString(), value),
    );
  }

  throw FormatException('Expected $context JSON object.');
}

String _requiredString(Object? value, String fieldName) {
  final text = _optionalString(value);
  if (text == null) {
    throw FormatException('Missing report interpretation field: $fieldName.');
  }

  return text;
}

String? _optionalString(Object? value) {
  if (value is String) {
    final trimmed = value.trim();
    return trimmed.isEmpty ? null : trimmed;
  }

  if (value is num || value is bool) {
    final text = value.toString().trim();
    return text.isEmpty ? null : text;
  }

  return null;
}

List<String> _stringList(Object? value) {
  if (value is Iterable) {
    return _trimmedList(value.whereType<String>());
  }

  if (value is String) {
    final trimmed = value.trim();
    return trimmed.isEmpty ? const <String>[] : <String>[trimmed];
  }

  return const <String>[];
}

List<String> _trimmedList(Iterable<String> values) {
  return List<String>.unmodifiable(
    values.map((value) => value.trim()).where((value) => value.isNotEmpty),
  );
}

bool _boolValue(Object? value, {bool fallback = false}) {
  if (value is bool) {
    return value;
  }

  if (value is String) {
    final normalized = value.trim().toLowerCase();
    if (normalized == 'true') {
      return true;
    }
    if (normalized == 'false') {
      return false;
    }
  }

  return fallback;
}

double _normalizedConfidence(Object? value) {
  final confidence = switch (value) {
    num() => value.toDouble(),
    String() => double.tryParse(value) ?? 0,
    _ => 0,
  };

  if (!confidence.isFinite) {
    return 0;
  }

  return confidence.clamp(0, 1).toDouble();
}

DateTime? _dateTimeOrNull(String? value) {
  if (value == null) {
    return null;
  }

  return DateTime.tryParse(value);
}

String _defaultConfidenceLabel(ReportInterpretationConfidenceLevel level) {
  return switch (level) {
    ReportInterpretationConfidenceLevel.high => 'High educational confidence',
    ReportInterpretationConfidenceLevel.moderate =>
      'Moderate educational confidence',
    ReportInterpretationConfidenceLevel.low => 'Low educational confidence',
  };
}
