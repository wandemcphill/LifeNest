import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class AnalyticsRanges {
  static const daily = 'daily';
  static const weekly = 'weekly';
  static const monthly = 'monthly';
  static const lifetime = 'lifetime';

  static const all = <String>[daily, weekly, monthly, lifetime];

  const AnalyticsRanges._();
}

class EconomyAnalyticsRepository {
  const EconomyAnalyticsRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<CreatorDashboardData> creatorDashboard({
    String range = AnalyticsRanges.lifetime,
  }) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.analyticsEconomyCreator,
      queryParameters: {'range': range},
    );
    return CreatorDashboardData.fromJson(ApiJson.map(response.body));
  }

  Future<PlatformDashboardData> platformDashboard({
    String range = AnalyticsRanges.lifetime,
  }) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.analyticsEconomyPlatform,
      queryParameters: {'range': range},
    );
    return PlatformDashboardData.fromJson(ApiJson.map(response.body));
  }
}

class CreatorDashboardData {
  const CreatorDashboardData({
    required this.range,
    required this.revenue,
    required this.tipCount,
    required this.tipAmount,
    required this.boostNgn,
    required this.boostCoins,
    required this.roomEarnings,
    required this.subscriptionEarnings,
    required this.withdrawals,
    required this.coinsEarned,
  });

  final String range;
  final double revenue;
  final int tipCount;
  final double tipAmount;
  final double boostNgn;
  final double boostCoins;
  final double roomEarnings;
  final double subscriptionEarnings;
  final double withdrawals;
  final double coinsEarned;

  factory CreatorDashboardData.fromJson(Map<String, Object?> json) {
    final tips = ApiJson.optionalMap(json['tips']) ?? const {};
    final boosts = ApiJson.optionalMap(json['boosts']) ?? const {};
    return CreatorDashboardData(
      range: ApiJson.stringValue(json['range'], AnalyticsRanges.lifetime),
      revenue: ApiJson.doubleValue(json['revenue']),
      tipCount: ApiJson.intValue(tips['count']),
      tipAmount: ApiJson.doubleValue(tips['amount']),
      boostNgn: ApiJson.doubleValue(boosts['ngn']),
      boostCoins: ApiJson.doubleValue(boosts['coins']),
      roomEarnings: ApiJson.doubleValue(json['roomEarnings']),
      subscriptionEarnings: ApiJson.doubleValue(json['subscriptionEarnings']),
      withdrawals: ApiJson.doubleValue(json['withdrawals']),
      coinsEarned: ApiJson.doubleValue(json['coinsEarned']),
    );
  }
}

class PlatformDashboardData {
  const PlatformDashboardData({
    required this.range,
    required this.platformRevenue,
    required this.failedPayouts,
    required this.refundCount,
    required this.refundAmount,
    required this.payoutCount,
    required this.payoutAmount,
  });

  final String range;
  final double platformRevenue;
  final int failedPayouts;
  final int refundCount;
  final double refundAmount;
  final int payoutCount;
  final double payoutAmount;

  factory PlatformDashboardData.fromJson(Map<String, Object?> json) {
    final refunds = ApiJson.optionalMap(json['refunds']) ?? const {};
    final payouts = ApiJson.optionalMap(json['creatorPayouts']) ?? const {};
    return PlatformDashboardData(
      range: ApiJson.stringValue(json['range'], AnalyticsRanges.lifetime),
      platformRevenue: ApiJson.doubleValue(json['platformRevenue']),
      failedPayouts: ApiJson.intValue(json['failedPayouts']),
      refundCount: ApiJson.intValue(refunds['count']),
      refundAmount: ApiJson.doubleValue(refunds['amount']),
      payoutCount: ApiJson.intValue(payouts['count']),
      payoutAmount: ApiJson.doubleValue(payouts['amount']),
    );
  }
}
