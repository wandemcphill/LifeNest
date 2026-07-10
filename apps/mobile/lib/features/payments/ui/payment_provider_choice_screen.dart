import 'package:flutter/material.dart';

import '../data/payment_repository.dart';

/// Lets the user pick a payment provider before checkout, showing each
/// provider's live health so a down/disabled one isn't chosen blind. Usable
/// standalone (just an info screen) or as a picker: when [onSelected] is
/// set, tapping a usable provider pops the screen with that choice.
class PaymentProviderChoiceScreen extends StatefulWidget {
  const PaymentProviderChoiceScreen({
    super.key,
    required this.repository,
    this.onSelected,
  });

  final PaymentRepository repository;
  final ValueChanged<PaymentProviderChoice>? onSelected;

  @override
  State<PaymentProviderChoiceScreen> createState() =>
      _PaymentProviderChoiceScreenState();
}

class _PaymentProviderChoiceScreenState
    extends State<PaymentProviderChoiceScreen> {
  bool _loading = true;
  String? _error;
  PaymentProviderStatusSnapshot? _snapshot;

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
      final snapshot = await widget.repository.getProviderStatus();
      if (!mounted) return;
      setState(() => _snapshot = snapshot);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not load payment providers. Please try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _choose(PaymentProviderHealth provider) {
    if (!provider.isUsable) return;
    if (widget.onSelected != null) {
      widget.onSelected!(provider.provider);
    }
    if (Navigator.of(context).canPop()) {
      Navigator.of(context).pop(provider.provider);
    }
  }

  @override
  Widget build(BuildContext context) {
    final snapshot = _snapshot;
    return Scaffold(
      appBar: AppBar(title: const Text('Choose a payment method')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
                ? _ErrorState(message: _error!, onRetry: _load)
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (snapshot != null)
                        for (final provider in snapshot.providers)
                          Card(
                            margin: const EdgeInsets.only(bottom: 10),
                            child: ListTile(
                              enabled: provider.isUsable,
                              leading: Icon(
                                provider.isUsable
                                    ? Icons.check_circle_outline
                                    : Icons.error_outline,
                                color: provider.isUsable
                                    ? const Color(0xFF1F6E43)
                                    : const Color(0xFFB91C1C),
                              ),
                              title: Text(_label(provider.provider)),
                              subtitle: Text(_subtitle(provider)),
                              trailing: provider.provider == snapshot.defaultProvider
                                  ? const Chip(label: Text('Default'))
                                  : null,
                              onTap: () => _choose(provider),
                            ),
                          ),
                      if (snapshot != null && snapshot.providers.isEmpty)
                        const Padding(
                          padding: EdgeInsets.symmetric(vertical: 24),
                          child: Text('No payment providers are configured right now.'),
                        ),
                    ],
                  ),
      ),
    );
  }

  static String _label(PaymentProviderChoice provider) {
    switch (provider) {
      case PaymentProviderChoice.paystack:
        return 'Paystack';
      case PaymentProviderChoice.korapay:
        return 'Korapay';
      case PaymentProviderChoice.unknown:
        return 'Unknown provider';
    }
  }

  static String _subtitle(PaymentProviderHealth provider) {
    if (!provider.enabled) return 'Currently disabled';
    if (!provider.healthy) return 'Temporarily unavailable';
    return 'Available';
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
