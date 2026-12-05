import 'package:url_launcher/url_launcher.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class PaymentIntentRecord {
  const PaymentIntentRecord({
    required this.status,
    this.reference = '',
    this.provider = '',
    this.amount = 0,
    this.currency = '',
    this.authorizationUrl = '',
    this.providerCheck = '',
    this.reason = '',
    this.message = '',
    this.walletCredited = false,
    this.settled = false,
  });

  final String status;
  final String reference;
  final String provider;
  final num amount;
  final String currency;
  final String authorizationUrl;
  final String providerCheck;
  final String reason;
  final String message;
  final bool walletCredited;
  final bool settled;

  bool get isPaid => status == 'paid';

  bool get isSettled => isPaid && settled;

  bool get isUnavailable {
    return status == 'unavailable' ||
        providerCheck == 'unavailable' ||
        reason == 'provider_secret_missing' ||
        reason == 'provider_unavailable';
  }

  factory PaymentIntentRecord.unavailable(String message) {
    return PaymentIntentRecord(
      status: 'unavailable',
      providerCheck: 'unavailable',
      message: message,
      walletCredited: false,
      settled: false,
    );
  }

  factory PaymentIntentRecord.fromJson(Map<String, Object?> json) {
    final nested = json['transaction'];
    final source = nested is Map ? ApiJson.map(nested) : json;
    final payload = ApiJson.map(source['providerPayload']);
    final explicitStatus = ApiJson.stringValue(source['status']);
    final wrappedStatus = ApiJson.stringValue(json['status']);
    final status = explicitStatus.isNotEmpty
        ? explicitStatus
        : (wrappedStatus == 'unavailable' ? 'unavailable' : wrappedStatus);
    return PaymentIntentRecord(
      status: status,
      reference: ApiJson.stringValue(source['reference']),
      provider: ApiJson.stringValue(source['provider']),
      amount: ApiJson.doubleValue(source['amount']),
      currency: ApiJson.stringValue(source['currency']),
      authorizationUrl: _authorizationUrl(payload),
      providerCheck: ApiJson.stringValue(json['providerCheck']),
      reason: ApiJson.stringValue(
        json['reason'],
        ApiJson.stringValue(source['reason']),
      ),
      message: ApiJson.stringValue(json['message']),
      walletCredited: ApiJson.boolValue(json['walletCredited']),
      settled: json['settled'] == true,
    );
  }
}

String _authorizationUrl(Map<String, Object?> payload) {
  final checkout = ApiJson.stringValue(payload['checkoutUrl']);
  if (checkout.isNotEmpty) {
    return checkout;
  }
  return ApiJson.stringValue(payload['authorizationUrl']);
}

class PaymentIntentRepository {
  const PaymentIntentRepository(this._client);

  final ApiClient _client;

  Future<PaymentIntentRecord> createIntent({
    required num amount,
    required String provider,
    required String purpose,
    String? currency,
    String? recipientType,
    String? recipientId,
    String? email,
    Map<String, Object?>? metadata,
  }) async {
    final code = provider.trim().toLowerCase();
    if (code != 'paystack' && code != 'korapay') {
      return PaymentIntentRecord.unavailable(
        'Only Korapay and Paystack can start a payment. No charge was made and the wallet was not credited.',
      );
    }

    try {
      final response = await _client.post(
        LifeNestApiEndpoints.paymentIntents,
        body: {
          'amount': amount,
          'provider': code,
          'purpose': purpose,
          if (currency != null && currency.trim().isNotEmpty)
            'currency': currency.trim(),
          if (recipientType != null && recipientType.trim().isNotEmpty)
            'recipientType': recipientType.trim(),
          if (recipientId != null && recipientId.trim().isNotEmpty)
            'recipientId': recipientId.trim(),
          if (email != null && email.trim().isNotEmpty) 'email': email.trim(),
          if (metadata != null) 'metadata': metadata,
        },
      );
      return PaymentIntentRecord.fromJson(ApiJson.map(response.body));
    } catch (error) {
      return PaymentIntentRecord.unavailable(
        apiFailureText(
          error,
          fallback:
              'Payment could not be started. No charge was made and the wallet was not credited.',
        ),
      );
    }
  }

  Future<PaymentIntentRecord> readStatus(String reference) async {
    final id = reference.trim();
    if (id.isEmpty) {
      return PaymentIntentRecord.unavailable(
        'Payment status needs a payment reference. It is not marked paid.',
      );
    }

    try {
      final response = await _client.get(
        LifeNestApiEndpoints.paymentTransaction(id),
        queryParameters: const {'verify': 'true'},
      );
      return PaymentIntentRecord.fromJson(ApiJson.map(response.body));
    } catch (error) {
      return PaymentIntentRecord.unavailable(
        apiFailureText(
          error,
          fallback:
              'Payment status could not be loaded. It is not marked paid and the wallet was not credited.',
        ),
      );
    }
  }
}

Future<bool> openExternalPaymentUrl(String url) async {
  final uri = Uri.tryParse(url.trim());
  if (uri == null || (uri.scheme != 'https' && uri.scheme != 'http')) {
    return false;
  }
  try {
    return await launchUrl(uri, mode: LaunchMode.externalApplication);
  } catch (_) {
    return false;
  }
}
