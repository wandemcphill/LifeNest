import 'package:flutter/material.dart';

import '../data/payment_repository.dart';

/// Shows the live status of a payment intent by its reference. Pull-to-
/// refresh re-checks status rather than polling automatically, since most
/// provider webhooks land within seconds and a manual check is enough.
class PaymentStatusScreen extends StatefulWidget {
  const PaymentStatusScreen({
    super.key,
    required this.repository,
    required this.paymentReference,
  });

  final PaymentRepository repository;
  final String paymentReference;

  @override
  State<PaymentStatusScreen> createState() => _PaymentStatusScreenState();
}

class _PaymentStatusScreenState extends State<PaymentStatusScreen> {
  bool _loading = true;
  String? _error;
  PaymentTransactionDetail? _transaction;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final transaction = await widget.repository.getTransaction(
        widget.paymentReference,
      );
      if (!mounted) return;
      setState(() => _transaction = transaction);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not load this payment. Please try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Payment status')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
                ? _ErrorState(message: _error!, onRetry: _load)
                : RefreshIndicator(
                    onRefresh: _load,
                    child: ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        if (_transaction != null) _StatusCard(transaction: _transaction!),
                      ],
                    ),
                  ),
      ),
    );
  }
}

class _StatusCard extends StatelessWidget {
  const _StatusCard({required this.transaction});
  final PaymentTransactionDetail transaction;

  @override
  Widget build(BuildContext context) {
    final (color, icon, label) = _statusVisual(transaction.status);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(icon, color: color, size: 32),
                const SizedBox(width: 12),
                Text(
                  label,
                  style: TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w800,
                    color: color,
                  ),
                ),
              ],
            ),
            const Divider(height: 32),
            _Row('Amount', '${transaction.currency} ${transaction.amount.toStringAsFixed(2)}'),
            _Row('Provider', transaction.provider.name),
            _Row('Reference', transaction.reference),
            _Row('Purpose', transaction.purpose),
            _Row('Created', transaction.createdAt),
            _Row('Updated', transaction.updatedAt),
          ],
        ),
      ),
    );
  }

  static (Color, IconData, String) _statusVisual(String status) {
    switch (status.toLowerCase()) {
      case 'success':
      case 'completed':
        return (const Color(0xFF1F6E43), Icons.check_circle_rounded, 'Payment successful');
      case 'failed':
        return (const Color(0xFFB91C1C), Icons.cancel_rounded, 'Payment failed');
      case 'pending':
      default:
        return (const Color(0xFFB45309), Icons.schedule_rounded, 'Payment pending');
    }
  }
}

class _Row extends StatelessWidget {
  const _Row(this.label, this.value);
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 90,
            child: Text(label, style: const TextStyle(color: Color(0xFF8A938D))),
          ),
          Expanded(child: Text(value)),
        ],
      ),
    );
  }
}

class _ErrorState extends StatelessWidget {
  const _ErrorState({required this.message, required this.onRetry});
  final String message;
  final Future<void> Function() onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(message, style: const TextStyle(color: Color(0xFFB91C1C))),
          const SizedBox(height: 12),
          TextButton(onPressed: () => onRetry(), child: const Text('Retry')),
        ],
      ),
    );
  }
}
