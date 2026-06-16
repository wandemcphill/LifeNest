import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class SubscriptionRepository {
  const SubscriptionRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<List<SubscriptionRecord>> listSubscriptions({String? status}) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.subscriptions,
      queryParameters: {if (status != null) 'status': status},
    );
    return ApiJson.mapList(
      response.body,
    ).map(SubscriptionRecord.fromJson).toList(growable: false);
  }

  Future<SubscriptionRecord> cancel(String subscriptionId) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.subscriptionCancel(subscriptionId),
    );
    return SubscriptionRecord.fromJson(ApiJson.map(response.body));
  }

  /// Renew (or start) a creator membership.
  Future<SubscriptionRecord> renew({
    required String creatorId,
    String tier = 'monthly',
    num? amount,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.subscriptions,
      body: {
        'creatorId': creatorId,
        'tier': tier,
        'planType': 'creator_membership',
        if (amount != null) 'amount': amount,
      },
    );
    return SubscriptionRecord.fromJson(ApiJson.map(response.body));
  }
}

class SubscriptionRecord {
  const SubscriptionRecord({
    required this.id,
    required this.creatorId,
    required this.tier,
    required this.status,
    required this.amount,
    required this.currency,
    required this.accessGranted,
    this.startedAt,
    this.renewsAt,
  });

  final String id;
  final String creatorId;
  final String tier;
  final String status;
  final double amount;
  final String currency;
  final bool accessGranted;
  final String? startedAt;
  final String? renewsAt;

  bool get isActive => status == 'active';

  factory SubscriptionRecord.fromJson(Map<String, Object?> json) {
    return SubscriptionRecord(
      id: ApiJson.stringValue(json['id']),
      creatorId: ApiJson.stringValue(json['creatorId']),
      tier: ApiJson.stringValue(json['tier'], 'monthly'),
      status: ApiJson.stringValue(json['status'], 'active'),
      amount: ApiJson.doubleValue(json['amount']),
      currency: ApiJson.stringValue(json['currency'], 'NGN'),
      accessGranted: ApiJson.boolValue(json['accessGranted']),
      startedAt: ApiJson.optionalString(json['startedAt']),
      renewsAt: ApiJson.optionalString(json['renewsAt']),
    );
  }
}
