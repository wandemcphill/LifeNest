import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class MemberProfile {
  const MemberProfile({
    required this.id,
    required this.displayName,
    required this.safetyConsentAccepted,
    this.bio,
    this.parentGuardianReviewRequested = false,
  });

  final String id;
  final String displayName;
  final String? bio;
  final bool safetyConsentAccepted;
  final bool parentGuardianReviewRequested;

  factory MemberProfile.fromJson(Map<String, Object?> json) {
    final onboarding = ApiJson.map(json['onboarding']);
    return MemberProfile(
      id: ApiJson.stringValue(json['id']),
      displayName: ApiJson.stringValue(json['displayName']),
      bio: ApiJson.optionalString(json['bio']),
      safetyConsentAccepted: ApiJson.boolValue(
        onboarding['safetyConsentAccepted'],
      ),
      parentGuardianReviewRequested: ApiJson.boolValue(
        onboarding['parentGuardianReviewRequested'],
      ),
    );
  }
}

class MemberProfileRepository {
  MemberProfileRepository(this.client);

  final ApiClient client;

  Future<MemberProfile> getProfile(String userId) async {
    final response = await client.get(LifeNestApiEndpoints.user(userId));
    return MemberProfile.fromJson(ApiJson.map(response.body));
  }

  Future<MemberProfile> updateProfile(
    String userId, {
    String? displayName,
    String? bio,
    bool? safetyConsentAccepted,
    bool? parentGuardianReviewRequested,
  }) async {
    final response = await client.patch(
      LifeNestApiEndpoints.user(userId),
      body: {
        if (displayName != null) 'displayName': displayName,
        if (bio != null) 'bio': bio,
        if (safetyConsentAccepted != null)
          'safetyConsentAccepted': safetyConsentAccepted,
        if (parentGuardianReviewRequested != null)
          'parentGuardianReviewRequested': parentGuardianReviewRequested,
      },
    );
    return MemberProfile.fromJson(ApiJson.map(response.body));
  }

  Future<MemberProfile> selectDistrict(
    String userId,
    String district, {
    List<String> interests = const [],
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.userDistrict(userId, district),
      body: {'interests': interests},
    );
    return MemberProfile.fromJson(ApiJson.map(response.body));
  }
}
