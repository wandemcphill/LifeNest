import 'package:flutter/material.dart';

import '../data/marketplace_discovery_repository.dart';

/// Curated highlights (trending, nearby, featured) surfaced from the same
/// ranked discovery-core feed that backs global search --
/// MarketplaceDiscoveryRepository.search() -- rather than the static
/// GET /discovery manifest, which carries no dynamic content.
class DiscoveryHighlightsScreen extends StatefulWidget {
  const DiscoveryHighlightsScreen({
    super.key,
    required this.repository,
    this.query = const MarketplaceDiscoveryQuery(
      query: 'trending near me',
      limit: 20,
    ),
  });

  final MarketplaceDiscoveryRepository repository;
  final MarketplaceDiscoveryQuery query;

  @override
  State<DiscoveryHighlightsScreen> createState() =>
      _DiscoveryHighlightsScreenState();
}

class _DiscoveryHighlightsScreenState
    extends State<DiscoveryHighlightsScreen> {
  bool _loading = true;
  String? _error;
  MarketplaceDiscoveryResponse? _response;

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
      final response = await widget.repository.search(widget.query);
      if (!mounted) return;
      setState(() => _response = response);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not load highlights right now. Please try again.',
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final response = _response;
    return Scaffold(
      appBar: AppBar(title: const Text('Discovery highlights')),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _load,
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _error != null && response == null
                  ? _ErrorState(message: _error!, onRetry: _load)
                  : _HighlightsList(response: response, error: _error),
        ),
      ),
    );
  }
}

class _HighlightsList extends StatelessWidget {
  const _HighlightsList({required this.response, required this.error});

  final MarketplaceDiscoveryResponse? response;
  final String? error;

  @override
  Widget build(BuildContext context) {
    final rails = response?.rails ?? const <MarketplaceDiscoveryRail>[];
    if (rails.isEmpty) {
      return ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(error ?? 'No highlights available right now.'),
        ],
      );
    }
    return ListView.builder(
      padding: const EdgeInsets.symmetric(vertical: 16),
      itemCount: rails.length,
      itemBuilder: (context, index) => _RailSection(rail: rails[index]),
    );
  }
}

class _RailSection extends StatelessWidget {
  const _RailSection({required this.rail});

  final MarketplaceDiscoveryRail rail;

  @override
  Widget build(BuildContext context) {
    if (rail.items.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Text(
              rail.title,
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
            ),
          ),
          const SizedBox(height: 8),
          SizedBox(
            height: 168,
            child: ListView.builder(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              itemCount: rail.items.length,
              itemBuilder: (context, index) =>
                  _HighlightCard(card: rail.items[index]),
            ),
          ),
        ],
      ),
    );
  }
}

class _HighlightCard extends StatelessWidget {
  const _HighlightCard({required this.card});

  final MarketplaceDiscoveryCard card;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 200,
      margin: const EdgeInsets.only(right: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surfaceContainerHighest,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            card.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontWeight: FontWeight.w700),
          ),
          if (card.subtitle != null) ...[
            const SizedBox(height: 4),
            Text(
              card.subtitle!,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(color: Color(0xFF8A938D), fontSize: 12),
            ),
          ],
          const Spacer(),
          if (card.trust.verified)
            const Row(
              children: [
                Icon(Icons.verified_rounded, size: 14, color: Color(0xFF1F6E43)),
                SizedBox(width: 4),
                Text('Verified', style: TextStyle(fontSize: 12)),
              ],
            ),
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
