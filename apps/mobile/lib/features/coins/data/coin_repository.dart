import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

/// Provider a coin purchase / payout is routed through.
class CoinPaymentProviders {
  static const paystack = 'paystack';
  static const korapay = 'korapay';

  static const all = <String>[paystack, korapay];

  const CoinPaymentProviders._();
}

/// Data-layer access to the coin economy: catalogue, balance, purchases (which
/// return a provider checkout URL), conversion quotes, and conversions.
class CoinRepository {
  const CoinRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<List<CoinPackage>> listPackages() async {
    final response = await _apiClient.get(LifeNestApiEndpoints.coinPackages);
    return ApiJson.mapList(
      response.body,
    ).map(CoinPackage.fromJson).toList(growable: false);
  }

  Future<CoinBalance> getBalance() async {
    final response = await _apiClient.get(LifeNestApiEndpoints.coinBalance);
    return CoinBalance.fromJson(ApiJson.map(response.body));
  }

  Future<List<CoinPurchaseRecord>> listPurchases() async {
    final response = await _apiClient.get(LifeNestApiEndpoints.coinPurchases);
    return ApiJson.mapList(
      response.body,
    ).map(CoinPurchaseRecord.fromJson).toList(growable: false);
  }

  /// Initiate a coin purchase. Returns the pending purchase plus the provider
  /// checkout URL the UI must open to complete payment.
  Future<CoinPurchaseInitiation> purchaseCoins({
    required int coins,
    String provider = CoinPaymentProviders.paystack,
    String? email,
    String? callbackUrl,
    String? reference,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.coinPurchases,
      body: {
        'coins': coins,
        'provider': provider,
        if (email != null) 'email': email,
        if (callbackUrl != null) 'callbackUrl': callbackUrl,
        if (reference != null) 'reference': reference,
      },
    );
    return CoinPurchaseInitiation.fromJson(ApiJson.map(response.body));
  }

  Future<CoinConversionQuote> quoteConversion(int coins) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.coinConversionQuote,
      queryParameters: {'coins': coins},
    );
    return CoinConversionQuote.fromJson(ApiJson.map(response.body));
  }

  Future<CoinConversionResult> convert({
    required int coins,
    String? reference,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.coinConversions,
      body: {'coins': coins, if (reference != null) 'reference': reference},
    );
    return CoinConversionResult.fromJson(ApiJson.map(response.body));
  }

  Future<List<CoinConversionResult>> listConversions() async {
    final response = await _apiClient.get(LifeNestApiEndpoints.coinConversions);
    return ApiJson.mapList(
      response.body,
    ).map(CoinConversionResult.fromJson).toList(growable: false);
  }
}

class CoinPackage {
  const CoinPackage({
    required this.id,
    required this.coins,
    required this.priceNgn,
  });

  final String id;
  final int coins;
  final double priceNgn;

  factory CoinPackage.fromJson(Map<String, Object?> json) {
    return CoinPackage(
      id: ApiJson.stringValue(json['id']),
      coins: ApiJson.intValue(json['coins']),
      priceNgn: ApiJson.doubleValue(json['priceNgn']),
    );
  }
}

class CoinBalance {
  const CoinBalance({
    required this.balance,
    required this.lifetimeEarned,
    required this.lifetimeSpent,
  });

  final int balance;
  final int lifetimeEarned;
  final int lifetimeSpent;

  factory CoinBalance.fromJson(Map<String, Object?> json) {
    return CoinBalance(
      balance: ApiJson.intValue(json['balance']),
      lifetimeEarned: ApiJson.intValue(json['lifetimeEarned']),
      lifetimeSpent: ApiJson.intValue(json['lifetimeSpent']),
    );
  }
}

class CoinPurchaseRecord {
  const CoinPurchaseRecord({
    required this.coins,
    required this.amount,
    required this.status,
    required this.provider,
    required this.reference,
  });

  final int coins;
  final double amount;
  final String status;
  final String provider;
  final String reference;

  factory CoinPurchaseRecord.fromJson(Map<String, Object?> json) {
    return CoinPurchaseRecord(
      coins: ApiJson.intValue(json['coins']),
      amount: ApiJson.doubleValue(json['amount']),
      status: ApiJson.stringValue(json['status'], 'pending'),
      provider: ApiJson.stringValue(json['provider'], CoinPaymentProviders.paystack),
      reference: ApiJson.stringValue(json['reference']),
    );
  }
}

class CoinPurchaseInitiation {
  const CoinPurchaseInitiation({
    required this.purchase,
    required this.coins,
    required this.amount,
    this.checkoutUrl,
  });

  final CoinPurchaseRecord purchase;
  final int coins;
  final double amount;
  final String? checkoutUrl;

  bool get requiresCheckout => checkoutUrl != null && checkoutUrl!.isNotEmpty;

  factory CoinPurchaseInitiation.fromJson(Map<String, Object?> json) {
    final purchaseJson = ApiJson.optionalMap(json['coinPurchase']) ?? json;
    final paymentJson = ApiJson.optionalMap(json['payment']);
    final packageJson = ApiJson.optionalMap(json['package']);
    final checkoutUrl =
        ApiJson.optionalString(paymentJson?['authorizationUrl']) ??
        ApiJson.optionalString(paymentJson?['authorization_url']) ??
        ApiJson.optionalString(paymentJson?['checkoutUrl']) ??
        ApiJson.optionalString(paymentJson?['checkout_url']);
    final purchase = CoinPurchaseRecord.fromJson(purchaseJson);

    return CoinPurchaseInitiation(
      purchase: purchase,
      coins: purchase.coins != 0
          ? purchase.coins
          : ApiJson.intValue(packageJson?['coins']),
      amount: purchase.amount != 0
          ? purchase.amount
          : ApiJson.doubleValue(packageJson?['priceNgn']),
      checkoutUrl: checkoutUrl,
    );
  }
}

class CoinConversionQuote {
  const CoinConversionQuote({
    required this.coins,
    required this.rate,
    required this.feePercent,
    required this.grossAmount,
    required this.feeAmount,
    required this.netAmount,
    required this.currency,
  });

  final int coins;
  final double rate;
  final double feePercent;
  final double grossAmount;
  final double feeAmount;
  final double netAmount;
  final String currency;

  factory CoinConversionQuote.fromJson(Map<String, Object?> json) {
    return CoinConversionQuote(
      coins: ApiJson.intValue(json['coins']),
      rate: ApiJson.doubleValue(json['rate']),
      feePercent: ApiJson.doubleValue(json['feePercent']),
      grossAmount: ApiJson.doubleValue(json['grossAmount']),
      feeAmount: ApiJson.doubleValue(json['feeAmount']),
      netAmount: ApiJson.doubleValue(json['netAmount']),
      currency: ApiJson.stringValue(json['currency'], 'NGN'),
    );
  }
}

class CoinConversionResult {
  const CoinConversionResult({
    required this.id,
    required this.coins,
    required this.netAmount,
    required this.status,
    required this.currency,
  });

  final String id;
  final int coins;
  final double netAmount;
  final String status;
  final String currency;

  factory CoinConversionResult.fromJson(Map<String, Object?> json) {
    return CoinConversionResult(
      id: ApiJson.stringValue(json['id']),
      coins: ApiJson.intValue(json['coins']),
      netAmount: ApiJson.doubleValue(json['netAmount']),
      status: ApiJson.stringValue(json['status'], 'succeeded'),
      currency: ApiJson.stringValue(json['currency'], 'NGN'),
    );
  }
}
