import 'package:flutter/material.dart';

import '../data/wallet_repository.dart';

/// Wallet withdrawal + payout history. Debits the wallet and triggers a bank
/// transfer via the wallet payout pipeline; pending/paid payouts are listed.
class WithdrawScreen extends StatefulWidget {
  const WithdrawScreen({
    super.key,
    required this.repository,
    required this.accountId,
    this.accountType = WalletAccountTypes.creator,
  });

  final WalletRepository repository;
  final String accountId;
  final String accountType;

  @override
  State<WithdrawScreen> createState() => _WithdrawScreenState();
}

class _WithdrawScreenState extends State<WithdrawScreen> {
  final TextEditingController _amount = TextEditingController();
  bool _submitting = false;
  String? _message;
  List<WalletPayout> _payouts = const [];

  @override
  void initState() {
    super.initState();
    _loadPayouts();
  }

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  Future<void> _loadPayouts() async {
    final payouts = await widget.repository
        .listPayouts(accountId: widget.accountId)
        .catchError((_) => <WalletPayout>[]);
    if (!mounted) {
      return;
    }
    setState(() => _payouts = payouts);
  }

  Future<void> _withdraw() async {
    final amount = num.tryParse(_amount.text.trim());
    if (amount == null || amount <= 0) {
      setState(() => _message = 'Enter a valid amount.');
      return;
    }
    setState(() {
      _submitting = true;
      _message = null;
    });
    try {
      final result = await widget.repository.withdraw(
        widget.accountId,
        amount: amount,
      );
      if (!mounted) {
        return;
      }
      setState(() {
        _message = result.isRejected
            ? 'Withdrawal rejected: ${result.rejection?.reason ?? 'insufficient funds'}.'
            : 'Withdrawal ${result.status}. Funds are on the way to your bank.';
      });
      await _loadPayouts();
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() => _message = 'Withdrawal failed. Please try again.');
    } finally {
      if (mounted) {
        setState(() => _submitting = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Withdraw')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            TextField(
              controller: _amount,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'Amount',
                prefixText: 'NGN ',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 16),
            if (_message != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Text(_message!, style: theme.textTheme.bodyMedium),
              ),
            FilledButton(
              onPressed: _submitting ? null : _withdraw,
              child: Text(_submitting ? 'Processing…' : 'Withdraw to bank'),
            ),
            const SizedBox(height: 24),
            Text('Payout history', style: theme.textTheme.titleMedium),
            const SizedBox(height: 8),
            if (_payouts.isEmpty)
              const Text('No payouts yet.')
            else
              for (final payout in _payouts)
                ListTile(
                  dense: true,
                  title: Text('NGN ${payout.amount.toStringAsFixed(2)}'),
                  subtitle: Text(payout.reference),
                  trailing: Text(payout.status),
                ),
          ],
        ),
      ),
    );
  }
}
