import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';

/// Talks to the Life Network backend: eligibility engine, donor profile, and the
/// (non-cashable) Life Credits balance.
class LifeNetworkRepository {
  final ApiClient _apiClient;

  const LifeNetworkRepository(this._apiClient);

  Future<EligibilityResult> checkEligibility({
    required String donationKind,
    required Map<String, Object?> answers,
  }) async {
    final response = await _apiClient.post(
      '/life/eligibility/check',
      body: {'donationKind': donationKind, 'answers': answers},
    );
    return EligibilityResult.fromJson(ApiJson.map(response.body));
  }

  Future<DonorProfile> fetchDonorProfile() async {
    final response = await _apiClient.get('/donor/me');
    return DonorProfile.fromJson(ApiJson.map(response.body));
  }

  Future<DonorProfile> updateDonorProfile(Map<String, Object?> patch) async {
    final response = await _apiClient.put('/donor/me', body: patch);
    return DonorProfile.fromJson(ApiJson.map(response.body));
  }

  Future<int> fetchCreditBalance() async {
    final response = await _apiClient.get('/life-credits/balance');
    return ApiJson.intValue(ApiJson.map(response.body)['balance']);
  }
}

class EligibilityResult {
  final String result; // eligible | deferred_temporary | deferred_permanent | needs_review
  final List<String> reasons;
  final String? nextEligibleAt;
  final String educational;

  const EligibilityResult({
    required this.result,
    required this.reasons,
    required this.educational,
    this.nextEligibleAt,
  });

  factory EligibilityResult.fromJson(Map<String, Object?> json) {
    return EligibilityResult(
      result: ApiJson.stringValue(json['result'], 'needs_review'),
      reasons: ApiJson.stringList(json['reasons']),
      nextEligibleAt: ApiJson.optionalString(json['nextEligibleAt']),
      educational: ApiJson.stringValue(json['educational']),
    );
  }

  bool get isEligible => result == 'eligible';
  bool get isPermanent => result == 'deferred_permanent';
}

class DonorProfile {
  final String? bloodType;
  final bool isEmergencyResponder;
  final String? locationBucket;
  final String? lastDonationAt;
  final int lifetimeDonations;
  final bool consentedEmergencyMatching;
  final String? nextEligibleAt;

  const DonorProfile({
    this.bloodType,
    required this.isEmergencyResponder,
    required this.lifetimeDonations,
    required this.consentedEmergencyMatching,
    this.locationBucket,
    this.lastDonationAt,
    this.nextEligibleAt,
  });

  factory DonorProfile.fromJson(Map<String, Object?> json) {
    return DonorProfile(
      bloodType: ApiJson.optionalString(json['bloodType']),
      isEmergencyResponder: ApiJson.boolValue(json['isEmergencyResponder']),
      locationBucket: ApiJson.optionalString(json['locationBucket']),
      lastDonationAt: ApiJson.optionalString(json['lastDonationAt']),
      lifetimeDonations: ApiJson.intValue(json['lifetimeDonations']),
      consentedEmergencyMatching:
          ApiJson.boolValue(json['consentedEmergencyMatching']),
      nextEligibleAt: ApiJson.optionalString(json['nextEligibleAt']),
    );
  }
}
