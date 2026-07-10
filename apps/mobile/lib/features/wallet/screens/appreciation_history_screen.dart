import 'package:flutter/material.dart';

import '../data/wallet_repository.dart';

/// Tips/appreciation received or sent, filtered from the account's wallet
/// ledger (there's no dedicated tips-history endpoint -- settlements post
/// through the same ledger as everything else, tagged by reason).
class AppreciationHistoryScreen extends StatefulWidget {
  const AppreciationHistoryScreen({
    super.key,
    required this.repository,
    required this.accountId,
  });

  final WalletRepository repository;
  final String accountId;

  @override
  State<AppreciationHistoryScreen> createState() => _AppreciationHistoryScreenState();
}

class _AppreciationHistoryScreenState extends State<AppreciationHistoryScreen> {
  bool _loading = true;
  String? _error;
  List<WalletLedgerEntry> _entries = const [];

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
      final tips = ledger
          .where((entry) => _isAppreciation(entry))
          .toList(growable: false)
        ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
      if (!mounted) return;
      setState(() => _entries = tips);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not load appreciation history. Please try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  static bool _isAppreciation(WalletLedgerEntry entry) {
    final reason = entry.reason.toLowerCase();
    return reason.contains('tip') || reason.contains('appreciation') || reason.contains('boost');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Appreciation history')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
                ? _ErrorState(message: _error!, onRetry: _load)
                : RefreshIndicator(
                    onRefresh: _load,
                    child: _entries.isEmpty
                        ? ListView(
                            children: const [
                              Padding(
                                padding: EdgeInsets.symmetric(vertical: 80),
                                child: Center(child: Text('No appreciation activity yet.')),
                              ),
                            ],
                          )
                        : ListView.builder(
                            padding: const EdgeInsets.all(16),
                            itemCount: _entries.length,
                            itemBuilder: (context, index) {
                              final entry = _entries[index];
                              final received = entry.direction == 'credit';
                              return Card(
                                margin: const EdgeInsets.only(bottom: 8),
                                child: ListTile(
                                  leading: Icon(
                                    received ? Icons.favorite_rounded : Icons.volunteer_activism_outlined,
                                    color: received ? const Color(0xFFDB2777) : const Color(0xFF1F6E43),
                                  ),
                                  title: Text(
                                    received ? 'Appreciation received' : 'Appreciation sent',
                                  ),
                                  subtitle: Text(entry.createdAt),
                                  trailing: Text(
                                    '${received ? '+' : '-'}${entry.currency} ${entry.amount.toStringAsFixed(2)}',
                                    style: TextStyle(
                                      fontWeight: FontWeight.w800,
                                      color: received ? const Color(0xFF1F6E43) : const Color(0xFF8A938D),
                                    ),
                                  ),
                                ),
                              );
                            },
                          ),
                  ),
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
