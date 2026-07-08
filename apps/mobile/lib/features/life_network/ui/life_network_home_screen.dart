import 'package:flutter/material.dart';

import '../../../core/services/feature_flags_repository.dart';
import '../../../core/widgets/feature_gate.dart';
import '../data/life_network_repository.dart';
import 'donor_card_screen.dart';
import 'eligibility_checker_screen.dart';
import 'life_credits_screen.dart';
import 'service_booking_screen.dart';

/// Life Network home — the front door to donation, care, and rewards. Surfaces
/// the Life Credits balance and routes to every Life Network surface. Awareness
/// campaigns/drives and the assistant live behind other repositories, so the
/// shell passes those as optional callbacks.
class LifeNetworkHomeScreen extends StatefulWidget {
  const LifeNetworkHomeScreen({
    super.key,
    required this.repository,
    this.featureFlagsRepository,
    this.onOpenAwareness,
    this.onAskLifeNest,
  });

  final LifeNetworkRepository repository;
  // Optional so existing/test callers that don't pass one keep working
  // ungated. When present, gates the Life Credits screen behind the
  // `life_credits` flag (a narrower flag than the `life_network` one this
  // whole screen is already reached behind).
  final FeatureFlagsRepository? featureFlagsRepository;
  final VoidCallback? onOpenAwareness;
  final VoidCallback? onAskLifeNest;

  @override
  State<LifeNetworkHomeScreen> createState() => _LifeNetworkHomeScreenState();
}

class _LifeNetworkHomeScreenState extends State<LifeNetworkHomeScreen> {
  int? _balance;
  bool _loadingBalance = true;

  @override
  void initState() {
    super.initState();
    _loadBalance();
  }

  Future<void> _loadBalance() async {
    setState(() => _loadingBalance = true);
    try {
      final balance = await widget.repository.fetchCreditBalance();
      if (!mounted) return;
      setState(() {
        _balance = balance;
        _loadingBalance = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _loadingBalance = false);
    }
  }

  void _push(Widget screen, String route) {
    Navigator.of(context)
        .push(
          MaterialPageRoute<void>(
            settings: RouteSettings(name: route),
            builder: (_) => screen,
          ),
        )
        .then((_) => _loadBalance());
  }

  Widget _lifeCreditsScreen() {
    final screen = LifeCreditsScreen(repository: widget.repository);
    final flags = widget.featureFlagsRepository;
    if (flags == null) {
      return screen;
    }
    return FeatureGate(
      repository: flags,
      flag: LifeNestFeatureFlags.lifeCredits,
      child: screen,
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final repository = widget.repository;
    return Scaffold(
      appBar: AppBar(title: const Text('Life Network')),
      body: RefreshIndicator(
        onRefresh: _loadBalance,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            _CreditsBanner(
              balance: _balance,
              loading: _loadingBalance,
              onTap: () => _push(
                _lifeCreditsScreen(),
                '/life/credits',
              ),
            ),
            const SizedBox(height: 20),
            Text('Donate & save lives', style: theme.textTheme.titleMedium),
            const SizedBox(height: 10),
            _NetworkTile(
              icon: Icons.bloodtype_outlined,
              title: 'Can I donate?',
              body: 'Check your blood-donation eligibility in a minute.',
              onTap: () => _push(
                EligibilityCheckerScreen(repository: repository),
                '/life/eligibility',
              ),
            ),
            _NetworkTile(
              icon: Icons.badge_outlined,
              title: 'My donor card',
              body: 'Blood type, impact, responder status, and Life Credits.',
              onTap: () => _push(
                DonorCardScreen(repository: repository),
                '/donor/card',
              ),
            ),
            if (widget.onOpenAwareness != null)
              _NetworkTile(
                icon: Icons.campaign_outlined,
                title: 'Drives & campaigns',
                body: 'Find a blood drive, join a campaign, respond to requests.',
                onTap: widget.onOpenAwareness!,
              ),
            const SizedBox(height: 20),
            Text('Care & rewards', style: theme.textTheme.titleMedium),
            const SizedBox(height: 10),
            _NetworkTile(
              icon: Icons.event_available_outlined,
              title: 'Book a service',
              body: 'Book care from a verified institution — protected by escrow.',
              onTap: () => _push(
                ServiceBookingScreen(repository: repository),
                '/life/book',
              ),
            ),
            _NetworkTile(
              icon: Icons.volunteer_activism_outlined,
              title: 'Life Credits',
              body: 'See your balance and redeem for a health-service discount.',
              onTap: () => _push(
                _lifeCreditsScreen(),
                '/life/credits',
              ),
            ),
            if (widget.onAskLifeNest != null)
              _NetworkTile(
                icon: Icons.forum_outlined,
                title: 'Ask LifeNest',
                body: 'Grounded answers on donating, care, or a health topic.',
                onTap: widget.onAskLifeNest!,
              ),
          ],
        ),
      ),
    );
  }
}

class _CreditsBanner extends StatelessWidget {
  const _CreditsBanner({
    required this.balance,
    required this.loading,
    required this.onTap,
  });

  final int? balance;
  final bool loading;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      color: theme.colorScheme.primaryContainer,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Row(
            children: [
              const Icon(Icons.volunteer_activism, size: 34),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Life Credits', style: theme.textTheme.bodyMedium),
                    const SizedBox(height: 4),
                    loading
                        ? const SizedBox(
                            height: 24,
                            width: 24,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : Text(
                            balance == null
                                ? 'Tap to view'
                                : '$balance credits',
                            style: theme.textTheme.titleLarge
                                ?.copyWith(fontWeight: FontWeight.w900),
                          ),
                  ],
                ),
              ),
              const Icon(Icons.chevron_right),
            ],
          ),
        ),
      ),
    );
  }
}

class _NetworkTile extends StatelessWidget {
  const _NetworkTile({
    required this.icon,
    required this.title,
    required this.body,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String body;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: ListTile(
        leading: Icon(icon, color: theme.colorScheme.primary),
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: Text(body),
        trailing: const Icon(Icons.chevron_right),
        onTap: onTap,
      ),
    );
  }
}
