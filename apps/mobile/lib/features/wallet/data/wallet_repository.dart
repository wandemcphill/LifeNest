import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import '../../../core/network/security_pin_header.dart';

class WalletAccountTypes {
  static const customer = 'customer';
  static const creator = 'creator';
  static const professional = 'professional';
  static const store = 'store';
  static const storefront = 'storefront';
  static const platform = 'platform';

  static const all = <String>[
    customer,
    creator,
    professional,
    store,
    storefront,
    platform,
  ];

  const WalletAccountTypes._();
}

class WalletPayoutStatuses {
  static const requested = 'requested';
  static const approved = 'approved';
  static const processing = 'processing';
  static const paid = 'paid';
  static const failed = 'failed';
  static const cancelled = 'cancelled';

  static const all = <String>[
    requested,
    approved,
    processing,
    paid,
    failed,
    cancelled,
  ];

  const WalletPayoutStatuses._();
}

class WalletRepository {
  final ApiClient _apiClient;

  const WalletRepository(this._apiClient);

  Future<WalletBalance> getWallet(
    String accountId, {
    String accountType = WalletAccountTypes.customer,
  }) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.wallet(accountId),
      queryParameters: {'accountType': accountType},
    );

    return WalletBalance.fromJson(ApiJson.map(response.body));
  }

  Future<List<WalletLedgerEntry>> getLedger(String accountId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.walletLedger(accountId),
    );

    return ApiJson.mapList(
      response.body,
    ).map(WalletLedgerEntry.fromJson).toList(growable: false);
  }

  Future<WalletLedgerEntry> credit(
    String accountId, {
    required num amount,
    String reason = 'manual_credit',
    Map<String, Object?>? metadata,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.walletCredits(accountId),
      body: {
        'amount': amount,
        'reason': reason,
        if (metadata != null) 'metadata': metadata,
      },
    );

    return WalletLedgerEntry.fromJson(ApiJson.map(response.body));
  }

  Future<WalletWithdrawalResult> withdraw(
    String accountId, {
    required num amount,
    required String idempotencyKey,
    String? pin,
    String? provider,
    String? bankCode,
    String? accountNumber,
    String? accountName,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.walletWithdrawals(accountId),
      headers: securityPinHeaders(pin),
      body: {
        'amount': amount,
        'idempotencyKey': idempotencyKey.trim(),
        if (provider != null && provider.trim().isNotEmpty) 'provider': provider.trim(),
        if (bankCode != null && bankCode.trim().isNotEmpty) 'bankCode': bankCode.trim(),
        if (accountNumber != null && accountNumber.trim().isNotEmpty)
          'accountNumber': accountNumber.trim(),
        if (accountName != null && accountName.trim().isNotEmpty)
          'accountName': accountName.trim(),
      },
    );

    return WalletWithdrawalResult.fromJson(ApiJson.map(response.body));
  }

  Future<WalletSettlementResult> settlePayment(
    WalletSettlementRequest request,
  ) async {
    final response = await _apiClient.post(
      '${LifeNestApiRoutes.wallets}/settlements',
      body: request.toJson(),
    );

    return WalletSettlementResult.fromJson(ApiJson.map(response.body));
  }

  Future<WalletSettlementResult> settleSubscription(
    WalletSettlementRequest request, {
    String? subscriptionId,
    String? commandId,
  }) async {
    final response = await _apiClient.post(
      '${LifeNestApiRoutes.wallets}/settlements/subscriptions',
      body: {
        ...request.toJson(),
        if (subscriptionId != null) 'subscriptionId': subscriptionId,
        if (commandId != null) 'commandId': commandId,
      },
    );

    return WalletSettlementResult.fromJson(ApiJson.map(response.body));
  }

  Future<WalletSettlementResult> settleRoomRental(
    WalletSettlementRequest request, {
    String? roomRentalId,
    String? commandId,
  }) async {
    final response = await _apiClient.post(
      '${LifeNestApiRoutes.wallets}/settlements/room-rentals',
      body: {
        ...request.toJson(),
        if (roomRentalId != null) 'roomRentalId': roomRentalId,
        if (commandId != null) 'commandId': commandId,
      },
    );

    return WalletSettlementResult.fromJson(ApiJson.map(response.body));
  }

  Future<List<WalletPayout>> listPayouts({String? accountId}) async {
    final response = await _apiClient.get(
      '${LifeNestApiRoutes.wallets}/payouts',
      queryParameters: {'accountId': accountId},
    );

    return ApiJson.mapList(
      response.body,
    ).map(WalletPayout.fromJson).toList(growable: false);
  }

  Future<WalletPayout?> getPayout(String payoutId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.walletPayout(payoutId),
    );

    final json = ApiJson.map(response.body);
    if (json.isEmpty) {
      return null;
    }

    return WalletPayout.fromJson(json);
  }

  Future<WalletPayoutRequestResult> requestPayout(
    WalletPayoutRequest request,
  ) async {
    final response = await _apiClient.post(
      '${LifeNestApiRoutes.wallets}/payouts',
      body: request.toJson(),
    );

    return WalletPayoutRequestResult.fromJson(ApiJson.map(response.body));
  }

  Future<WalletPayout> transitionPayout(
    String payoutId, {
    required String status,
    String? providerReference,
    String? failureReason,
    Map<String, Object?>? metadata,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.walletPayoutTransitions(payoutId),
      body: {
        'status': status,
        if (providerReference != null) 'providerReference': providerReference,
        if (failureReason != null) 'failureReason': failureReason,
        if (metadata != null) 'metadata': metadata,
      },
    );

    return WalletPayout.fromJson(ApiJson.map(response.body));
  }

  Future<WalletLedgerIntegrityReport> verifyLedgerIntegrity() async {
    final response = await _apiClient.get(
      '${LifeNestApiRoutes.wallets}/ledger-integrity',
    );

    return WalletLedgerIntegrityReport.fromJson(ApiJson.map(response.body));
  }
}

class WalletSupportIntent {
  final String recipientId;
  final String recipientType;
  final num amount;
  final String currency;
  final String purpose;
  final String label;
  final String? source;
  final String? message;
  final Map<String, Object?>? metadata;

  const WalletSupportIntent({
    required this.recipientId,
    required this.amount,
    required this.label,
    this.recipientType = WalletAccountTypes.creator,
    this.currency = 'NGN',
    this.purpose = 'tip',
    this.source,
    this.message,
    this.metadata,
  });

  const WalletSupportIntent.tip({
    required this.recipientId,
    required this.amount,
    required this.label,
    this.recipientType = WalletAccountTypes.creator,
    this.currency = 'NGN',
    this.source = 'nestpulse',
    this.message,
    this.metadata,
  }) : purpose = 'tip';

  const WalletSupportIntent.appreciation({
    required this.recipientId,
    required this.amount,
    required this.label,
    this.recipientType = WalletAccountTypes.creator,
    this.currency = 'NGN',
    this.source = 'nestpulse',
    this.message,
    this.metadata,
  }) : purpose = 'tip';

  const WalletSupportIntent.boost({
    required this.recipientId,
    required this.amount,
    required this.label,
    this.recipientType = WalletAccountTypes.creator,
    this.currency = 'NGN',
    this.source = 'nestpulse',
    this.message,
    this.metadata,
  }) : purpose = 'boost';

  WalletSettlementRequest toSettlementRequest({String? reference}) {
    return WalletSettlementRequest(
      amount: amount,
      recipientId: recipientId,
      recipientType: recipientType,
      reference: reference,
      currency: currency,
      purpose: purpose,
      metadata: <String, Object?>{
        'supportSurface': source ?? 'wallet',
        'supportLabel': label,
        if (message != null) 'message': message,
        if (metadata != null) ...metadata!,
      },
    );
  }
}

class WalletSettlementRequest {
  final num amount;
  final String recipientId;
  final String recipientType;
  final String? reference;
  final String currency;
  final String purpose;
  final Map<String, Object?>? metadata;

  const WalletSettlementRequest({
    required this.amount,
    required this.recipientId,
    this.recipientType = WalletAccountTypes.creator,
    this.reference,
    this.currency = 'NGN',
    this.purpose = 'other',
    this.metadata,
  });

  Map<String, Object?> toJson() {
    return {
      'amount': amount,
      'recipientId': recipientId,
      'recipientType': recipientType,
      if (reference != null) 'reference': reference,
      'currency': currency,
      'purpose': purpose,
      if (metadata != null) 'metadata': metadata,
    };
  }
}

class WalletPayoutRequest {
  final String accountId;
  final String accountType;
  final num amount;
  final String currency;
  final String? reference;
  final String? provider;
  final String? providerReference;
  final Map<String, Object?>? destination;
  final Map<String, Object?>? metadata;

  const WalletPayoutRequest({
    required this.accountId,
    required this.amount,
    this.accountType = WalletAccountTypes.customer,
    this.currency = 'NGN',
    this.reference,
    this.provider,
    this.providerReference,
    this.destination,
    this.metadata,
  });

  Map<String, Object?> toJson() {
    return {
      'accountId': accountId,
      'accountType': accountType,
      'amount': amount,
      'currency': currency,
      if (reference != null) 'reference': reference,
      if (provider != null) 'provider': provider,
      if (providerReference != null) 'providerReference': providerReference,
      if (destination != null) 'destination': destination,
      if (metadata != null) 'metadata': metadata,
    };
  }
}

class WalletBalance {
  final String accountId;
  final String accountType;
  final double availableBalance;
  final double pendingBalance;
  final String currency;
  final List<WalletLedgerEntry> ledger;

  const WalletBalance({
    required this.accountId,
    required this.accountType,
    required this.availableBalance,
    required this.pendingBalance,
    required this.currency,
    required this.ledger,
  });

  factory WalletBalance.fromJson(Map<String, Object?> json) {
    return WalletBalance(
      accountId: ApiJson.stringValue(json['accountId']),
      accountType: ApiJson.stringValue(
        json['accountType'],
        WalletAccountTypes.customer,
      ),
      availableBalance: ApiJson.doubleValue(json['availableBalance']),
      pendingBalance: ApiJson.doubleValue(json['pendingBalance']),
      currency: ApiJson.stringValue(json['currency'], 'NGN'),
      ledger: ApiJson.mapList(
        json['ledger'],
      ).map(WalletLedgerEntry.fromJson).toList(growable: false),
    );
  }
}

class WalletLedgerEntry {
  final String id;
  final int sequence;
  final String accountId;
  final String accountType;
  final String direction;
  final double amount;
  final String currency;
  final double balanceAfter;
  final String reference;
  final String reason;
  final String previousHash;
  final String hash;
  final String createdAt;
  final Map<String, Object?>? metadata;

  const WalletLedgerEntry({
    required this.id,
    required this.sequence,
    required this.accountId,
    required this.accountType,
    required this.direction,
    required this.amount,
    required this.currency,
    required this.balanceAfter,
    required this.reference,
    required this.reason,
    required this.previousHash,
    required this.hash,
    required this.createdAt,
    this.metadata,
  });

  factory WalletLedgerEntry.fromJson(Map<String, Object?> json) {
    return WalletLedgerEntry(
      id: ApiJson.stringValue(json['id']),
      sequence: ApiJson.intValue(json['sequence']),
      accountId: ApiJson.stringValue(json['accountId']),
      accountType: ApiJson.stringValue(
        json['accountType'],
        WalletAccountTypes.customer,
      ),
      direction: ApiJson.stringValue(json['direction']),
      amount: ApiJson.doubleValue(json['amount']),
      currency: ApiJson.stringValue(json['currency'], 'NGN'),
      balanceAfter: ApiJson.doubleValue(json['balanceAfter']),
      reference: ApiJson.stringValue(json['reference']),
      reason: ApiJson.stringValue(json['reason']),
      previousHash: ApiJson.stringValue(json['previousHash']),
      hash: ApiJson.stringValue(json['hash']),
      createdAt: ApiJson.stringValue(json['createdAt']),
      metadata: ApiJson.optionalMap(json['metadata']),
    );
  }
}

class WalletSettlementResult {
  final double grossAmount;
  final double platformFee;
  final double creatorAmount;
  final int platformPercentage;
  final int recipientPercentage;
  final String reference;
  final String currency;
  final WalletLedgerEntry platformEntry;
  final WalletLedgerEntry recipientEntry;

  const WalletSettlementResult({
    required this.grossAmount,
    required this.platformFee,
    required this.creatorAmount,
    required this.platformPercentage,
    required this.recipientPercentage,
    required this.reference,
    required this.currency,
    required this.platformEntry,
    required this.recipientEntry,
  });

  factory WalletSettlementResult.fromJson(Map<String, Object?> json) {
    return WalletSettlementResult(
      grossAmount: ApiJson.doubleValue(json['grossAmount']),
      platformFee: ApiJson.doubleValue(json['platformFee']),
      creatorAmount: ApiJson.doubleValue(json['creatorAmount']),
      platformPercentage: ApiJson.intValue(json['platformPercentage']),
      recipientPercentage: ApiJson.intValue(json['recipientPercentage']),
      reference: ApiJson.stringValue(json['reference']),
      currency: ApiJson.stringValue(json['currency'], 'NGN'),
      platformEntry: WalletLedgerEntry.fromJson(
        ApiJson.map(json['platformEntry']),
      ),
      recipientEntry: WalletLedgerEntry.fromJson(
        ApiJson.map(json['recipientEntry']),
      ),
    );
  }
}

class WalletPayout {
  final String id;
  final String reference;
  final String accountId;
  final String accountType;
  final double amount;
  final String currency;
  final String status;
  final String? provider;
  final String? providerReference;
  final Map<String, Object?>? destination;
  final String requestedAt;
  final String updatedAt;
  final WalletLedgerEntry ledgerEntry;
  final WalletLedgerEntry? reversalEntry;
  final Map<String, Object?>? metadata;
  final List<WalletPayoutHistoryEntry> history;

  const WalletPayout({
    required this.id,
    required this.reference,
    required this.accountId,
    required this.accountType,
    required this.amount,
    required this.currency,
    required this.status,
    required this.requestedAt,
    required this.updatedAt,
    required this.ledgerEntry,
    required this.history,
    this.provider,
    this.providerReference,
    this.destination,
    this.reversalEntry,
    this.metadata,
  });

  factory WalletPayout.fromJson(Map<String, Object?> json) {
    final reversalJson = ApiJson.optionalMap(json['reversalEntry']);

    return WalletPayout(
      id: ApiJson.stringValue(json['id']),
      reference: ApiJson.stringValue(json['reference']),
      accountId: ApiJson.stringValue(json['accountId']),
      accountType: ApiJson.stringValue(
        json['accountType'],
        WalletAccountTypes.customer,
      ),
      amount: ApiJson.doubleValue(json['amount']),
      currency: ApiJson.stringValue(json['currency'], 'NGN'),
      status: ApiJson.stringValue(json['status']),
      provider: ApiJson.optionalString(json['provider']),
      providerReference: ApiJson.optionalString(json['providerReference']),
      destination: ApiJson.optionalMap(json['destination']),
      requestedAt: ApiJson.stringValue(json['requestedAt']),
      updatedAt: ApiJson.stringValue(json['updatedAt']),
      ledgerEntry: WalletLedgerEntry.fromJson(ApiJson.map(json['ledgerEntry'])),
      reversalEntry: reversalJson == null
          ? null
          : WalletLedgerEntry.fromJson(reversalJson),
      metadata: ApiJson.optionalMap(json['metadata']),
      history: ApiJson.mapList(
        json['history'],
      ).map(WalletPayoutHistoryEntry.fromJson).toList(growable: false),
    );
  }
}

class WalletPayoutHistoryEntry {
  final String status;
  final String at;
  final String? providerReference;
  final String? failureReason;
  final Map<String, Object?>? metadata;

  const WalletPayoutHistoryEntry({
    required this.status,
    required this.at,
    this.providerReference,
    this.failureReason,
    this.metadata,
  });

  factory WalletPayoutHistoryEntry.fromJson(Map<String, Object?> json) {
    return WalletPayoutHistoryEntry(
      status: ApiJson.stringValue(json['status']),
      at: ApiJson.stringValue(json['at']),
      providerReference: ApiJson.optionalString(json['providerReference']),
      failureReason: ApiJson.optionalString(json['failureReason']),
      metadata: ApiJson.optionalMap(json['metadata']),
    );
  }
}

class WalletPayoutRejection {
  final String accountId;
  final double amount;
  final String currency;
  final String status;
  final String reason;
  final double availableBalance;
  final String reference;

  const WalletPayoutRejection({
    required this.accountId,
    required this.amount,
    required this.currency,
    required this.status,
    required this.reason,
    required this.availableBalance,
    required this.reference,
  });

  factory WalletPayoutRejection.fromJson(Map<String, Object?> json) {
    return WalletPayoutRejection(
      accountId: ApiJson.stringValue(json['accountId']),
      amount: ApiJson.doubleValue(json['amount']),
      currency: ApiJson.stringValue(json['currency'], 'NGN'),
      status: ApiJson.stringValue(json['status'], 'rejected'),
      reason: ApiJson.stringValue(json['reason']),
      availableBalance: ApiJson.doubleValue(json['availableBalance']),
      reference: ApiJson.stringValue(json['reference']),
    );
  }
}

class WalletPayoutRequestResult {
  final WalletPayout? payout;
  final WalletPayoutRejection? rejection;

  const WalletPayoutRequestResult._({this.payout, this.rejection});

  bool get isRejected => rejection != null;

  factory WalletPayoutRequestResult.fromJson(Map<String, Object?> json) {
    if (json['success'] == false || json['status'] == 'rejected') {
      return WalletPayoutRequestResult._(
        rejection: WalletPayoutRejection.fromJson(json),
      );
    }

    return WalletPayoutRequestResult._(payout: WalletPayout.fromJson(json));
  }
}

class WalletWithdrawalResult {
  final bool success;
  final String? userId;
  final double amount;
  final String status;
  final double? availableBalance;
  final WalletLedgerEntry? ledgerEntry;
  final WalletPayout? payout;
  final WalletPayoutRejection? rejection;

  const WalletWithdrawalResult({
    required this.success,
    required this.amount,
    required this.status,
    this.userId,
    this.availableBalance,
    this.ledgerEntry,
    this.payout,
    this.rejection,
  });

  bool get isRejected => rejection != null;

  factory WalletWithdrawalResult.fromJson(Map<String, Object?> json) {
    if (json['success'] == false || json['status'] == 'rejected') {
      final rejection = WalletPayoutRejection.fromJson(json);
      return WalletWithdrawalResult(
        success: false,
        amount: rejection.amount,
        status: rejection.status,
        availableBalance: rejection.availableBalance,
        rejection: rejection,
      );
    }

    final ledgerJson = ApiJson.optionalMap(json['ledgerEntry']);
    final payoutJson = ApiJson.optionalMap(json['payout']);

    return WalletWithdrawalResult(
      success: ApiJson.boolValue(json['success'], true),
      userId: ApiJson.optionalString(json['userId']),
      amount: ApiJson.doubleValue(json['amount']),
      status: ApiJson.stringValue(json['status']),
      availableBalance: ApiJson.optionalDouble(json['availableBalance']),
      ledgerEntry: ledgerJson == null
          ? null
          : WalletLedgerEntry.fromJson(ledgerJson),
      payout: payoutJson == null ? null : WalletPayout.fromJson(payoutJson),
    );
  }
}

class WalletLedgerIntegrityReport {
  final bool valid;
  final String checkedAt;
  final int entryCount;
  final String lastHash;
  final List<String> failures;

  const WalletLedgerIntegrityReport({
    required this.valid,
    required this.checkedAt,
    required this.entryCount,
    required this.lastHash,
    required this.failures,
  });

  factory WalletLedgerIntegrityReport.fromJson(Map<String, Object?> json) {
    return WalletLedgerIntegrityReport(
      valid: ApiJson.boolValue(json['valid']),
      checkedAt: ApiJson.stringValue(json['checkedAt']),
      entryCount: ApiJson.intValue(json['entryCount']),
      lastHash: ApiJson.stringValue(json['lastHash']),
      failures: ApiJson.stringList(json['failures']),
    );
  }
}
