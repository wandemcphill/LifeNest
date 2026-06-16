import 'package:flutter/material.dart';

import '../data/coin_repository.dart';

/// Convert earned coins into withdrawable NGN. Shows a live quote (gross, fee,
/// net) before confirming the conversion.
class CoinConversionScreen extends StatefulWidget {
  const CoinConversionScreen({super.key, required this.repository});

  final CoinRepository repository;

  @override
  State<CoinConversionScreen> createState() => _CoinConversionScreenState();
}

class _CoinConversionScreenState extends State<CoinConversionScreen> {
  final TextEditingController _coins = TextEditingController();
  CoinConversionQuote? _quote;
  bool _busy = false;
  String? _message;

  @override
  void dispose() {
    _coins.dispose();
    super.dispose();
  }

  int? get _coinValue {
    final value = int.tryParse(_coins.text.trim());
    return value != null && value > 0 ? value : null;
  }

  Future<void> _quoteConversion() async {
    final coins = _coinValue;
    if (coins == null) {
      setState(() => _message = 'Enter a coin amount.');
      return;
    }
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final quote = await widget.repository.quoteConversion(coins);
      if (!mounted) {
        return;
      }
      setState(() => _quote = quote);
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() => _message = 'Could not fetch a quote.');
    } finally {
      if (mounted) {
        setState(() => _busy = false);
      }
    }
  }

  Future<void> _convert() async {
    final coins = _coinValue;
    if (coins == null) {
      return;
    }
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final result = await widget.repository.convert(coins: coins);
      if (!mounted) {
        return;
      }
      setState(() {
        _quote = null;
        _message =
            'Converted ${result.coins} coins to NGN ${result.netAmount.toStringAsFixed(2)}.';
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() => _message = 'Conversion failed. Please try again.');
    } finally {
      if (mounted) {
        setState(() => _busy = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final quote = _quote;
    return Scaffold(
      appBar: AppBar(title: const Text('Convert coins')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            TextField(
              controller: _coins,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'Coins to convert',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 12),
            OutlinedButton(
              onPressed: _busy ? null : _quoteConversion,
              child: const Text('Get quote'),
            ),
            const SizedBox(height: 16),
            if (quote != null)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Gross: NGN ${quote.grossAmount.toStringAsFixed(2)}'),
                      Text('Fee (${quote.feePercent.toStringAsFixed(0)}%): '
                          'NGN ${quote.feeAmount.toStringAsFixed(2)}'),
                      Text(
                        'You receive: NGN ${quote.netAmount.toStringAsFixed(2)}',
                        style: theme.textTheme.titleMedium,
                      ),
                    ],
                  ),
                ),
              ),
            if (_message != null)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 12),
                child: Text(_message!, style: theme.textTheme.bodyMedium),
              ),
            const SizedBox(height: 8),
            FilledButton(
              onPressed: _busy || quote == null ? null : _convert,
              child: Text(_busy ? 'Working…' : 'Convert to NGN'),
            ),
          ],
        ),
      ),
    );
  }
}
