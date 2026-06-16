import 'package:flutter/material.dart';

import '../data/coin_repository.dart';

/// Opens the provider checkout URL returned by a coin purchase. Returns true
/// when the handler accepted the URL (the caller wires this to url_launcher or
/// an in-app webview at the composition root, keeping this screen testable).
typedef CoinCheckoutLauncher = Future<bool> Function(String checkoutUrl);

enum _PurchaseState { loadingPackages, ready, submitting, awaitingCheckout, error }

class CoinPurchaseScreen extends StatefulWidget {
  const CoinPurchaseScreen({
    super.key,
    required this.repository,
    this.checkoutLauncher,
  });

  final CoinRepository repository;
  final CoinCheckoutLauncher? checkoutLauncher;

  @override
  State<CoinPurchaseScreen> createState() => _CoinPurchaseScreenState();
}

class _CoinPurchaseScreenState extends State<CoinPurchaseScreen> {
  _PurchaseState _state = _PurchaseState.loadingPackages;
  List<CoinPackage> _packages = const [];
  CoinPackage? _selected;
  String _provider = CoinPaymentProviders.paystack;
  String? _message;

  @override
  void initState() {
    super.initState();
    _loadPackages();
  }

  Future<void> _loadPackages() async {
    setState(() {
      _state = _PurchaseState.loadingPackages;
      _message = null;
    });
    try {
      final packages = await widget.repository.listPackages();
      if (!mounted) {
        return;
      }
      setState(() {
        _packages = packages;
        _selected = packages.isNotEmpty ? packages.first : null;
        _state = _PurchaseState.ready;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _state = _PurchaseState.error;
        _message = 'We could not load coin packages. Please try again.';
      });
    }
  }

  Future<void> _purchase() async {
    final selected = _selected;
    if (selected == null) {
      return;
    }
    setState(() {
      _state = _PurchaseState.submitting;
      _message = null;
    });
    try {
      final result = await widget.repository.purchaseCoins(
        coins: selected.coins,
        provider: _provider,
      );
      if (!mounted) {
        return;
      }
      if (result.requiresCheckout) {
        final opened =
            await widget.checkoutLauncher?.call(result.checkoutUrl!) ?? false;
        if (!mounted) {
          return;
        }
        setState(() {
          _state = _PurchaseState.awaitingCheckout;
          _message = opened
              ? 'Complete your payment in the checkout window. Coins are added once payment is confirmed.'
              : 'Open the checkout link to finish your purchase. Coins are added once payment is confirmed.';
        });
        return;
      }
      setState(() {
        _state = _PurchaseState.awaitingCheckout;
        _message = 'Purchase started. Coins are added once payment is confirmed.';
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _state = _PurchaseState.ready;
        _message = 'We could not start your purchase. Please try again.';
      });
    }
  }

  bool get _isBusy => _state == _PurchaseState.submitting;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Buy coins')),
      body: SafeArea(
        child: switch (_state) {
          _PurchaseState.loadingPackages => const Center(
            child: CircularProgressIndicator(),
          ),
          _PurchaseState.error => _ErrorPanel(
            message: _message ?? 'Something went wrong.',
            onRetry: _loadPackages,
          ),
          _ => ListView(
            padding: const EdgeInsets.all(20),
            children: [
              Text('Choose a coin package', style: theme.textTheme.titleMedium),
              const SizedBox(height: 12),
              for (final package in _packages)
                Card(
                  child: ListTile(
                    onTap: _isBusy
                        ? null
                        : () => setState(() => _selected = package),
                    selected: _selected?.id == package.id,
                    leading: Icon(
                      _selected?.id == package.id
                          ? Icons.check_circle
                          : Icons.circle_outlined,
                    ),
                    title: Text('${package.coins} coins'),
                    subtitle: Text('NGN ${package.priceNgn.toStringAsFixed(2)}'),
                  ),
                ),
              const SizedBox(height: 16),
              Text('Payment provider', style: theme.textTheme.titleSmall),
              const SizedBox(height: 8),
              SegmentedButton<String>(
                segments: const [
                  ButtonSegment(
                    value: CoinPaymentProviders.paystack,
                    label: Text('Paystack'),
                  ),
                  ButtonSegment(
                    value: CoinPaymentProviders.korapay,
                    label: Text('Korapay'),
                  ),
                ],
                selected: {_provider},
                onSelectionChanged: _isBusy
                    ? null
                    : (selection) {
                        setState(() => _provider = selection.first);
                      },
              ),
              const SizedBox(height: 20),
              if (_message != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Text(
                    _message!,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.primary,
                    ),
                  ),
                ),
              FilledButton(
                onPressed: _selected == null || _isBusy ? null : _purchase,
                child: Text(_isBusy ? 'Starting…' : 'Buy coins'),
              ),
            ],
          ),
        },
      ),
    );
  }
}

class _ErrorPanel extends StatelessWidget {
  const _ErrorPanel({required this.message, required this.onRetry});

  final String message;
  final Future<void> Function() onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(message, textAlign: TextAlign.center),
            const SizedBox(height: 16),
            OutlinedButton(onPressed: onRetry, child: const Text('Retry')),
          ],
        ),
      ),
    );
  }
}
