import 'package:flutter/material.dart';

import '../data/economy_analytics_repository.dart';

/// Creator earnings dashboard: revenue, tips, boosts, subscriptions, room
/// earnings, withdrawals and coins, across daily/weekly/monthly/lifetime ranges.
class CreatorDashboardScreen extends StatefulWidget {
  const CreatorDashboardScreen({super.key, required this.repository});

  final EconomyAnalyticsRepository repository;

  @override
  State<CreatorDashboardScreen> createState() => _CreatorDashboardScreenState();
}

class _CreatorDashboardScreenState extends State<CreatorDashboardScreen> {
  String _range = AnalyticsRanges.lifetime;
  CreatorDashboardData? _data;
  bool _loading = true;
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
      final data = await widget.repository.creatorDashboard(range: _range);
      if (!mounted) {
        return;
      }
      setState(() {
        _data = data;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _loading = false;
        _error = 'Could not load your dashboard.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final data = _data;
    return Scaffold(
      appBar: AppBar(title: const Text('Creator earnings')),
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: SegmentedButton<String>(
                segments: const [
                  ButtonSegment(value: AnalyticsRanges.daily, label: Text('Day')),
                  ButtonSegment(value: AnalyticsRanges.weekly, label: Text('Week')),
                  ButtonSegment(value: AnalyticsRanges.monthly, label: Text('Month')),
                  ButtonSegment(value: AnalyticsRanges.lifetime, label: Text('All')),
                ],
                selected: {_range},
                onSelectionChanged: _loading
                    ? null
                    : (selection) {
                        setState(() => _range = selection.first);
                        _load();
                      },
              ),
            ),
            Expanded(
              child: _loading
                  ? const Center(child: CircularProgressIndicator())
                  : _error != null
                  ? Center(child: Text(_error!))
                  : ListView(
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      children: [
                        _MetricTile('Revenue', 'NGN ${data!.revenue.toStringAsFixed(2)}'),
                        _MetricTile('Tips', '${data.tipCount} · NGN ${data.tipAmount.toStringAsFixed(2)}'),
                        _MetricTile('Boosts (NGN)', 'NGN ${data.boostNgn.toStringAsFixed(2)}'),
                        _MetricTile('Boosts (coins)', '${data.boostCoins.toStringAsFixed(0)} coins'),
                        _MetricTile('Subscriptions', 'NGN ${data.subscriptionEarnings.toStringAsFixed(2)}'),
                        _MetricTile('Room earnings', 'NGN ${data.roomEarnings.toStringAsFixed(2)}'),
                        _MetricTile('Coins earned', '${data.coinsEarned.toStringAsFixed(0)} coins'),
                        _MetricTile('Withdrawals', 'NGN ${data.withdrawals.toStringAsFixed(2)}'),
                      ],
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MetricTile extends StatelessWidget {
  const _MetricTile(this.label, this.value);

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        title: Text(label),
        trailing: Text(
          value,
          style: Theme.of(context).textTheme.titleMedium,
        ),
      ),
    );
  }
}
