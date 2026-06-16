import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class AdminEconomyRepository {
  const AdminEconomyRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<EconomySettings> getSettings() async {
    final response = await _apiClient.get(LifeNestApiEndpoints.adminEconomy);
    return EconomySettings.fromJson(ApiJson.map(response.body));
  }

  Future<EconomySettings> updateSettings(Map<String, Object?> patch) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.adminEconomy,
      body: patch,
    );
    return EconomySettings.fromJson(ApiJson.map(response.body));
  }

  Future<TreasurySnapshot> getTreasury({String currency = 'NGN'}) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.adminTreasury,
      queryParameters: {'currency': currency},
    );
    return TreasurySnapshot.fromJson(ApiJson.map(response.body));
  }
}

class EconomySettings {
  const EconomySettings({
    required this.tipCommissionPercent,
    required this.coinConversionRate,
    required this.coinConversionFeePercent,
    required this.postingFees,
    required this.defaultProvider,
    required this.autoFailover,
    required this.paystackEnabled,
    required this.korapayEnabled,
  });

  final double tipCommissionPercent;
  final double coinConversionRate;
  final double coinConversionFeePercent;
  final Map<String, double> postingFees;
  final String defaultProvider;
  final bool autoFailover;
  final bool paystackEnabled;
  final bool korapayEnabled;

  factory EconomySettings.fromJson(Map<String, Object?> json) {
    final fees = ApiJson.optionalMap(json['postingFees']) ?? const {};
    final providers = ApiJson.optionalMap(json['providers']) ?? const {};
    return EconomySettings(
      tipCommissionPercent: ApiJson.doubleValue(json['tipCommissionPercent']),
      coinConversionRate: ApiJson.doubleValue(json['coinConversionRate']),
      coinConversionFeePercent: ApiJson.doubleValue(
        json['coinConversionFeePercent'],
      ),
      postingFees: {
        'PHOTO': ApiJson.doubleValue(fees['PHOTO']),
        'VIDEO': ApiJson.doubleValue(fees['VIDEO']),
        'FEATURED': ApiJson.doubleValue(fees['FEATURED']),
      },
      defaultProvider: ApiJson.stringValue(
        providers['defaultProvider'],
        'paystack',
      ),
      autoFailover: ApiJson.boolValue(providers['autoFailover']),
      paystackEnabled: ApiJson.boolValue(providers['paystackEnabled'], true),
      korapayEnabled: ApiJson.boolValue(providers['korapayEnabled'], true),
    );
  }
}

class TreasurySnapshot {
  const TreasurySnapshot({
    required this.totalTreasury,
    required this.creatorLiabilities,
    required this.pendingPayouts,
    required this.availableBalance,
    required this.withdrawnBalance,
    required this.currency,
  });

  final double totalTreasury;
  final double creatorLiabilities;
  final double pendingPayouts;
  final double availableBalance;
  final double withdrawnBalance;
  final String currency;

  factory TreasurySnapshot.fromJson(Map<String, Object?> json) {
    return TreasurySnapshot(
      totalTreasury: ApiJson.doubleValue(json['totalTreasury']),
      creatorLiabilities: ApiJson.doubleValue(json['creatorLiabilities']),
      pendingPayouts: ApiJson.doubleValue(json['pendingPayouts']),
      availableBalance: ApiJson.doubleValue(json['availableBalance']),
      withdrawnBalance: ApiJson.doubleValue(json['withdrawnBalance']),
      currency: ApiJson.stringValue(json['currency'], 'NGN'),
    );
  }
}
