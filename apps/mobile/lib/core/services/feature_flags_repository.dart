import '../network/api_client.dart';
import '../network/api_json.dart';
import '../network/lifenest_api_contracts.dart';

/// Ship-dark feature flags — mirrors FEATURE_FLAGS in
/// apps/api/src/modules/feature-flags/feature-flags.service.ts. Kept as plain
/// string keys (not an enum) so a new backend flag doesn't require a client
/// release to become readable: [FeatureFlagsRepository.isEnabled] treats an
/// unknown key the same as a known one — enabled by default, matching the
/// backend's own fail-open default.
class LifeNestFeatureFlags {
  static const lifeNetwork = 'life_network';
  static const institutionConsole = 'institution_console';
  static const lifeCredits = 'life_credits';
  static const aiAssistant = 'ai_assistant';
}

/// Fetches GET /feature-flags — the public flag map clients use to hide UI for
/// ship-dark surfaces rather than letting the user tap into a 404. The result
/// is memoized for the lifetime of this repository (one call per app session,
/// not per screen); call [refresh] to force a re-fetch.
class FeatureFlagsRepository {
  FeatureFlagsRepository(this._apiClient);

  final ApiClient _apiClient;
  Future<Map<String, bool>>? _cached;

  Future<Map<String, bool>> fetchFlags() {
    return _cached ??= _fetch();
  }

  /// Whether [flag] is enabled. Fails open (returns true) on a network error
  /// or for a flag key the backend hasn't reported — an unreachable API
  /// should never make the app look more broken than it is by hiding
  /// features that are actually fine.
  Future<bool> isEnabled(String flag) async {
    try {
      final flags = await fetchFlags();
      return flags[flag] ?? true;
    } catch (_) {
      return true;
    }
  }

  void refresh() {
    _cached = null;
  }

  Future<Map<String, bool>> _fetch() async {
    final response = await _apiClient.get(LifeNestApiEndpoints.featureFlags);
    final body = ApiJson.map(response.body);
    return body.map(
      (key, value) => MapEntry(key, ApiJson.boolValue(value, true)),
    );
  }
}
