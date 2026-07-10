import 'package:flutter/material.dart';

import '../data/wallet_repository.dart';

/// A single wallet ledger entry's detail. There's no single-entry API, so
/// this fetches the account's ledger and finds the matching entry -- fine at
/// today's ledger sizes; worth a dedicated endpoint if that changes.
class TransactionDetailScreen extends StatefulWidget {
  const TransactionDetailScreen({
    super.key,
    required this.repository,
    required this.accountId,
    required this.transactionId,
  });

  final WalletRepository repository;
  final String accountId;
  final String transactionId;

  @override
  State<TransactionDetailScreen> createState() => _TransactionDetailScreenState();
}

class _TransactionDetailScreenState extends State<TransactionDetailScreen> {
  bool _loading = true;
  String? _error;
  WalletLedgerEntry? _entry;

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
      final ledger = await widget.repository.getLedger(widget.accountId);
      final match = ledger.where(
        (entry) => entry.id == widget.transactionId || entry.reference == widget.transactionId,
      );
      if (!mounted) return;
      setState(() => _entry = match.isEmpty ? null : match.first);
      if (match.isEmpty) {
        setState(() => _error = 'Transaction not found.');
      }
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not load this transaction. Please try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final entry = _entry;
    return Scaffold(
      appBar: AppBar(title: const Text('Transaction')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
                ? _ErrorState(message: _error!, onRetry: _load)
                : entry == null
                    ? const SizedBox.shrink()
                    : ListView(
                        padding: const EdgeInsets.all(16),
                        children: [
                          Card(
                            child: Padding(
                              padding: const EdgeInsets.all(20),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Icon(
                                        entry.direction == 'credit'
                                            ? Icons.arrow_downward_rounded
                                            : Icons.arrow_upward_rounded,
                                        color: entry.direction == 'credit'
                                            ? const Color(0xFF1F6E43)
                                            : const Color(0xFFB91C1C),
                                      ),
                                      const SizedBox(width: 10),
                                      Text(
                                        '${entry.direction == 'credit' ? '+' : '-'}'
                                        '${entry.currency} ${entry.amount.toStringAsFixed(2)}',
                                        style: const TextStyle(
                                          fontSize: 20,
                                          fontWeight: FontWeight.w900,
                                        ),
                                      ),
                                    ],
                                  ),
                                  const Divider(height: 32),
                                  _Row('Reason', entry.reason.replaceAll('_', ' ')),
                                  _Row('Reference', entry.reference),
                                  _Row('Balance after', '${entry.currency} ${entry.balanceAfter.toStringAsFixed(2)}'),
                                  _Row('Date', entry.createdAt),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
      ),
    );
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
            width: 100,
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
