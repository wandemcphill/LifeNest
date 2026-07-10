import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../data/payment_repository.dart';
import 'payment_provider_choice_screen.dart';
import 'payment_status_screen.dart';

/// Wallet top-up: enter an amount, optionally pick a provider, create the
/// payment intent, then hand off to the provider's checkout (shown as a
/// copyable link -- this app has no in-app webview) and the status screen.
class AddMoneyScreen extends StatefulWidget {
  const AddMoneyScreen({super.key, required this.repository});

  final PaymentRepository repository;

  @override
  State<AddMoneyScreen> createState() => _AddMoneyScreenState();
}

class _AddMoneyScreenState extends State<AddMoneyScreen> {
  final _amountController = TextEditingController();
  PaymentProviderChoice? _provider;
  bool _submitting = false;
  String? _error;
  PaymentIntentResult? _result;

  @override
  void dispose() {
    _amountController.dispose();
    super.dispose();
  }

  Future<void> _choosePayer() async {
    final choice = await Navigator.of(context).push<PaymentProviderChoice>(
      MaterialPageRoute(
        builder: (_) => PaymentProviderChoiceScreen(repository: widget.repository),
      ),
    );
    if (choice != null && mounted) {
      setState(() => _provider = choice);
    }
  }

  Future<void> _submit() async {
    final amount = double.tryParse(_amountController.text.trim());
    if (amount == null || amount <= 0) {
      setState(() => _error = 'Enter a valid amount.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final result = await widget.repository.createIntent({
        'amount': amount,
        'currency': 'NGN',
        'purpose': 'wallet_topup',
        if (_provider != null) 'provider': _provider!.name,
      });
      if (!mounted) return;
      setState(() => _result = result);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not start this payment. Please try again.');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  void _viewStatus() {
    final result = _result;
    if (result == null) return;
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => PaymentStatusScreen(
          repository: widget.repository,
          paymentReference: result.reference,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final result = _result;
    return Scaffold(
      appBar: AppBar(title: const Text('Add money')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (result == null) ...[
              TextField(
                controller: _amountController,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: const InputDecoration(
                  labelText: 'Amount (NGN)',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 12),
              ListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Payment method'),
                subtitle: Text(
                  _provider == null ? 'Use platform default' : _provider!.name,
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: _choosePayer,
              ),
              if (_error != null) ...[
                const SizedBox(height: 8),
                Text(_error!, style: const TextStyle(color: Color(0xFFB91C1C))),
              ],
              const SizedBox(height: 20),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: _submitting ? null : _submit,
                  child: _submitting
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                        )
                      : const Text('Continue'),
                ),
              ),
            ] else ...[
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Payment started',
                        style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                      ),
                      const SizedBox(height: 8),
                      Text('Reference: ${result.reference}'),
                      const SizedBox(height: 12),
                      if (result.checkoutUrl != null) ...[
                        const Text('Complete payment at:'),
                        const SizedBox(height: 4),
                        Row(
                          children: [
                            Expanded(
                              child: SelectableText(
                                result.checkoutUrl!,
                                style: const TextStyle(color: Color(0xFF1F6E43)),
                              ),
                            ),
                            IconButton(
                              icon: const Icon(Icons.copy_outlined),
                              tooltip: 'Copy link',
                              onPressed: () => Clipboard.setData(
                                ClipboardData(text: result.checkoutUrl!),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                      ],
                      SizedBox(
                        width: double.infinity,
                        child: FilledButton(
                          onPressed: _viewStatus,
                          child: const Text('Check payment status'),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
