import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/config/lifenest_ui_config.dart';
import '../../../core/widgets/lifenest_primitives.dart';
import '../../auth/ui/security_pin_prompt.dart';
import '../data/payment_intent_repository.dart';
import '../data/wallet_repository.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

/// A wallet credit is allowed only after Nest reports the intent paid and
/// records the customer credit. An initialized or unavailable intent is not enough.
bool walletAddMoneyMayCreditOrSettle({
  required String paymentStatus,
  required bool walletCredited,
}) {
  return paymentStatus == 'paid' && walletCredited;
}

class WalletOverviewScreen extends StatefulWidget {
  const WalletOverviewScreen({
    super.key,
    this.walletRepository,
    this.accountId,
  });

  final WalletRepository? walletRepository;
  final String? accountId;

  @override
  State<WalletOverviewScreen> createState() => _WalletOverviewScreenState();
}

class _WalletOverviewScreenState extends State<WalletOverviewScreen> {
  late Future<_WalletBoard> _board = _load();

  Future<_WalletBoard> _load() async {
    final repository = widget.walletRepository;
    final accountId = widget.accountId?.trim() ?? '';
    if (repository == null || accountId.isEmpty) {
      return const _WalletBoard(
        error: 'Wallet opens after an account id is present.',
      );
    }

    try {
      final wallet = await repository.getWallet(accountId);
      final ledger = await repository.getLedger(accountId);
      return _WalletBoard(wallet: wallet, ledger: ledger);
    } catch (_) {
      return const _WalletBoard(error: 'Wallet could not be loaded.');
    }
  }

  void _open(String route) {
    Navigator.of(context).pushNamed(route);
  }

  @override
  Widget build(BuildContext context) {
    return _WalletScaffold(
      child: FutureBuilder<_WalletBoard>(
        future: _board,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }

          final board = snapshot.data!;
          final wallet = board.wallet;
          final ledger = board.ledger;
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
            children: [
              const LifeNestPageHeader(
                title: 'Wallet',
                line: 'Available balance, pending funds, and recent ledger lines.',
              ),
              const SizedBox(height: 16),
              if (board.error != null)
                LifeNestStatusMessage(
                  title: 'Wallet unavailable',
                  body: board.error!,
                )
              else if (wallet != null) ...[
                Wrap(
                  spacing: 12,
                  runSpacing: 12,
                  children: [
                    LifeNestMetric(
                      label: 'Available',
                      value: _money(wallet.availableBalance, wallet.currency),
                    ),
                    LifeNestMetric(
                      label: 'Pending',
                      value: _money(wallet.pendingBalance, wallet.currency),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                LifeNestSection(
                  title: 'Recent activity',
                  child: ledger.isEmpty
                      ? const LifeNestStatusMessage(
                          title: 'No wallet activity yet',
                          body: 'Credits and debits will appear here.',
                        )
                      : Column(
                          children: [
                            for (final entry in ledger.take(4))
                              LifeNestRecordCard(
                                title: _money(entry.amount, entry.currency),
                                detail: '${entry.direction} · ${entry.reason}',
                                onTap: entry.id.trim().isEmpty
                                    ? null
                                    : () => _open(
                                        '/wallet/transactions/${Uri.encodeComponent(entry.id)}',
                                      ),
                              ),
                          ],
                        ),
                ),
              ],
              LifeNestSection(
                title: 'Wallet routes',
                child: Column(
                  children: [
                    LifeNestRecordCard(
                      title: 'Add money',
                      detail:
                          'Starts a payment intent. The wallet is credited only after Nest reports it paid.',
                      onTap: () => _open('/wallet/add-money'),
                    ),
                    LifeNestRecordCard(
                      title: 'Payment providers',
                      detail:
                          'Choose Korapay or Paystack. Choosing one does not pay.',
                      onTap: () => _open('/wallet/payments/providers'),
                    ),
                    LifeNestRecordCard(
                      title: 'Appreciation history',
                      detail: 'Ledger lines recorded as tips or appreciation.',
                      onTap: () => _open('/wallet/tips'),
                    ),
                    LifeNestRecordCard(
                      title: 'Payouts',
                      detail: 'Open payout readiness and request.',
                      onTap: () => _open('/wallet/payouts'),
                    ),
                  ],
                ),
              ),
              WalletWithdrawalSection(
                repository: widget.walletRepository,
                accountId: widget.accountId,
              ),
            ],
          );
        },
      ),
    );
  }
}

class WalletWithdrawalSection extends StatefulWidget {
  const WalletWithdrawalSection({super.key, this.repository, this.accountId});

  final WalletRepository? repository;
  final String? accountId;

  @override
  State<WalletWithdrawalSection> createState() => _WalletWithdrawalSectionState();
}

class _WalletWithdrawalSectionState extends State<WalletWithdrawalSection> {
  final _amount = TextEditingController();
  final _bankCode = TextEditingController();
  final _accountNumber = TextEditingController();
  final _accountName = TextEditingController();
  String _provider = '';
  bool _submitting = false;
  String? _message;

  @override
  void dispose() {
    _amount.dispose();
    _bankCode.dispose();
    _accountNumber.dispose();
    _accountName.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final repository = widget.repository;
    final accountId = widget.accountId?.trim() ?? '';
    final amount = num.tryParse(_amount.text.trim());
    if (repository == null || accountId.isEmpty) {
      setState(() => _message = 'Withdrawal needs a connected wallet and account.');
      return;
    }
    if (amount == null || amount <= 0) {
      setState(() => _message = 'Enter an amount greater than zero.');
      return;
    }
    if (_provider.isNotEmpty &&
        (_bankCode.text.trim().isEmpty ||
            _accountNumber.text.trim().isEmpty ||
            _accountName.text.trim().isEmpty)) {
      setState(() => _message = 'A provider transfer needs bank code, account number, and account name.');
      return;
    }
    final pin = await askSecurityPin(
      context,
      purpose: 'Enter your 4-digit security PIN to withdraw from this wallet.',
    );
    if (!mounted || pin == null) {
      return;
    }
    setState(() {
      _submitting = true;
      _message = null;
    });
    try {
      final result = await repository.withdraw(
        accountId,
        amount: amount,
        idempotencyKey: 'withdraw-$accountId-${DateTime.now().toUtc().microsecondsSinceEpoch}',
        pin: pin,
        provider: _provider.isEmpty ? null : _provider,
        bankCode: _bankCode.text,
        accountNumber: _accountNumber.text,
        accountName: _accountName.text,
      );
      if (!mounted) return;
      final balance = result.availableBalance == null
          ? 'No balance was returned.'
          : 'Returned balance ${result.availableBalance}.';
      setState(() {
        _message = result.success
            ? 'Withdrawal ${result.status}. $balance'
            : 'Withdrawal was not completed (${result.status}). $balance';
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _message = 'Withdrawal was not sent. $error');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return LifeNestSection(
      title: 'Withdraw',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text(
            'Moves a recorded wallet amount. A Paystack or Korapay transfer is sent only when that provider is configured.',
            style: TextStyle(color: _ink, fontSize: 13),
          ),
          const SizedBox(height: 8),
          TextField(
            key: const ValueKey('wallet-withdraw-amount'),
            controller: _amount,
            keyboardType: TextInputType.number,
            decoration: const InputDecoration(labelText: 'Amount'),
          ),
          DropdownButtonFormField<String>(
            initialValue: _provider,
            decoration: const InputDecoration(labelText: 'Provider transfer'),
            items: const [
              DropdownMenuItem(value: '', child: Text('Ledger only')),
              DropdownMenuItem(value: 'paystack', child: Text('Paystack')),
              DropdownMenuItem(value: 'korapay', child: Text('Korapay')),
            ],
            onChanged: _submitting ? null : (value) => setState(() => _provider = value ?? ''),
          ),
          TextField(
            controller: _bankCode,
            decoration: const InputDecoration(labelText: 'Bank code'),
          ),
          TextField(
            controller: _accountNumber,
            decoration: const InputDecoration(labelText: 'Account number'),
          ),
          TextField(
            controller: _accountName,
            decoration: const InputDecoration(labelText: 'Account name'),
          ),
          const SizedBox(height: 8),
          FilledButton(
            key: const ValueKey('wallet-withdraw-submit'),
            onPressed: _submitting ? null : _submit,
            child: Text(_submitting ? 'Withdrawing...' : 'Withdraw'),
          ),
          if (_message != null) ...[
            const SizedBox(height: 8),
            Text(_message!, key: const ValueKey('wallet-withdraw-message')),
          ],
        ],
      ),
    );
  }
}

class AddMoneyScreen extends StatefulWidget {
  const AddMoneyScreen({
    super.key,
    this.walletRepository,
    this.payments,
    this.accountId,
    this.providerCode,
  });

  final WalletRepository? walletRepository;
  final PaymentIntentRepository? payments;
  final String? accountId;
  final String? providerCode;

  @override
  State<AddMoneyScreen> createState() => _AddMoneyScreenState();
}

class _AddMoneyScreenState extends State<AddMoneyScreen> {
  final TextEditingController _amount = TextEditingController();
  late String? _providerCode = _normalized(widget.providerCode);
  bool _submitting = false;
  String? _reference;
  String? _authorizationUrl;
  String? _outcomeTitle;
  String? _outcome;

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_submitting) {
      return;
    }

    final amount = num.tryParse(_amount.text.trim());
    if (amount == null || amount <= 0) {
      setState(() {
        _outcomeTitle = 'Amount needed';
        _outcome = 'Enter an amount greater than zero.';
      });
      return;
    }

    final payments = widget.payments;
    final provider = _providerCode;
    final accountId = widget.accountId?.trim() ?? '';
    if (payments == null ||
        provider == null ||
        _providerLabel(provider) == null ||
        accountId.isEmpty) {
      setState(() {
        _outcomeTitle = 'Payment unavailable';
        _outcome =
            'Korapay and Paystack have not collected this amount. No wallet credit or settlement was recorded.';
      });
      return;
    }

    setState(() {
      _submitting = true;
      _outcomeTitle = null;
      _outcome = null;
    });

    final intent = await payments.createIntent(
      amount: amount,
      provider: provider,
      purpose: 'wallet_topup',
      currency: 'NGN',
      recipientType: 'customer',
      recipientId: accountId,
      metadata: {
        'accountId': accountId,
        'purpose': 'wallet_topup',
      },
    );
    if (!mounted) {
      return;
    }
    _applyIntent(intent);
    setState(() {
      _submitting = false;
    });
  }

  Future<void> _refreshStatus() async {
    final payments = widget.payments;
    final reference = _reference?.trim() ?? '';
    if (payments == null || reference.isEmpty || _submitting) {
      return;
    }

    setState(() {
      _submitting = true;
    });
    final intent = await payments.readStatus(reference);
    if (!mounted) {
      return;
    }
    _applyIntent(intent);
    setState(() {
      _submitting = false;
    });
  }

  void _applyIntent(PaymentIntentRecord intent) {
    final reference = intent.reference.trim();
    if (reference.isNotEmpty) {
      _reference = reference;
    }
    final checkoutUrl = intent.authorizationUrl.trim();
    _authorizationUrl = checkoutUrl.isEmpty ? null : checkoutUrl;
    final credited = walletAddMoneyMayCreditOrSettle(
      paymentStatus: intent.status,
      walletCredited: intent.walletCredited,
    );
    if (intent.isUnavailable || intent.status.isEmpty) {
      _outcomeTitle = 'Payment unavailable';
      _outcome = intent.message.trim().isEmpty
          ? 'Korapay and Paystack have not collected this amount. No wallet credit or settlement was recorded.'
          : intent.message;
      return;
    }
    if (credited) {
      _outcomeTitle = 'Wallet credit recorded';
      _outcome =
          'Nest reported this payment as paid and recorded the wallet credit.';
      return;
    }
    if (intent.isPaid) {
      _outcomeTitle = 'Payment paid';
      _outcome =
          'Nest reported this payment as paid. A wallet credit was not on the response, so this screen did not add one.';
      return;
    }
    _outcomeTitle = 'Payment not completed';
    _outcome =
        'Payment status is ${intent.status}. No wallet credit or settlement was recorded.';
  }

  Future<void> _openCheckout() async {
    final url = _authorizationUrl?.trim() ?? '';
    final opened = url.isEmpty ? false : await openExternalPaymentUrl(url);
    if (!mounted) {
      return;
    }
    setState(() {
      _outcomeTitle = opened ? 'Payment not completed' : 'Payment unavailable';
      _outcome = opened
          ? 'The checkout page was opened. The wallet is credited only after Nest reports this payment as paid.'
          : 'The checkout link could not be opened. No wallet credit or settlement was recorded.';
    });
  }

  @override
  Widget build(BuildContext context) {
    final selected = _providerLabel(_providerCode);
    return _WalletScaffold(
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
        children: [
          const LifeNestPageHeader(
            title: 'Add money',
            line:
                'Starts a Korapay or Paystack intent. The wallet is credited only after Nest reports the payment as paid.',
          ),
          if (widget.payments == null) ...[
            const SizedBox(height: 16),
            const LifeNestStatusMessage(
              title: 'Payment unavailable',
              body:
                  'No payment service is connected. Continuing does not add money.',
            ),
          ],
          const SizedBox(height: 16),
          LifeNestSection(
            title: 'Providers',
            child: Column(
              children: [
                for (final provider in LifeNestUiConfig.paymentProviders)
                  LifeNestRecordCard(
                    key: ValueKey('add-money-provider-${provider.code}'),
                    kicker: selected == provider.label ? 'Selected' : null,
                    title: provider.label,
                    detail: 'Selecting it does not collect funds by itself.',
                    onTap: () {
                      setState(() {
                        _providerCode = provider.code;
                      });
                    },
                  ),
                if (_providerCode != null && selected == null)
                  const LifeNestRecordCard(
                    title: 'Unrecognized provider',
                    detail:
                        'Only Korapay and Paystack labels are offered. Nothing was charged.',
                  ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          TextField(
            key: const ValueKey('add-money-amount'),
            controller: _amount,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            style: const TextStyle(color: _ink),
            decoration: const InputDecoration(
              labelText: 'Amount',
              border: OutlineInputBorder(),
            ),
          ),
          if (_outcome != null && _outcomeTitle != null) ...[
            const SizedBox(height: 12),
            LifeNestStatusMessage(title: _outcomeTitle!, body: _outcome!),
          ],
          const SizedBox(height: 16),
          LifeNestButton(
            key: const ValueKey('add-money-continue'),
            label: _submitting ? 'Checking…' : 'Continue',
            icon: Icons.payments_outlined,
            onPressed: _submitting ? null : _submit,
          ),
          if ((_reference ?? '').isNotEmpty) ...[
            const SizedBox(height: 8),
            LifeNestButton(
              key: const ValueKey('add-money-status'),
              label: 'Check payment status',
              tone: LifeNestButtonTone.quiet,
              icon: Icons.refresh_rounded,
              onPressed: _submitting ? null : _refreshStatus,
            ),
          ],
          if ((_authorizationUrl ?? '').isNotEmpty) ...[
            const SizedBox(height: 8),
            LifeNestButton(
              key: const ValueKey('add-money-checkout'),
              label: 'Open checkout',
              tone: LifeNestButtonTone.quiet,
              icon: Icons.open_in_new,
              onPressed: _submitting ? null : _openCheckout,
            ),
          ],
        ],
      ),
    );
  }
}

class PaymentProvidersScreen extends StatelessWidget {
  const PaymentProvidersScreen({super.key});

  void _choose(BuildContext context, LifeNestPaymentProvider provider) {
    Navigator.of(context).pushNamed(
      '/wallet/add-money?provider=${provider.code}',
    );
  }

  @override
  Widget build(BuildContext context) {
    return _WalletScaffold(
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
        children: [
          const LifeNestPageHeader(
            title: 'Payment providers',
            line:
                'Choose Korapay or Paystack, then continue to a payment intent. A choice is not a successful payment.',
          ),
          const SizedBox(height: 16),
          const LifeNestStatusMessage(
            title: 'Payment not completed',
            body:
                'Opening add money does not charge a card or credit the wallet.',
          ),
          const SizedBox(height: 16),
          for (final provider in LifeNestUiConfig.paymentProviders)
            LifeNestRecordCard(
              key: ValueKey('payment-provider-${provider.code}'),
              title: provider.label,
              detail:
                  'Open add money with this provider. No success is recorded until Nest reports the payment as paid.',
              onTap: () => _choose(context, provider),
            ),
        ],
      ),
    );
  }
}

class PaymentStatusScreen extends StatefulWidget {
  const PaymentStatusScreen({
    super.key,
    required this.paymentId,
    this.walletRepository,
    this.payments,
    this.accountId,
  });

  final String paymentId;
  final WalletRepository? walletRepository;
  final PaymentIntentRepository? payments;
  final String? accountId;

  @override
  State<PaymentStatusScreen> createState() => _PaymentStatusScreenState();
}

class _PaymentStatusScreenState extends State<PaymentStatusScreen> {
  late Future<_PaymentLookup> _lookup = _load();

  Future<_PaymentLookup> _load() async {
    final paymentId = widget.paymentId.trim();
    if (paymentId.isEmpty) {
      return const _PaymentLookup(
        error: 'Payment status opens with a payment id.',
      );
    }

    final payments = widget.payments;
    if (payments != null) {
      final intent = await payments.readStatus(paymentId);
      if (intent.isUnavailable && !intent.isPaid) {
        return _PaymentLookup(
          paymentId: paymentId,
          error: intent.message.trim().isEmpty
              ? 'Payment status could not be loaded. It is not marked successful.'
              : intent.message,
        );
      }
      return _PaymentLookup(paymentId: paymentId, intent: intent);
    }

    final repository = widget.walletRepository;
    final accountId = widget.accountId?.trim() ?? '';
    if (repository == null || accountId.isEmpty) {
      return _PaymentLookup(
        paymentId: paymentId,
        error:
            'Payment status is unavailable until the account ledger can be read. This payment is not marked successful.',
      );
    }

    try {
      final ledger = await repository.getLedger(accountId);
      for (final entry in ledger) {
        if (_entryMatchesId(entry, paymentId)) {
          return _PaymentLookup(paymentId: paymentId, entry: entry);
        }
      }
      return _PaymentLookup(
        paymentId: paymentId,
        error:
            'This payment id is not on the wallet ledger. It is not marked successful.',
      );
    } catch (_) {
      return _PaymentLookup(
        paymentId: paymentId,
        error:
            'Payment status could not be loaded. It is not marked successful.',
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return _WalletScaffold(
      child: FutureBuilder<_PaymentLookup>(
        future: _lookup,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }

          final lookup = snapshot.data!;
          final entry = lookup.entry;
          final intent = lookup.intent;
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
            children: [
              LifeNestPageHeader(
                title: 'Payment status',
                line: lookup.paymentId?.isNotEmpty == true
                    ? lookup.paymentId
                    : 'No payment id',
              ),
              const SizedBox(height: 16),
              if (lookup.error != null)
                LifeNestStatusMessage(
                  title: 'Payment unavailable',
                  body: lookup.error!,
                )
              else if (intent != null) ...[
                LifeNestStatusMessage(
                  title: walletAddMoneyMayCreditOrSettle(
                    paymentStatus: intent.status,
                    walletCredited: intent.walletCredited,
                  )
                      ? 'Wallet credit recorded'
                      : intent.isPaid
                      ? 'Payment paid'
                      : 'Payment not completed',
                  body: walletAddMoneyMayCreditOrSettle(
                    paymentStatus: intent.status,
                    walletCredited: intent.walletCredited,
                  )
                      ? 'Nest reported this payment as paid and recorded the wallet credit.'
                      : intent.isPaid
                      ? 'Nest reported this payment as paid. A wallet credit was not on the response, so this screen did not add one.'
                      : 'Status is ${intent.status}. It is not marked successful.',
                ),
              ] else if (entry != null) ...[
                const LifeNestStatusMessage(
                  title: 'Ledger match',
                  body:
                      'This is a wallet ledger line that matches the payment id. It is not a new provider confirmation.',
                ),
                const SizedBox(height: 12),
                LifeNestRecordCard(
                  title: _money(entry.amount, entry.currency),
                  detail:
                      '${entry.direction} · ${entry.reason} · ${entry.reference}',
                ),
              ],
              const SizedBox(height: 12),
              LifeNestButton(
                label: 'Reload status',
                tone: LifeNestButtonTone.quiet,
                icon: Icons.refresh_rounded,
                onPressed: () {
                  setState(() {
                    _lookup = _load();
                  });
                },
              ),
            ],
          );
        },
      ),
    );
  }
}

class TransactionDetailScreen extends StatefulWidget {
  const TransactionDetailScreen({
    super.key,
    required this.transactionId,
    this.walletRepository,
    this.accountId,
  });

  final String transactionId;
  final WalletRepository? walletRepository;
  final String? accountId;

  @override
  State<TransactionDetailScreen> createState() =>
      _TransactionDetailScreenState();
}

class _TransactionDetailScreenState extends State<TransactionDetailScreen> {
  late Future<_LedgerLookup> _lookup = _load();

  Future<_LedgerLookup> _load() async {
    final transactionId = widget.transactionId.trim();
    if (transactionId.isEmpty) {
      return const _LedgerLookup(
        error: 'Transaction detail opens with a transaction id.',
      );
    }

    final repository = widget.walletRepository;
    final accountId = widget.accountId?.trim() ?? '';
    if (repository == null || accountId.isEmpty) {
      return const _LedgerLookup(
        error: 'Transaction detail opens after an account id is present.',
      );
    }

    try {
      final ledger = await repository.getLedger(accountId);
      for (final entry in ledger) {
        if (entry.id == transactionId || entry.reference == transactionId) {
          return _LedgerLookup(entry: entry);
        }
      }
      return const _LedgerLookup(
        error: 'That transaction is not on the wallet ledger.',
      );
    } catch (_) {
      return const _LedgerLookup(error: 'Transaction detail could not be loaded.');
    }
  }

  @override
  Widget build(BuildContext context) {
    return _WalletScaffold(
      child: FutureBuilder<_LedgerLookup>(
        future: _lookup,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }

          final lookup = snapshot.data!;
          final entry = lookup.entry;
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
            children: [
              LifeNestPageHeader(
                title: 'Transaction',
                line: widget.transactionId.trim().isEmpty
                    ? 'No transaction id'
                    : widget.transactionId.trim(),
              ),
              const SizedBox(height: 16),
              if (lookup.error != null)
                LifeNestStatusMessage(
                  title: 'Transaction unavailable',
                  body: lookup.error!,
                )
              else if (entry != null) ...[
                LifeNestRecordCard(
                  title: _money(entry.amount, entry.currency),
                  detail: '${entry.direction} · balance after ${entry.balanceAfter}',
                ),
                LifeNestRecordCard(
                  title: entry.reason.isEmpty ? 'No reason recorded' : entry.reason,
                  detail: entry.reference.isEmpty
                      ? 'No reference recorded'
                      : entry.reference,
                ),
                LifeNestRecordCard(
                  title: 'Recorded',
                  detail: entry.createdAt.isEmpty
                      ? 'No timestamp recorded'
                      : entry.createdAt,
                ),
              ],
            ],
          );
        },
      ),
    );
  }
}

class TipsHistoryScreen extends StatefulWidget {
  const TipsHistoryScreen({
    super.key,
    this.walletRepository,
    this.accountId,
  });

  final WalletRepository? walletRepository;
  final String? accountId;

  @override
  State<TipsHistoryScreen> createState() => _TipsHistoryScreenState();
}

class _TipsHistoryScreenState extends State<TipsHistoryScreen> {
  late Future<_TipsBoard> _board = _load();

  Future<_TipsBoard> _load() async {
    final repository = widget.walletRepository;
    final accountId = widget.accountId?.trim() ?? '';
    if (repository == null || accountId.isEmpty) {
      return const _TipsBoard(
        error: 'Appreciation history opens after an account id is present.',
      );
    }

    try {
      final ledger = await repository.getLedger(accountId);
      final tips = ledger.where(ledgerEntryIsAppreciation).toList(growable: false);
      return _TipsBoard(entries: tips);
    } catch (_) {
      return const _TipsBoard(error: 'Appreciation history could not be loaded.');
    }
  }

  @override
  Widget build(BuildContext context) {
    return _WalletScaffold(
      child: FutureBuilder<_TipsBoard>(
        future: _board,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }

          final board = snapshot.data!;
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
            children: [
              const LifeNestPageHeader(
                title: 'Appreciation history',
                line: 'Tip and appreciation lines from the wallet ledger.',
              ),
              const SizedBox(height: 16),
              if (board.error != null)
                LifeNestStatusMessage(
                  title: 'Appreciation history unavailable',
                  body: board.error!,
                )
              else if (board.entries.isEmpty)
                const LifeNestStatusMessage(
                  title: 'No appreciation history yet',
                  body: 'Tip and appreciation ledger lines will appear here.',
                )
              else
                for (final entry in board.entries)
                  LifeNestRecordCard(
                    title: _money(entry.amount, entry.currency),
                    detail: '${entry.direction} · ${entry.reason}',
                    onTap: entry.id.trim().isEmpty
                        ? null
                        : () => Navigator.of(context).pushNamed(
                            '/wallet/transactions/${Uri.encodeComponent(entry.id)}',
                          ),
                  ),
            ],
          );
        },
      ),
    );
  }
}

class PayoutReviewStatusScreen extends StatefulWidget {
  const PayoutReviewStatusScreen({
    super.key,
    required this.payoutId,
    this.walletRepository,
  });

  final String payoutId;
  final WalletRepository? walletRepository;

  @override
  State<PayoutReviewStatusScreen> createState() =>
      _PayoutReviewStatusScreenState();
}

class _PayoutReviewStatusScreenState extends State<PayoutReviewStatusScreen> {
  late Future<_PayoutLookup> _lookup = _load();

  Future<_PayoutLookup> _load() async {
    final payoutId = widget.payoutId.trim();
    if (payoutId.isEmpty) {
      return const _PayoutLookup(error: 'Payout review opens with a payout id.');
    }

    final repository = widget.walletRepository;
    if (repository == null) {
      return const _PayoutLookup(
        error: 'Payout review has no wallet repository.',
      );
    }

    try {
      final payout = await repository.getPayout(payoutId);
      if (payout == null || payout.id.trim().isEmpty) {
        return const _PayoutLookup(
          error:
              'This payout was not found. Review status is not marked approved.',
        );
      }
      return _PayoutLookup(payout: payout);
    } catch (_) {
      return const _PayoutLookup(
        error: 'Payout review could not be loaded. It is not marked approved.',
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return _WalletScaffold(
      child: FutureBuilder<_PayoutLookup>(
        future: _lookup,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }

          final lookup = snapshot.data!;
          final payout = lookup.payout;
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
            children: [
              LifeNestPageHeader(
                title: 'Payout review',
                line: widget.payoutId.trim().isEmpty
                    ? 'No payout id'
                    : widget.payoutId.trim(),
              ),
              const SizedBox(height: 16),
              if (lookup.error != null)
                LifeNestStatusMessage(
                  title: 'Payout review unavailable',
                  body: lookup.error!,
                )
              else if (payout != null) ...[
                LifeNestRecordCard(
                  title: payout.status.isEmpty ? 'No status recorded' : payout.status,
                  detail: _money(payout.amount, payout.currency),
                ),
                LifeNestRecordCard(
                  title: 'Reference',
                  detail: payout.reference.isEmpty
                      ? 'No reference recorded'
                      : payout.reference,
                ),
                LifeNestRecordCard(
                  title: 'Provider',
                  detail: _providerDetail(payout),
                ),
                LifeNestSection(
                  title: 'Review history',
                  child: payout.history.isEmpty
                      ? const LifeNestStatusMessage(
                          title: 'No review history',
                          body: 'This payout has no recorded review steps.',
                        )
                      : Column(
                          children: [
                            for (final event in payout.history)
                              LifeNestRecordCard(
                                title: event.status.isEmpty
                                    ? 'No status recorded'
                                    : event.status,
                                detail: _historyDetail(event),
                              ),
                          ],
                        ),
                ),
              ],
              const SizedBox(height: 12),
              LifeNestButton(
                label: 'Back to payouts',
                tone: LifeNestButtonTone.quiet,
                icon: Icons.arrow_back_rounded,
                onPressed: () => Navigator.of(context).pushNamed('/wallet/payouts'),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _WalletScaffold extends StatelessWidget {
  const _WalletScaffold({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: child,
      ),
    );
  }
}

class _WalletBoard {
  const _WalletBoard({this.wallet, this.ledger = const [], this.error});

  final WalletBalance? wallet;
  final List<WalletLedgerEntry> ledger;
  final String? error;
}

class _PaymentLookup {
  const _PaymentLookup({this.paymentId, this.entry, this.intent, this.error});

  final String? paymentId;
  final WalletLedgerEntry? entry;
  final PaymentIntentRecord? intent;
  final String? error;
}

class _LedgerLookup {
  const _LedgerLookup({this.entry, this.error});

  final WalletLedgerEntry? entry;
  final String? error;
}

class _TipsBoard {
  const _TipsBoard({this.entries = const [], this.error});

  final List<WalletLedgerEntry> entries;
  final String? error;
}

class _PayoutLookup {
  const _PayoutLookup({this.payout, this.error});

  final WalletPayout? payout;
  final String? error;
}

bool ledgerEntryIsAppreciation(WalletLedgerEntry entry) {
  final reason = entry.reason.trim().toLowerCase();
  if (reason == 'tip' ||
      reason == 'tips' ||
      reason == 'appreciation' ||
      reason.contains('appreciation') ||
      reason.startsWith('tip') ||
      reason.contains('_tip')) {
    return true;
  }

  final purpose = entry.metadata?['purpose'];
  if (purpose is String) {
    final value = purpose.trim().toLowerCase();
    if (value == 'tip' || value == 'appreciation' || value.contains('appreciation')) {
      return true;
    }
  }

  return false;
}

bool _entryMatchesId(WalletLedgerEntry entry, String id) {
  if (entry.id == id || entry.reference == id) {
    return true;
  }

  final metadata = entry.metadata;
  if (metadata == null) {
    return false;
  }

  for (final key in const [
    'paymentId',
    'paymentReference',
    'providerReference',
    'reference',
  ]) {
    final value = metadata[key];
    if (value is String && value.trim() == id) {
      return true;
    }
  }

  return false;
}

String _money(num amount, String currency) {
  final label = currency.trim().isEmpty ? 'NGN' : currency.trim();
  return '$amount $label';
}

String? _normalized(String? code) {
  final trimmed = code?.trim().toLowerCase() ?? '';
  return trimmed.isEmpty ? null : trimmed;
}

String? _providerLabel(String? code) {
  if (code == null) {
    return null;
  }
  for (final provider in LifeNestUiConfig.paymentProviders) {
    if (provider.code == code) {
      return provider.label;
    }
  }
  return null;
}

String _providerDetail(WalletPayout payout) {
  final code = payout.provider?.trim() ?? '';
  if (code.isEmpty) {
    return 'No payout provider is recorded.';
  }
  final label = _providerLabel(code.toLowerCase()) ?? code;
  final reference = payout.providerReference?.trim() ?? '';
  if (reference.isEmpty) {
    return label;
  }
  return '$label · $reference';
}

String _historyDetail(WalletPayoutHistoryEntry event) {
  final parts = <String>[
    if (event.at.trim().isNotEmpty) event.at.trim(),
    if (event.failureReason?.trim().isNotEmpty == true) event.failureReason!.trim(),
    if (event.providerReference?.trim().isNotEmpty == true)
      event.providerReference!.trim(),
  ];
  if (parts.isEmpty) {
    return 'No extra review detail recorded.';
  }
  return parts.join(' · ');
}
