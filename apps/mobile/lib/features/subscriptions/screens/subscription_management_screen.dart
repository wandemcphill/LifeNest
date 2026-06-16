import 'package:flutter/material.dart';

import '../data/subscription_repository.dart';

/// Manage active creator subscriptions: view, renew, and cancel.
class SubscriptionManagementScreen extends StatefulWidget {
  const SubscriptionManagementScreen({super.key, required this.repository});

  final SubscriptionRepository repository;

  @override
  State<SubscriptionManagementScreen> createState() =>
      _SubscriptionManagementScreenState();
}

class _SubscriptionManagementScreenState
    extends State<SubscriptionManagementScreen> {
  List<SubscriptionRecord> _subscriptions = const [];
  bool _loading = true;
  String? _error;
  String? _busyId;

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
      final subs = await widget.repository.listSubscriptions();
      if (!mounted) {
        return;
      }
      setState(() {
        _subscriptions = subs;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _loading = false;
        _error = 'Could not load your subscriptions.';
      });
    }
  }

  Future<void> _cancel(SubscriptionRecord sub) async {
    setState(() => _busyId = sub.id);
    try {
      await widget.repository.cancel(sub.id);
      await _load();
    } catch (_) {
      // ignore — _load left prior state intact
    } finally {
      if (mounted) {
        setState(() => _busyId = null);
      }
    }
  }

  Future<void> _renew(SubscriptionRecord sub) async {
    setState(() => _busyId = sub.id);
    try {
      await widget.repository.renew(creatorId: sub.creatorId, tier: sub.tier);
      await _load();
    } catch (_) {
      // ignore
    } finally {
      if (mounted) {
        setState(() => _busyId = null);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My subscriptions')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
            ? Center(child: Text(_error!))
            : _subscriptions.isEmpty
            ? const Center(child: Text('You have no subscriptions yet.'))
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  for (final sub in _subscriptions)
                    Card(
                      child: ListTile(
                        title: Text('Creator ${sub.creatorId}'),
                        subtitle: Text(
                          '${sub.tier} · ${sub.status}'
                          '${sub.renewsAt != null ? ' · renews ${sub.renewsAt}' : ''}',
                        ),
                        trailing: _busyId == sub.id
                            ? const SizedBox(
                                width: 20,
                                height: 20,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : sub.isActive
                            ? TextButton(
                                onPressed: () => _cancel(sub),
                                child: const Text('Cancel'),
                              )
                            : TextButton(
                                onPressed: () => _renew(sub),
                                child: const Text('Renew'),
                              ),
                      ),
                    ),
                ],
              ),
      ),
    );
  }
}
