import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/health_ai/models/report_interpretation.dart';

class ReportInterpretationRepository {
  const ReportInterpretationRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<ReportInterpretation> createReportInterpretation(
    CreateReportInterpretationRequest request,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.aiReportInterpretations,
      body: request.toJson(),
    );

    return ReportInterpretation.fromJson(response.body);
  }

  Future<ReportInterpretation> fetchReportInterpretation(
    String interpretationId,
  ) async {
    final id = interpretationId.trim();
    if (id.isEmpty) {
      throw const FormatException('interpretationId is required.');
    }

    final response = await _apiClient.get(
      LifeNestApiEndpoints.aiReportInterpretation(id),
    );

    return ReportInterpretation.fromJson(response.body);
  }
}
