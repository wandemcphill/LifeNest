import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

typedef AppreciationIdempotencyKeyGenerator = String Function();

abstract class AppreciationSubmissionAdapter {
  Future<AppreciationSubmissionResult> send(
    AppreciationSubmissionRequest request,
  );
}

class DurableAppreciationAdapter implements AppreciationSubmissionAdapter {
  const DurableAppreciationAdapter({
    required this.apiClient,
    this.recipientType = 'creator',
    this.contextType = 'nestreel',
    this.contentType,
    this.contentId,
    this.contentSafety,
    this.metadata,
  });

  final ApiClient apiClient;
  final String recipientType;
  final String contextType;
  final String? contentType;
  final String? contentId;
  final Map<String, Object?>? contentSafety;
  final Map<String, Object?>? metadata;

  @override
  Future<AppreciationSubmissionResult> send(
    AppreciationSubmissionRequest request,
  ) async {
    try {
      final response = await apiClient.post(
        LifeNestApiEndpoints.tippingAppreciations,
        body: {
          'recipientId': request.recipientId,
          'recipientType': recipientType,
          'amount': request.amount,
          'currency': request.currency,
          'contextType': request.source ?? contextType,
          if (contentType != null) 'contentType': contentType,
          if (contentId != null) 'contentId': contentId,
          if (contentSafety != null) 'contentSafety': contentSafety,
          if (metadata != null) 'metadata': metadata,
          'offline': false,
          'deferred': false,
        },
        headers: {'Idempotency-Key': request.idempotencyKey},
      );

      final json = ApiJson.map(response.body);
      return AppreciationSubmissionResult.sent(
        receiptId:
            ApiJson.optionalString(json['reference']) ??
            ApiJson.optionalString(json['appreciationId']),
      );
    } on ApiRequestException catch (error) {
      final message = _errorMessage(error).toLowerCase();
      if (message.contains('insufficient wallet balance')) {
        return const AppreciationSubmissionResult.insufficientFunds();
      }
      const unprocessableEntity = 422;
      const badRequest = 400;
      const unauthorized = 401;
      const forbidden = 403;
      const conflict = 409;
      if (error.response.statusCode == unprocessableEntity ||
          error.response.statusCode == badRequest ||
          error.response.statusCode == unauthorized ||
          error.response.statusCode == forbidden ||
          error.response.statusCode == conflict) {
        return const AppreciationSubmissionResult.safetyBlocked();
      }

      rethrow;
    }
  }

  static String _errorMessage(ApiRequestException error) {
    final body = error.response.body;
    if (body is Map) {
      final message = body['message'];
      if (message is Iterable) {
        return message.join(' ');
      }
      if (message != null) {
        return message.toString();
      }
      final errorText = body['error'];
      if (errorText != null) {
        return errorText.toString();
      }
    }

    return error.response.rawBody;
  }
}

class AppreciationContentSafetySnapshot {
  const AppreciationContentSafetySnapshot({
    this.moderationState = 'approved',
    this.misinformationRisk = 0,
    this.unsafe = false,
    this.amplificationAllowed = true,
    this.source = 'mobile_content_snapshot',
  });

  final String moderationState;
  final num misinformationRisk;
  final bool unsafe;
  final bool amplificationAllowed;
  final String source;

  Map<String, Object?> toJson() {
    return {
      'moderationState': moderationState,
      'misinformationRisk': misinformationRisk,
      'unsafe': unsafe,
      'amplificationAllowed': amplificationAllowed,
      'source': source,
    };
  }
}

class AppreciationContentRef {
  const AppreciationContentRef({
    required this.contentType,
    required this.contentId,
    this.safety = const AppreciationContentSafetySnapshot(),
  });

  final String contentType;
  final String contentId;
  final AppreciationContentSafetySnapshot safety;

  DurableAppreciationAdapter adapter({
    required ApiClient apiClient,
    String recipientType = 'creator',
    String contextType = 'nestreel',
    Map<String, Object?>? metadata,
  }) {
    return DurableAppreciationAdapter(
      apiClient: apiClient,
      recipientType: recipientType,
      contextType: contextType,
      contentType: contentType,
      contentId: contentId,
      contentSafety: safety.toJson(),
      metadata: metadata,
    );
  }
}

class AppreciationSubmissionRequest {
  const AppreciationSubmissionRequest({
    required this.amount,
    required this.currency,
    required this.idempotencyKey,
    this.recipientId,
    this.source,
  });

  final int amount;
  final String currency;
  final String idempotencyKey;
  final String? recipientId;
  final String? source;
}

enum AppreciationSubmissionStatus {
  sent,
  networkFailure,
  safetyBlocked,
  insufficientFunds,
}

class AppreciationSubmissionResult {
  const AppreciationSubmissionResult._({
    required this.status,
    this.receiptId,
    this.reasonCode,
  });

  const AppreciationSubmissionResult.sent({String? receiptId})
    : this._(status: AppreciationSubmissionStatus.sent, receiptId: receiptId);

  const AppreciationSubmissionResult.networkFailure()
    : this._(status: AppreciationSubmissionStatus.networkFailure);

  const AppreciationSubmissionResult.safetyBlocked({String? reasonCode})
    : this._(
        status: AppreciationSubmissionStatus.safetyBlocked,
        reasonCode: reasonCode,
      );

  const AppreciationSubmissionResult.insufficientFunds()
    : this._(status: AppreciationSubmissionStatus.insufficientFunds);

  final AppreciationSubmissionStatus status;
  final String? receiptId;
  final String? reasonCode;
}

enum AppreciationWalletState { enoughBalance, lowBalance, emptyBalance }

enum _AppreciationAttemptState {
  idle,
  checkingPreviousAttempt,
  sending,
  sent,
  networkFailure,
  safetyBlocked,
  insufficientFunds,
}

String _formatNaira(int amount) {
  final digits = amount.toString();
  final buffer = StringBuffer();
  for (var index = 0; index < digits.length; index += 1) {
    final remaining = digits.length - index;
    buffer.write(digits[index]);
    if (remaining > 1 && remaining % 3 == 1) {
      buffer.write(',');
    }
  }
  return '\u20A6$buffer';
}

class TipSheet extends StatefulWidget {
  const TipSheet({
    super.key,
    this.adapter,
    this.availableBalanceNgn,
    this.recipientId,
    this.recipientLabel = 'this creator',
    this.source = 'nestreel',
    this.amountOptions = const <int>[500, 1000, 2500, 5000],
    this.idempotencyKeyGenerator,
  });

  final AppreciationSubmissionAdapter? adapter;
  final int? availableBalanceNgn;
  final String? recipientId;
  final String recipientLabel;
  final String source;
  final List<int> amountOptions;
  final AppreciationIdempotencyKeyGenerator? idempotencyKeyGenerator;

  @override
  State<TipSheet> createState() => _TipSheetState();
}

class _TipSheetState extends State<TipSheet> {
  late final String _idempotencyKey;
  final TextEditingController _customAmountController = TextEditingController();
  int? _selectedAmount;
  bool _usingCustomAmount = false;
  _AppreciationAttemptState _attemptState = _AppreciationAttemptState.idle;
  String? _receiptId;

  @override
  void initState() {
    super.initState();
    _idempotencyKey =
        widget.idempotencyKeyGenerator?.call() ??
        AppreciationIdempotency.createKey(source: widget.source);
  }

  @override
  void dispose() {
    _customAmountController.dispose();
    super.dispose();
  }

  AppreciationWalletState get _walletState {
    final balance = widget.availableBalanceNgn;
    if (balance == null) {
      return AppreciationWalletState.enoughBalance;
    }
    if (balance <= 0) {
      return AppreciationWalletState.emptyBalance;
    }

    final amount = _selectedAmount;
    if (amount != null && balance < amount) {
      return AppreciationWalletState.lowBalance;
    }

    final smallestAmount = widget.amountOptions.isEmpty
        ? 0
        : widget.amountOptions.reduce(min);
    if (balance < smallestAmount) {
      return AppreciationWalletState.lowBalance;
    }

    return AppreciationWalletState.enoughBalance;
  }

  bool get _isBusy =>
      _attemptState == _AppreciationAttemptState.sending ||
      _attemptState == _AppreciationAttemptState.checkingPreviousAttempt;

  bool get _canSubmit {
    return _selectedAmount != null &&
        !_isBusy &&
        _attemptState != _AppreciationAttemptState.sent &&
        widget.adapter != null &&
        _walletState == AppreciationWalletState.enoughBalance;
  }

  bool get _canRetry {
    return _selectedAmount != null &&
        !_isBusy &&
        widget.adapter != null &&
        _attemptState == _AppreciationAttemptState.networkFailure;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.fromLTRB(24, 12, 24, 24),
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      child: SafeArea(
        top: false,
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              Center(
                child: Container(
                  width: 44,
                  height: 4,
                  decoration: BoxDecoration(
                    color: const Color(0xFFD7E0DC),
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
              const SizedBox(height: 20),
              Text(
                'Appreciate',
                style: theme.textTheme.headlineSmall?.copyWith(
                  color: const Color(0xFF10201D),
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                'Send a one-time appreciation to ${widget.recipientLabel}. This does not change medical advice, visibility, or care access.',
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: const Color(0xFF4B5F58),
                ),
              ),
              const SizedBox(height: 18),
              _WalletStatePanel(
                state: _walletState,
                availableBalanceNgn: widget.availableBalanceNgn,
              ),
              const SizedBox(height: 18),
              Text(
                'Choose an amount',
                style: theme.textTheme.titleSmall?.copyWith(
                  color: const Color(0xFF10201D),
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 10,
                runSpacing: 10,
                children: [
                  for (final amount in widget.amountOptions)
                    ChoiceChip(
                      label: Text(_formatNaira(amount)),
                      selected:
                          !_usingCustomAmount && _selectedAmount == amount,
                      onSelected: (selected) {
                        if (selected) {
                          _selectPresetAmount(amount);
                        }
                      },
                    ),
                ],
              ),
              const SizedBox(height: 14),
              TextField(
                controller: _customAmountController,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: 'Custom amount',
                  prefixText: '\u20A6',
                  border: OutlineInputBorder(),
                ),
                onChanged: _selectCustomAmount,
              ),
              const SizedBox(height: 12),
              Text(
                _selectedAmount == null
                    ? 'Select an amount to continue.'
                    : 'This is a one-time appreciation.',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: const Color(0xFF5F6F69),
                ),
              ),
              const SizedBox(height: 16),
              _AttemptStatePanel(
                state: _attemptState,
                receiptId: _receiptId,
                adapterConnected: widget.adapter != null,
              ),
              const SizedBox(height: 16),
              if (_canRetry)
                OutlinedButton.icon(
                  onPressed: _retry,
                  icon: const Icon(Icons.refresh_outlined),
                  label: const Text('Retry appreciation'),
                )
              else
                FilledButton(
                  onPressed: _canSubmit ? _submit : null,
                  child: Text(_confirmLabel),
                ),
            ],
          ),
        ),
      ),
    );
  }

  String get _confirmLabel {
    final amount = _selectedAmount;
    if (_isBusy) {
      return 'Sending appreciation';
    }
    if (amount == null) {
      return 'Send appreciation';
    }
    return 'Send ${_formatNaira(amount)} appreciation';
  }

  void _selectPresetAmount(int amount) {
    setState(() {
      _selectedAmount = amount;
      _usingCustomAmount = false;
      _customAmountController.clear();
      _attemptState = _AppreciationAttemptState.idle;
      _receiptId = null;
    });
  }

  void _selectCustomAmount(String value) {
    final parsed = int.tryParse(value.replaceAll(RegExp(r'[^0-9]'), ''));
    setState(() {
      _selectedAmount = parsed == null || parsed <= 0 ? null : parsed;
      _usingCustomAmount = _selectedAmount != null;
      _attemptState = _AppreciationAttemptState.idle;
      _receiptId = null;
    });
  }

  Future<void> _retry() async {
    setState(() {
      _attemptState = _AppreciationAttemptState.checkingPreviousAttempt;
    });
    await Future<void>.delayed(Duration.zero);
    await _submit(fromRetry: true);
  }

  Future<void> _submit({bool fromRetry = false}) async {
    final adapter = widget.adapter;
    final amount = _selectedAmount;
    if (adapter == null || amount == null) {
      return;
    }
    if (!fromRetry) {
      setState(() {
        _attemptState = _AppreciationAttemptState.sending;
      });
    } else if (mounted) {
      setState(() {
        _attemptState = _AppreciationAttemptState.sending;
      });
    }

    try {
      final result = await adapter.send(
        AppreciationSubmissionRequest(
          amount: amount,
          currency: 'NGN',
          idempotencyKey: _idempotencyKey,
          recipientId: widget.recipientId,
          source: widget.source,
        ),
      );
      if (!mounted) {
        return;
      }

      setState(() {
        switch (result.status) {
          case AppreciationSubmissionStatus.sent:
            _attemptState = _AppreciationAttemptState.sent;
            _receiptId = result.receiptId;
          case AppreciationSubmissionStatus.networkFailure:
            _attemptState = _AppreciationAttemptState.networkFailure;
          case AppreciationSubmissionStatus.safetyBlocked:
            _attemptState = _AppreciationAttemptState.safetyBlocked;
          case AppreciationSubmissionStatus.insufficientFunds:
            _attemptState = _AppreciationAttemptState.insufficientFunds;
        }
      });
    } catch (_) {
      if (!mounted) {
        return;
      }

      setState(() {
        _attemptState = _AppreciationAttemptState.networkFailure;
      });
    }
  }
}

class _WalletStatePanel extends StatelessWidget {
  const _WalletStatePanel({
    required this.state,
    required this.availableBalanceNgn,
  });

  final AppreciationWalletState state;
  final int? availableBalanceNgn;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final details = switch (state) {
      AppreciationWalletState.enoughBalance => (
        icon: Icons.account_balance_wallet_outlined,
        title: 'Wallet ready',
        body: availableBalanceNgn == null
            ? 'Wallet balance will be checked before sending.'
            : 'Available balance ${_formatNaira(availableBalanceNgn!)}.',
        color: const Color(0xFF0F766E),
        background: const Color(0xFFEFF6F3),
        border: const Color(0xFFCFE7DD),
      ),
      AppreciationWalletState.lowBalance => (
        icon: Icons.info_outline,
        title: 'Wallet balance is low',
        body:
            'Choose a smaller amount or add funds before sending appreciation.',
        color: const Color(0xFF92400E),
        background: const Color(0xFFFFFBEB),
        border: const Color(0xFFFDE68A),
      ),
      AppreciationWalletState.emptyBalance => (
        icon: Icons.account_balance_wallet_outlined,
        title: 'Wallet balance is empty',
        body: 'Add funds before sending appreciation.',
        color: const Color(0xFF92400E),
        background: const Color(0xFFFFFBEB),
        border: const Color(0xFFFDE68A),
      ),
    };

    return Semantics(
      container: true,
      label: '${details.title}. ${details.body}',
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: details.background,
          border: Border.all(color: details.border),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(details.icon, color: details.color, size: 20),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      details.title,
                      style: theme.textTheme.titleSmall?.copyWith(
                        color: const Color(0xFF10201D),
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      details.body,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: const Color(0xFF4B5F58),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _AttemptStatePanel extends StatelessWidget {
  const _AttemptStatePanel({
    required this.state,
    required this.receiptId,
    required this.adapterConnected,
  });

  final _AppreciationAttemptState state;
  final String? receiptId;
  final bool adapterConnected;

  @override
  Widget build(BuildContext context) {
    final message = _message;
    if (message == null) {
      return const SizedBox.shrink();
    }

    final theme = Theme.of(context);
    final positive = state == _AppreciationAttemptState.sent;
    final waiting =
        state == _AppreciationAttemptState.sending ||
        state == _AppreciationAttemptState.checkingPreviousAttempt;
    final color = positive
        ? const Color(0xFF0F766E)
        : waiting
        ? const Color(0xFF0369A1)
        : const Color(0xFF92400E);
    final background = positive
        ? const Color(0xFFEFF6F3)
        : waiting
        ? const Color(0xFFEFF6FF)
        : const Color(0xFFFFFBEB);
    final border = positive
        ? const Color(0xFFCFE7DD)
        : waiting
        ? const Color(0xFFBFDBFE)
        : const Color(0xFFFDE68A);

    return Semantics(
      container: true,
      liveRegion: true,
      label: message,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: background,
          border: Border.all(color: border),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(_icon, color: color, size: 20),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  message,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: const Color(0xFF31463F),
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  IconData get _icon {
    return switch (state) {
      _AppreciationAttemptState.sent => Icons.check_circle_outline,
      _AppreciationAttemptState.sending ||
      _AppreciationAttemptState.checkingPreviousAttempt => Icons.sync_outlined,
      _ => Icons.info_outline,
    };
  }

  String? get _message {
    if (!adapterConnected && state == _AppreciationAttemptState.idle) {
      return 'Appreciation is not connected yet.';
    }

    return switch (state) {
      _AppreciationAttemptState.idle => null,
      _AppreciationAttemptState.checkingPreviousAttempt =>
        'Checking the previous attempt before retrying.',
      _AppreciationAttemptState.sending => 'Sending your appreciation.',
      _AppreciationAttemptState.sent =>
        receiptId == null || receiptId!.isEmpty
            ? 'Appreciation sent. Your receipt is available in wallet activity.'
            : 'Appreciation sent. Receipt reference $receiptId.',
      _AppreciationAttemptState.networkFailure =>
        "We couldn't send this appreciation because the connection dropped. Your wallet has not been charged.",
      _AppreciationAttemptState.safetyBlocked =>
        "Appreciation isn't available right now.",
      _AppreciationAttemptState.insufficientFunds =>
        'Your wallet balance is not enough for this appreciation. Your wallet has not been charged.',
    };
  }
}

class AppreciationIdempotency {
  static final Random _random = Random.secure();

  static String createKey({required String source}) {
    final bytes = List<int>.generate(16, (_) => _random.nextInt(256));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    final hex = bytes
        .map((byte) => byte.toRadixString(16).padLeft(2, '0'))
        .join();
    return [
      hex.substring(0, 8),
      hex.substring(8, 12),
      hex.substring(12, 16),
      hex.substring(16, 20),
      hex.substring(20),
    ].join('-');
  }

  const AppreciationIdempotency._();
}
