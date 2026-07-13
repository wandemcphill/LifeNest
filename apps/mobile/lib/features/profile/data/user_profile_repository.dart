import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class UserProfileRepository {
  const UserProfileRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<UserProfile> getProfile(String userId) async {
    final response = await _apiClient.get(LifeNestApiEndpoints.user(userId));
    return UserProfile.fromJson(ApiJson.map(response.body));
  }

  Future<UserProfile> updateProfile(
    String userId, {
    String? displayName,
    String? bio,
    bool? safetyConsentAccepted,
  }) async {
    final response = await _apiClient.patch(
      LifeNestApiEndpoints.user(userId),
      body: {
        if (displayName != null) 'displayName': displayName,
        if (bio != null) 'bio': bio,
        if (safetyConsentAccepted != null)
          'safetyConsentAccepted': safetyConsentAccepted,
      },
    );
    return UserProfile.fromJson(ApiJson.map(response.body));
  }

  Future<UserProfile> selectDistrict(
    String userId,
    String district, {
    List<String> interests = const <String>[],
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.userDistrict(userId, district),
      body: {'interests': interests},
    );
    return UserProfile.fromJson(ApiJson.map(response.body));
  }
}

class UserProfile {
  const UserProfile({
    required this.id,
    required this.displayName,
    required this.primaryDistrict,
    required this.onboardingComplete,
    this.bio,
    this.avatarUrl,
  });

  final String id;
  final String displayName;
  final String? bio;
  final String? avatarUrl;
  final String primaryDistrict;
  final bool onboardingComplete;

  factory UserProfile.fromJson(Map<String, Object?> json) {
    final onboarding = ApiJson.map(json['onboarding']);
    return UserProfile(
      id: ApiJson.stringValue(json['id']),
      displayName: ApiJson.stringValue(json['displayName'], 'LifeNest Member'),
      bio: ApiJson.optionalString(json['bio']),
      avatarUrl: ApiJson.optionalString(json['avatarUrl']),
      primaryDistrict: ApiJson.stringValue(json['primaryDistrict'], 'vively'),
      onboardingComplete: ApiJson.boolValue(onboarding['profileComplete']),
    );
  }
}
