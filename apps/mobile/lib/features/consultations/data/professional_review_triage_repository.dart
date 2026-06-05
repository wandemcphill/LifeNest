import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import '../../medical/medical.dart';

const professionalReviewTriageRoutePath = '/consultations/triage/specialist';
const professionalReviewTriageSafetyCopy =
    'Professional review triage helps choose an appropriate review path. It does not diagnose, prescribe, or decide urgency.';

class ProfessionalReviewTriageRepository {
  const ProfessionalReviewTriageRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<ProfessionalReviewTriageResult> suggestSpecialist(
    ProfessionalReviewTriageQuery query,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.consultationTriageSpecialist,
      body: query.toApiBody(),
      queryParameters: query.toApiQueryParameters(),
    );

    return ProfessionalReviewTriageResult.fromJson(ApiJson.map(response.body));
  }
}

class ProfessionalReviewTriageQuery {
  const ProfessionalReviewTriageQuery({
    this.source,
    this.reportId,
    this.symptom,
    this.reason,
    this.district,
  });

  final String? source;
  final String? reportId;
  final String? symptom;
  final String? reason;
  final String? district;

  factory ProfessionalReviewTriageQuery.fromLocation(String location) {
    return ProfessionalReviewTriageQuery.fromUri(Uri.parse(location));
  }

  factory ProfessionalReviewTriageQuery.fromUri(Uri uri) {
    final params = uri.queryParameters;
    final source = _optionalTrimmed(params['source']);

    return ProfessionalReviewTriageQuery(
      source: source == 'report_interpretation' ? source : null,
      reportId: _optionalTrimmed(params['reportId']),
      symptom: _optionalTrimmed(params['symptom']),
      reason: _optionalTrimmed(params['reason']),
      district: _optionalTrimmed(params['district']),
    );
  }

  String get triageSymptom {
    return symptom ??
        reason ??
        (source == 'report_interpretation'
            ? 'report interpretation professional review'
            : 'professional review');
  }

  Map<String, Object?> toApiBody() {
    return {'symptom': triageSymptom};
  }

  Map<String, Object?> toApiQueryParameters() {
    return {
      if (source != null) 'source': source,
      if (reportId != null) 'reportId': reportId,
    };
  }

  String get providerDiscoveryRoute {
    return providerDiscoveryRouteFor();
  }

  String providerDiscoveryRouteFor({String? suggestedSpecialist}) {
    final searchQuery = _optionalTrimmed(suggestedSpecialist);
    final params = <String, String>{
      if (searchQuery != null) 'q': searchQuery,
      if (source != null) 'source': source!,
      if (reportId != null) 'reportId': reportId!,
      if (district != null) 'district': district!,
      'type': 'professional',
    };

    return Uri(
      path: medicalProviderDiscoveryRoutePath,
      queryParameters: params,
    ).toString();
  }
}

class ProfessionalReviewTriageResult {
  const ProfessionalReviewTriageResult({
    required this.symptom,
    required this.suggestedSpecialist,
    this.escalation,
    this.safetyCopy = professionalReviewTriageSafetyCopy,
  });

  final String symptom;
  final String suggestedSpecialist;
  final ProfessionalReviewTriageEscalation? escalation;
  final String safetyCopy;

  factory ProfessionalReviewTriageResult.fromJson(Map<String, Object?> json) {
    final escalation = ProfessionalReviewTriageEscalation.tryParse(
      ApiJson.map(json['escalation']),
    );

    return ProfessionalReviewTriageResult(
      symptom: ApiJson.stringValue(json['symptom']),
      suggestedSpecialist: ApiJson.stringValue(
        json['suggestedSpecialist'],
        'General Practitioner',
      ),
      escalation: escalation,
      safetyCopy:
          _optionalTrimmed(json['safetyCopy']) ??
          escalation?.nonDiagnosticCopy ??
          professionalReviewTriageSafetyCopy,
    );
  }
}

class ProfessionalReviewTriageEscalation {
  const ProfessionalReviewTriageEscalation({
    required this.mode,
    required this.source,
    required this.reportId,
    required this.nonDiagnosticCopy,
  });

  final String mode;
  final String source;
  final String reportId;
  final String nonDiagnosticCopy;

  static ProfessionalReviewTriageEscalation? tryParse(
    Map<String, Object?> json,
  ) {
    final mode = _optionalTrimmed(json['mode']);
    final source = _optionalTrimmed(json['source']);
    final reportId = _optionalTrimmed(json['reportId']);
    final nonDiagnosticCopy = _optionalTrimmed(json['nonDiagnosticCopy']);

    if (mode == null ||
        source == null ||
        reportId == null ||
        nonDiagnosticCopy == null) {
      return null;
    }

    return ProfessionalReviewTriageEscalation(
      mode: mode,
      source: source,
      reportId: reportId,
      nonDiagnosticCopy: nonDiagnosticCopy,
    );
  }
}

String? _optionalTrimmed(Object? value) {
  final text = ApiJson.optionalString(value)?.trim();
  return text == null || text.isEmpty ? null : text;
}
