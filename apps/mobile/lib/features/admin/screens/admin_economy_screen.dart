import 'package:flutter/material.dart';

import '../data/admin_economy_repository.dart';

/// Admin economy console: provider toggles, default provider, failover,
/// commission + posting fee config, and a live treasury panel.
class AdminEconomyScreen extends StatefulWidget {
  const AdminEconomyScreen({super.key, required this.repository});

  final AdminEconomyRepository repository;

  @override
  State<AdminEconomyScreen> createState() => _AdminEconomyScreenState();
}

class _AdminEconomyScreenState extends State<AdminEconomyScreen> {
  EconomySettings? _settings;
  TreasurySnapshot? _treasury;
  bool _loading = true;
  bool _saving = false;
  String? _error;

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
      final settings = await widget.repository.getSettings();
      final treasury = await widget.repository.getTreasury();
      if (!mounted) {
        return;
      }
      setState(() {
        _settings = settings;
        _treasury = treasury;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _loading = false;
        _error = 'Could not load economy settings.';
      });
    }
  }

  Future<void> _patch(Map<String, Object?> patch) async {
    setState(() => _saving = true);
    try {
      final updated = await widget.repository.updateSettings(patch);
      if (!mounted) {
        return;
      }
      setState(() => _settings = updated);
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() => _error = 'Update failed.');
    } finally {
      if (mounted) {
        setState(() => _saving = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final settings = _settings;
    final treasury = _treasury;
    return Scaffold(
      appBar: AppBar(title: const Text('Economy console')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null && settings == null
            ? Center(child: Text(_error!))
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (treasury != null) ...[
                    Text('Treasury', style: theme.textTheme.titleMedium),
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('Available: NGN ${treasury.availableBalance.toStringAsFixed(2)}'),
                            Text('Pending payouts: NGN ${treasury.pendingPayouts.toStringAsFixed(2)}'),
                            Text('Creator liabilities: NGN ${treasury.creatorLiabilities.toStringAsFixed(2)}'),
                            Text('Withdrawn: NGN ${treasury.withdrawnBalance.toStringAsFixed(2)}'),
                            Text('Total: NGN ${treasury.totalTreasury.toStringAsFixed(2)}'),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                  ],
                  if (settings != null) ...[
                    Text('Providers', style: theme.textTheme.titleMedium),
                    SwitchListTile(
                      title: const Text('Paystack enabled'),
                      value: settings.paystackEnabled,
                      onChanged: _saving
                          ? null
                          : (v) => _patch({'paystackEnabled': v}),
                    ),
                    SwitchListTile(
                      title: const Text('Korapay enabled'),
                      value: settings.korapayEnabled,
                      onChanged: _saving
                          ? null
                          : (v) => _patch({'korapayEnabled': v}),
                    ),
                    SwitchListTile(
                      title: const Text('Automatic failover'),
                      value: settings.autoFailover,
                      onChanged: _saving
                          ? null
                          : (v) => _patch({'autoFailover': v}),
                    ),
                    ListTile(
                      title: const Text('Default provider'),
                      trailing: DropdownButton<String>(
                        value: settings.defaultProvider,
                        onChanged: _saving
                            ? null
                            : (v) {
                                if (v != null) {
                                  _patch({'defaultProvider': v});
                                }
                              },
                        items: const [
                          DropdownMenuItem(
                            value: 'paystack',
                            child: Text('Paystack'),
                          ),
                          DropdownMenuItem(
                            value: 'korapay',
                            child: Text('Korapay'),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text('Commission', style: theme.textTheme.titleMedium),
                    ListTile(
                      title: const Text('Tip commission'),
                      trailing: Text('${settings.tipCommissionPercent.toStringAsFixed(0)}%'),
                    ),
                    ListTile(
                      title: const Text('Coin conversion fee'),
                      trailing: Text('${settings.coinConversionFeePercent.toStringAsFixed(0)}%'),
                    ),
                  ],
                ],
              ),
      ),
    );
  }
}
