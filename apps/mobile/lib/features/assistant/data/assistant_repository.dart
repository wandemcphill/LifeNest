import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';

/// "Ask LifeNest" — a thin client over the grounded assistant orchestrator
/// (POST /assistant/message). The backend routes the message to internal tools
/// (eligibility, triage) and always returns a defer-to-professional disclaimer;
/// this repository just carries the request and parses the reply.
class AssistantRepository {
  AssistantRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<AssistantReply> ask({
    required String message,
    String context = 'general',
  }) async {
    final response = await _apiClient.post(
      '/assistant/message',
      body: {'context': context, 'message': message},
    );
    return AssistantReply.fromJson(ApiJson.map(response.body));
  }
}

class AssistantSuggestedAction {
  final String label;
  final String? route;

  const AssistantSuggestedAction({required this.label, this.route});

  factory AssistantSuggestedAction.fromJson(Map<String, Object?> json) {
    return AssistantSuggestedAction(
      label: ApiJson.stringValue(json['label']),
      route: ApiJson.optionalString(json['route']),
    );
  }
}

class AssistantReply {
  final String reply;
  final List<String> usedTools;
  final List<String> disclaimers;
  final List<AssistantSuggestedAction> suggestedActions;

  const AssistantReply({
    required this.reply,
    required this.usedTools,
    required this.disclaimers,
    required this.suggestedActions,
  });

  factory AssistantReply.fromJson(Map<String, Object?> json) {
    return AssistantReply(
      reply: ApiJson.stringValue(json['reply']),
      usedTools: _stringList(json['usedTools']),
      disclaimers: _stringList(json['disclaimers']),
      suggestedActions: ApiJson.mapList(json['suggestedActions'])
          .map(AssistantSuggestedAction.fromJson)
          .toList(growable: false),
    );
  }

  static List<String> _stringList(Object? value) {
    if (value is! List) {
      return const [];
    }
    return value
        .map((item) => ApiJson.stringValue(item))
        .where((item) => item.isNotEmpty)
        .toList(growable: false);
  }
}
