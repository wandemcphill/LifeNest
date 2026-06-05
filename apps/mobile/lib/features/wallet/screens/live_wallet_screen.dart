import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';

import '../../../core/api/payment_repository.dart';
import '../../../core/network/api_client.dart';
import '../data/wallet_repository.dart';
import '../widgets/balance_card.dart';

class LiveWalletScreen extends StatefulWidget {
  const LiveWalletScreen({
    super.key,
    required this.walletRepository,
    required this.paymentRepository,
    required this.accountId,
    this.accountType = WalletAccountTypes.customer,
  });

  final WalletRepository walletRepository;
  final PaymentRepository paymentRepository;
  final String accountId;
  final String accountType;

  @override
  State<LiveWalletScreen> createState() => _LiveWalletScreenState();
}

class _LiveWalletScreenState extends State<LiveWalletScreen> {
  final _amount = TextEditingController();
  String _provider = PaymentProviderChoice.paystack;
  WalletBalance? _wallet;
  List<WalletLedgerEntry> _ledger = const [];
  PaymentIntentResult? _intent;
  PaymentTransactionStatus? _status;
  bool _loading = true;
  bool _starting = false;
  String? _error;
  Timer? _poller;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _poller?.cancel();
    _amount.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final wallet = await widget.walletRepository.getWallet(
        widget.accountId,
        accountType: widget.accountType,
      );
      final ledger = await widget.walletRepository.getLedger(widget.accountId);
      if (!mounted) return;
      setState(() {
        _wallet = wallet;
        _ledger = ledger.isEmpty ? wallet.ledger : ledger;
        _loading = false;
      });
    } on SocketException {
      _fail('Wallet is offline. Check your connection.');
    } on ApiRequestException catch (error) {
      _fail('Wallet failed with status ${error.response.statusCode}.');
    } catch (_) {
      _fail('Wallet could not be loaded right now.');
    }
  }

  void _fail(String message) {
    if (!mounted) return;
    setState(() {
      _loading = false;
      _starting = false;
      _error = message;
    });
  }

  Future<void> _startTopUp() async {
    final amount = double.tryParse(_amount.text.trim());
    if (amount == null || amount <= 0) {
      setState(() => _error = 'Enter a valid NGN amount.');
      return;
    }
    setState(() {
      _starting = true;
      _error = null;
      _intent = null;
      _status = null;
    });
    try {
      final key =
          'wallet-topup-${widget.accountId}-${DateTime.now().microsecondsSinceEpoch}';
      final intent = await widget.paymentRepository.createIntent(
        PaymentIntentRequest(
          amount: amount,
          provider: _provider,
          purpose: PaymentPurpose.walletTopUp,
          accountId: widget.accountId,
          idempotencyKey: key,
          metadata: {'surface': 'mobile_wallet'},
        ),
      );
      if (!mounted) return;
      setState(() {
        _intent = intent;
        _starting = false;
      });
      _poller?.cancel();
      _pollStatus();
      _poller = Timer.periodic(
        const Duration(seconds: 4),
        (_) => _pollStatus(),
      );
    } catch (_) {
      _fail('Top-up could not be started right now.');
    }
  }

  Future<void> _pollStatus() async {
    final reference = _intent?.reference;
    if (reference == null || reference.isEmpty) return;
    try {
      final status = await widget.paymentRepository.getTransaction(reference);
      if (!mounted) return;
      setState(() => _status = status);
      final normalized = status.status.toLowerCase();
      if (const [
        'success',
        'paid',
        'completed',
        'failed',
        'cancelled',
      ].contains(normalized)) {
        _poller?.cancel();
        if (const ['success', 'paid', 'completed'].contains(normalized)) {
          await _load();
        }
      }
    } catch (_) {
      _poller?.cancel();
    }
  }

  @override
  Widget build(BuildContext context) {
    final wallet = _wallet;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Wallet'),
        actions: [
          IconButton(
            onPressed: _loading ? null : _load,
            icon: const Icon(Icons.refresh_outlined),
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(24),
          children: [
            if (_loading)
              const Center(child: CircularProgressIndicator())
            else if (wallet != null)
              BalanceCard(
                amount:
                    '${wallet.currency} ${wallet.availableBalance.toStringAsFixed(2)}',
              ),
            const SizedBox(height: 20),
            _TopUpCard(
              controller: _amount,
              provider: _provider,
              busy: _starting,
              onProviderChanged: (value) => setState(() => _provider = value),
              onSubmit: _startTopUp,
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              _Panel(title: 'Status', body: _error!),
            ],
            if (_intent != null) ...[
              const SizedBox(height: 12),
              _Panel(
                title: 'Payment ${_status?.status ?? _intent!.status}',
                body: [
                  'Reference: ${_intent!.reference}',
                  if (_intent!.authorizationUrl != null)
                    'Authorization URL: ${_intent!.authorizationUrl}',
                ].join('\n'),
                action: TextButton(
                  onPressed: _pollStatus,
                  child: const Text('Check status'),
                ),
              ),
            ],
            const SizedBox(height: 20),
            Text(
              'Ledger activity',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            if (_ledger.isEmpty)
              const _Panel(
                title: 'No wallet activity',
                body: 'Ledger entries appear after confirmed backend activity.',
              )
            else
              for (final entry in _ledger.take(10))
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(
                    entry.reason.isEmpty ? entry.reference : entry.reason,
                  ),
                  subtitle: Text(entry.createdAt),
                  trailing: Text(
                    '${entry.currency} ${entry.amount.toStringAsFixed(2)}',
                  ),
                ),
          ],
        ),
      ),
    );
  }
}

class _TopUpCard extends StatelessWidget {
  const _TopUpCard({
    required this.controller,
    required this.provider,
    required this.busy,
    required this.onProviderChanged,
    required this.onSubmit,
  });

  final TextEditingController controller;
  final String provider;
  final bool busy;
  final ValueChanged<String> onProviderChanged;
  final VoidCallback onSubmit;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Top up wallet',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 12),
            SegmentedButton<String>(
              selected: {provider},
              segments: const [
                ButtonSegment(
                  value: PaymentProviderChoice.paystack,
                  label: Text('Paystack'),
                ),
                ButtonSegment(
                  value: PaymentProviderChoice.korapay,
                  label: Text('Korapay'),
                ),
              ],
              onSelectionChanged: busy
                  ? null
                  : (value) => onProviderChanged(value.first),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: controller,
              enabled: !busy,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'Amount',
                prefixText: 'NGN ',
              ),
            ),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: busy ? null : onSubmit,
              child: Text(busy ? 'Starting top-up' : 'Start top-up'),
            ),
          ],
        ),
      ),
    );
  }
}

class _Panel extends StatelessWidget {
  const _Panel({required this.title, required this.body, this.action});
  final String title;
  final String body;
  final Widget? action;
  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 4),
            Text(body),
            if (action != null) action!,
          ],
        ),
      ),
    );
  }
}
