import 'package:flutter/material.dart';

import '../../subscriptions/data/subscription_repository.dart';

/// "Following" maps onto LifeNest's actual product model: creators the
/// signed-in user actively subscribes to (there is no separate social
/// follow-graph in the backend). Lists active subscriptions and links to
/// each creator's profile.
class FollowingFeedScreen extends StatefulWidget {
  const FollowingFeedScreen({super.key, required this.repository});

  final SubscriptionRepository repository;

  @override
  State<FollowingFeedScreen> createState() => _FollowingFeedScreenState();
}

class _FollowingFeedScreenState extends State<FollowingFeedScreen> {
  bool _loading = true;
  String? _error;
  List<SubscriptionRecord> _subscriptions = const [];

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
      final subscriptions = await widget.repository.listSubscriptions(
        status: 'active',
      );
      if (!mounted) return;
      setState(() => _subscriptions = subscriptions);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not load your subscriptions. Please try again.',
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Following')),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _load,
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _error != null
              ? _ErrorState(message: _error!, onRetry: _load)
              : _subscriptions.isEmpty
              ? const _EmptyState()
              : ListView.builder(
                  padding: const EdgeInsets.all(16),
                  itemCount: _subscriptions.length,
                  itemBuilder: (context, index) {
                    final subscription = _subscriptions[index];
                    return Card(
                      margin: const EdgeInsets.only(bottom: 10),
                      child: ListTile(
                        leading: const Icon(Icons.favorite_rounded),
                        title: Text(subscription.creatorId),
                        subtitle: Text(
                          '${subscription.tier} · ${subscription.currency} '
                          '${subscription.amount.toStringAsFixed(0)}',
                        ),
                        trailing: subscription.renewsAt != null
                            ? Text('Renews ${subscription.renewsAt}')
                            : null,
                        onTap: () => Navigator.of(context).pushNamed(
                          '/creators/${subscription.creatorId}/preview',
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

class _EmptyState extends StatelessWidget {
  const _EmptyState();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: const [
            Icon(Icons.favorite_border_rounded, size: 40),
            SizedBox(height: 12),
            Text(
              'You are not subscribed to any creators yet.',
              textAlign: TextAlign.center,
            ),
          ],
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
