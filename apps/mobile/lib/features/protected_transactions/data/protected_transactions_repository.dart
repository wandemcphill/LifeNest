import '../../../core/network/api_client.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import '../../../core/network/security_pin_header.dart';

typedef JsonMap = Map<String, Object?>;

class ProtectedTransactionQuote {
  final double amount;
  final String currency;
  final String protectionMode;
  final bool useEscrow;
  final double escrowFeeAmount;
  final double totalPaymentAmount;
  final List<String> trustSignals;

  const ProtectedTransactionQuote({
    required this.amount,
    required this.currency,
    required this.protectionMode,
    required this.useEscrow,
    required this.escrowFeeAmount,
    required this.totalPaymentAmount,
    required this.trustSignals,
  });

  factory ProtectedTransactionQuote.fromJson(JsonMap json) {
    return ProtectedTransactionQuote(
      amount: _double(json['amount']),
      currency: json['currency']?.toString() ?? 'NGN',
      protectionMode: json['protectionMode']?.toString() ?? 'direct',
      useEscrow: json['useEscrow'] == true,
      escrowFeeAmount: _double(json['escrowFeeAmount']),
      totalPaymentAmount: _double(json['totalPaymentAmount']),
      trustSignals: _strings(json['trustSignals']),
    );
  }
}

class ProtectedTransaction {
  final String id;
  final String status;
  final String protectedReference;
  final String? paymentReference;
  final String entityType;
  final String entityId;
  final String recipientId;
  final double principalAmount;
  final double escrowFeeAmount;
  final double totalPaymentAmount;
  final String currency;
  final String? autoReleaseAt;
  final String? releasedAt;

  const ProtectedTransaction({
    required this.id,
    required this.status,
    required this.protectedReference,
    required this.paymentReference,
    required this.entityType,
    required this.entityId,
    required this.recipientId,
    required this.principalAmount,
    required this.escrowFeeAmount,
    required this.totalPaymentAmount,
    required this.currency,
    required this.autoReleaseAt,
    required this.releasedAt,
  });

  factory ProtectedTransaction.fromJson(JsonMap json) {
    return ProtectedTransaction(
      id: json['id']?.toString() ?? '',
      status: json['status']?.toString() ?? 'awaiting_payment',
      protectedReference: json['protectedReference']?.toString() ?? '',
      paymentReference: json['paymentReference']?.toString(),
      entityType: json['entityType']?.toString() ?? 'provider_service',
      entityId: json['entityId']?.toString() ?? '',
      recipientId: json['recipientId']?.toString() ?? '',
      principalAmount: _double(json['principalAmount']),
      escrowFeeAmount: _double(json['escrowFeeAmount']),
      totalPaymentAmount: _double(json['totalPaymentAmount']),
      currency: json['currency']?.toString() ?? 'NGN',
      autoReleaseAt: json['autoReleaseAt']?.toString(),
      releasedAt: json['releasedAt']?.toString(),
    );
  }
}

class EscrowReleaseChallenge {
  final String id;
  final String method;
  final String expiresAt;
  final String? secret;
  final String? qrPayload;

  const EscrowReleaseChallenge({
    required this.id,
    required this.method,
    required this.expiresAt,
    required this.secret,
    required this.qrPayload,
  });

  factory EscrowReleaseChallenge.fromJson(JsonMap json) {
    return EscrowReleaseChallenge(
      id: json['id']?.toString() ?? '',
      method: json['method']?.toString() ?? 'pin',
      expiresAt: json['expiresAt']?.toString() ?? '',
      secret: json['secret']?.toString(),
      qrPayload: json['qrPayload']?.toString(),
    );
  }
}

class TrustSignal {
  final String signal;
  final bool active;

  const TrustSignal({required this.signal, required this.active});

  factory TrustSignal.fromJson(JsonMap json) {
    return TrustSignal(
      signal: json['signal']?.toString() ?? '',
      active: json['active'] != false,
    );
  }
}

class VisitSafetySession {
  final String id;
  final String status;
  final bool suspicious;
  final List<String> suspiciousReasons;
  final int? durationSeconds;

  const VisitSafetySession({
    required this.id,
    required this.status,
    required this.suspicious,
    required this.suspiciousReasons,
    required this.durationSeconds,
  });

  factory VisitSafetySession.fromJson(JsonMap json) {
    return VisitSafetySession(
      id: json['id']?.toString() ?? '',
      status: json['status']?.toString() ?? 'scheduled',
      suspicious: json['suspicious'] == true,
      suspiciousReasons: _strings(json['suspiciousReasons']),
      durationSeconds: json['durationSeconds'] is num
          ? (json['durationSeconds'] as num).round()
          : null,
    );
  }
}

class VisitSafetyLog {
  final String id;
  final String sessionId;
  final String eventType;
  final double? latitude;
  final double? longitude;
  final double? accuracyMeters;
  final String? createdAt;

  const VisitSafetyLog({
    required this.id,
    required this.sessionId,
    required this.eventType,
    required this.latitude,
    required this.longitude,
    required this.accuracyMeters,
    required this.createdAt,
  });

  factory VisitSafetyLog.fromJson(JsonMap json) {
    return VisitSafetyLog(
      id: json['id']?.toString() ?? '',
      sessionId: json['sessionId']?.toString() ?? '',
      eventType: json['eventType']?.toString() ?? '',
      latitude: _nullableDouble(json['latitude']),
      longitude: _nullableDouble(json['longitude']),
      accuracyMeters: _nullableDouble(json['accuracyMeters']),
      createdAt: json['createdAt']?.toString(),
    );
  }
}

class ProtectedCheckoutResult {
  final String mode;
  final ProtectedTransactionQuote quote;
  final ProtectedTransaction? transaction;
  final JsonMap? paymentIntent;

  const ProtectedCheckoutResult({
    required this.mode,
    required this.quote,
    required this.transaction,
    required this.paymentIntent,
  });

  factory ProtectedCheckoutResult.fromJson(JsonMap json) {
    final quoteJson = _map(json['quote']);
    return ProtectedCheckoutResult(
      mode: json['mode']?.toString() ?? 'direct',
      quote: ProtectedTransactionQuote.fromJson(quoteJson),
      transaction: json['transaction'] is Map
          ? ProtectedTransaction.fromJson(_map(json['transaction']))
          : null,
      paymentIntent: json['paymentIntent'] is Map
          ? _map(json['paymentIntent'])
          : null,
    );
  }
}

class ProtectedDisputeSummary {
  final String id;
  final String status;

  const ProtectedDisputeSummary({required this.id, required this.status});

  factory ProtectedDisputeSummary.fromJson(JsonMap json) {
    return ProtectedDisputeSummary(
      id: json['id']?.toString().trim() ?? '',
      status: json['status']?.toString().trim() ?? '',
    );
  }
}

class ProtectedTransactionsRepository {
  final ApiClient _apiClient;

  const ProtectedTransactionsRepository(this._apiClient);

  Future<ProtectedTransactionQuote> quote(JsonMap input) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.protectedTransactionQuote,
      body: input,
    );
    return ProtectedTransactionQuote.fromJson(_map(response.body));
  }

  Future<ProtectedCheckoutResult> checkout(JsonMap input) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.protectedTransactionCheckout,
      body: input,
    );
    return ProtectedCheckoutResult.fromJson(_map(response.body));
  }

  Future<ProtectedTransaction> getTransaction(String id) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.protectedTransaction(id),
    );
    return ProtectedTransaction.fromJson(_map(response.body));
  }

  Future<EscrowReleaseChallenge> createReleaseChallenge(
    String id, {
    String method = 'pin',
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.protectedTransactionReleaseChallenges(id),
      body: <String, Object?>{'method': method},
    );
    return EscrowReleaseChallenge.fromJson(_map(response.body));
  }

  Future<JsonMap> release(
    String id, {
    required String challengeId,
    required String code,
    String method = 'pin',
    String? idempotencyKey,
    String? pin,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.protectedTransactionRelease(id),
      headers: securityPinHeaders(pin),
      body: <String, Object?>{
        'challengeId': challengeId,
        'code': code,
        'method': method,
        'idempotencyKey':
            idempotencyKey ?? 'mobile-release-$id-$challengeId-$method',
      },
    );
    return _map(response.body);
  }

  Future<List<ProtectedDisputeSummary>> listDisputes() async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.protectedTransactionDisputeQueue,
    );
    final body = response.body;
    final wrapped = _map(body);
    final records = body is List
        ? _list(body)
        : _list(wrapped['disputes'] ?? wrapped['items'] ?? wrapped['data']);
    return records
        .map(ProtectedDisputeSummary.fromJson)
        .where((item) => item.id.isNotEmpty)
        .toList(growable: false);
  }

  Future<JsonMap> openDispute(
    String id, {
    required String reason,
    String severity = 'medium',
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.protectedTransactionDisputes(id),
      body: <String, Object?>{'reason': reason, 'severity': severity},
    );
    return _map(response.body);
  }

  Future<JsonMap> createDisputeEvidenceUploadIntent(
    String disputeId, {
    required String sha256,
    String evidenceType = 'document',
    String mimeType = 'application/pdf',
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.protectedTransactionDisputeEvidence(disputeId),
      body: <String, Object?>{
        'sha256': sha256,
        'evidenceType': evidenceType,
        'mimeType': mimeType,
      },
    );
    return _map(response.body);
  }

  Future<List<TrustSignal>> trustSignals({
    required String entityType,
    required String entityId,
  }) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.protectedTransactionTrustSignals,
      queryParameters: <String, Object?>{
        'entityType': entityType,
        'entityId': entityId,
      },
    );
    return _list(response.body).map(TrustSignal.fromJson).toList();
  }

  Future<VisitSafetySession> createVisitSafetySession(JsonMap input) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.visitSafetySessions,
      body: input,
    );
    return VisitSafetySession.fromJson(_map(response.body));
  }

  Future<VisitSafetySession> checkIn(
    String id, {
    double? latitude,
    double? longitude,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.visitSafetyCheckIn(id),
      body: <String, Object?>{'latitude': latitude, 'longitude': longitude},
    );
    return VisitSafetySession.fromJson(_map(_map(response.body)['session']));
  }

  Future<VisitSafetyLog> logGps(
    String id, {
    double? latitude,
    double? longitude,
    double? accuracyMeters,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.visitSafetyGps(id),
      body: <String, Object?>{
        'latitude': latitude,
        'longitude': longitude,
        'accuracyMeters': accuracyMeters,
      },
    );
    return VisitSafetyLog.fromJson(_map(_map(response.body)['log']));
  }

  Future<VisitSafetySession> checkOut(
    String id, {
    double? latitude,
    double? longitude,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.visitSafetyCheckOut(id),
      body: <String, Object?>{'latitude': latitude, 'longitude': longitude},
    );
    return VisitSafetySession.fromJson(_map(_map(response.body)['session']));
  }

  Future<List<VisitSafetyLog>> visitSafetyLogs(String id) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.visitSafetySessionLogs(id),
    );
    return _list(response.body).map(VisitSafetyLog.fromJson).toList();
  }

  Future<JsonMap> runNoCheckoutDetection({String? now}) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.visitSafetyNoCheckoutRun,
      body: <String, Object?>{'now': now},
    );
    return _map(response.body);
  }
}

JsonMap _map(Object? value) {
  if (value is Map) {
    return value.map((key, entry) => MapEntry(key.toString(), entry));
  }
  return <String, Object?>{};
}

List<JsonMap> _list(Object? value) {
  if (value is List) {
    return value.whereType<Map>().map(_map).toList();
  }
  return const <JsonMap>[];
}

List<String> _strings(Object? value) {
  if (value is List) {
    return value.map((entry) => entry.toString()).toList();
  }
  return const <String>[];
}

double _double(Object? value) {
  if (value is num) {
    return value.toDouble();
  }
  return double.tryParse(value?.toString() ?? '') ?? 0;
}

double? _nullableDouble(Object? value) {
  if (value == null) {
    return null;
  }
  if (value is num) {
    return value.toDouble();
  }
  return double.tryParse(value.toString());
}
