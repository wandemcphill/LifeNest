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

  /// The Life Credits ledger (earn/redeem history), newest last (as stored).
  Future<List<LifeCreditEntry>> fetchCreditLedger() async {
    final response = await _apiClient.get('/life-credits');
    return ApiJson.mapList(response.body)
        .map(LifeCreditEntry.fromJson)
        .toList(growable: false);
  }

  /// Redeem credits for a health-service discount. Non-cashable — credits only
  /// ever become a discount, never NGN. `reference` is an idempotency key.
  Future<LifeCreditEntry> redeemCredits({
    required String redemption,
    required int amount,
    required String reference,
  }) async {
    final response = await _apiClient.post(
      '/life-credits/redeem',
      body: {'redemption': redemption, 'amount': amount, 'reference': reference},
    );
    return LifeCreditEntry.fromJson(ApiJson.map(response.body));
  }

  /// Consumer catalog: an organization's ACTIVE, bookable services.
  Future<OrgCatalog> fetchCatalog(String organizationId) async {
    final response = await _apiClient.get('/organizations/$organizationId/catalog');
    return OrgCatalog.fromJson(ApiJson.map(response.body));
  }

  /// Book a service and open payment over the escrow rails. `reference` is an
  /// idempotency key so a retried tap never double-books.
  Future<BookingResult> bookService({
    required String organizationId,
    required String serviceId,
    required String scheduledFor,
    required String reference,
  }) async {
    final response = await _apiClient.post(
      '/organizations/$organizationId/services/$serviceId/book',
      body: {'scheduledFor': scheduledFor, 'reference': reference},
    );
    return BookingResult.fromJson(ApiJson.map(response.body));
  }
}

class ServiceListing {
  final String id;
  final String name;
  final String? description;
  final int priceNgn;
  final String category;
  final int? durationMinutes;

  const ServiceListing({
    required this.id,
    required this.name,
    required this.priceNgn,
    required this.category,
    this.description,
    this.durationMinutes,
  });

  factory ServiceListing.fromJson(Map<String, Object?> json) {
    return ServiceListing(
      id: ApiJson.stringValue(json['id']),
      name: ApiJson.stringValue(json['name']),
      description: ApiJson.optionalString(json['description']),
      priceNgn: ApiJson.intValue(json['priceNgn']),
      category: ApiJson.stringValue(json['category'], 'general'),
      durationMinutes: json['durationMinutes'] == null
          ? null
          : ApiJson.intValue(json['durationMinutes']),
    );
  }
}

class OrgCatalog {
  final String organizationId;
  final String organizationName;
  final List<ServiceListing> services;

  const OrgCatalog({
    required this.organizationId,
    required this.organizationName,
    required this.services,
  });

  factory OrgCatalog.fromJson(Map<String, Object?> json) {
    final org = ApiJson.map(json['organization']);
    return OrgCatalog(
      organizationId: ApiJson.stringValue(org['id']),
      organizationName: ApiJson.stringValue(org['name'], 'Institution'),
      services: ApiJson.mapList(json['services'])
          .map(ServiceListing.fromJson)
          .toList(growable: false),
    );
  }
}

class BookingResult {
  final String bookingId;
  final String status;
  final int amountNgn;
  final String? protectedReference;
  final String? authorizationUrl;

  const BookingResult({
    required this.bookingId,
    required this.status,
    required this.amountNgn,
    this.protectedReference,
    this.authorizationUrl,
  });

  factory BookingResult.fromJson(Map<String, Object?> json) {
    final booking = ApiJson.map(json['booking']);
    final checkout = ApiJson.optionalMap(json['checkout']) ?? const {};
    final paymentIntent = ApiJson.optionalMap(checkout['paymentIntent']) ?? const {};
    return BookingResult(
      bookingId: ApiJson.stringValue(booking['id']),
      status: ApiJson.stringValue(booking['status'], 'requested'),
      amountNgn: ApiJson.intValue(booking['amountNgn']),
      protectedReference: ApiJson.optionalString(booking['protectedReference']),
      authorizationUrl: ApiJson.optionalString(paymentIntent['authorizationUrl']) ??
          ApiJson.optionalString(paymentIntent['authorization_url']),
    );
  }

  bool get isEscrowProtected => protectedReference != null;
}

/// One row of the non-cashable Life Credits ledger.
class LifeCreditEntry {
  final String id;
  final String direction; // earn | redeem
  final int amount;
  final int balanceAfter;
  final String? reason;
  final String? redemption;
  final String createdAt;

  const LifeCreditEntry({
    required this.id,
    required this.direction,
    required this.amount,
    required this.balanceAfter,
    required this.createdAt,
    this.reason,
    this.redemption,
  });

  bool get isEarn => direction == 'earn';

  factory LifeCreditEntry.fromJson(Map<String, Object?> json) {
    return LifeCreditEntry(
      id: ApiJson.stringValue(json['id']),
      direction: ApiJson.stringValue(json['direction'], 'earn'),
      amount: ApiJson.intValue(json['amount']),
      balanceAfter: ApiJson.intValue(json['balanceAfter']),
      reason: ApiJson.optionalString(json['reason']),
      redemption: ApiJson.optionalString(json['redemption']),
      createdAt: ApiJson.stringValue(json['createdAt']),
    );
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
