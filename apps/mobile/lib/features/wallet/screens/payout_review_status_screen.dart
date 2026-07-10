import 'package:flutter/material.dart';

import '../data/wallet_repository.dart';

/// A single payout's status and full transition history -- what a creator
/// sees after requesting a withdrawal, to track it through review/approval/
/// processing/payout.
class PayoutReviewStatusScreen extends StatefulWidget {
  const PayoutReviewStatusScreen({
    super.key,
    required this.repository,
    required this.payoutId,
  });

  final WalletRepository repository;
  final String payoutId;

  @override
  State<PayoutReviewStatusScreen> createState() => _PayoutReviewStatusScreenState();
}

class _PayoutReviewStatusScreenState extends State<PayoutReviewStatusScreen> {
  bool _loading = true;
  String? _error;
  WalletPayout? _payout;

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
      final payout = await widget.repository.getPayout(widget.payoutId);
      if (!mounted) return;
      setState(() => _payout = payout);
      if (payout == null) {
        setState(() => _error = 'Payout not found.');
      }
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not load this payout. Please try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final payout = _payout;
    return Scaffold(
      appBar: AppBar(title: const Text('Payout status')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
                ? _ErrorState(message: _error!, onRetry: _load)
                : payout == null
                    ? const SizedBox.shrink()
                    : RefreshIndicator(
                        onRefresh: _load,
                        child: ListView(
                          padding: const EdgeInsets.all(16),
                          children: [
                            Card(
                              child: Padding(
                                padding: const EdgeInsets.all(20),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      '${payout.currency} ${payout.amount.toStringAsFixed(2)}',
                                      style: const TextStyle(
                                        fontSize: 22,
                                        fontWeight: FontWeight.w900,
                                      ),
                                    ),
                                    const SizedBox(height: 6),
                                    _StatusBadge(status: payout.status),
                                    const Divider(height: 32),
                                    _Row('Reference', payout.reference),
                                    _Row('Requested', payout.requestedAt),
                                    _Row('Updated', payout.updatedAt),
                                    if (payout.provider != null)
                                      _Row('Provider', payout.provider!),
                                  ],
                                ),
                              ),
                            ),
                            const SizedBox(height: 20),
                            Text(
                              'History',
                              style: Theme.of(context).textTheme.titleMedium,
                            ),
                            const SizedBox(height: 8),
                            if (payout.history.isEmpty)
                              const Padding(
                                padding: EdgeInsets.symmetric(vertical: 8),
                                child: Text('No status changes recorded yet.'),
                              )
                            else
                              for (final entry in payout.history)
                                ListTile(
                                  dense: true,
                                  leading: const Icon(Icons.circle, size: 10),
                                  title: Text(entry.status.replaceAll('_', ' ')),
                                  subtitle: Text(
                                    entry.failureReason != null
                                        ? '${entry.at}\n${entry.failureReason}'
                                        : entry.at,
                                  ),
                                  isThreeLine: entry.failureReason != null,
                                ),
                          ],
                        ),
                      ),
      ),
    );
  }
}

class _StatusBadge extends StatelessWidget {
  const _StatusBadge({required this.status});
  final String status;

  @override
  Widget build(BuildContext context) {
    final (color, label) = switch (status) {
      'paid' => (const Color(0xFF1F6E43), 'Paid'),
      'failed' => (const Color(0xFFB91C1C), 'Failed'),
      'cancelled' => (const Color(0xFF6B746C), 'Cancelled'),
      'processing' => (const Color(0xFF0369A1), 'Processing'),
      'approved' => (const Color(0xFF0369A1), 'Approved'),
      _ => (const Color(0xFFB45309), 'Requested'),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: TextStyle(color: color, fontWeight: FontWeight.w800, fontSize: 12),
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
