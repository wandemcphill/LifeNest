import 'package:flutter/material.dart';

import 'data/wallet_repository.dart';
import 'widgets/balance_card.dart';

class WalletScreen extends StatelessWidget {
  const WalletScreen({
    super.key,
    this.supportIntents = _defaultSupportIntents,
    this.repository,
    this.accountId,
    this.accountType = WalletAccountTypes.customer,
  });

  final List<WalletSupportIntent> supportIntents;

  /// When [repository] and [accountId] are both set, the balance card fetches
  /// live data instead of showing the static placeholder amounts below.
  final WalletRepository? repository;
  final String? accountId;
  final String accountType;

  static const _defaultSupportIntents = <WalletSupportIntent>[
    WalletSupportIntent.appreciation(
      recipientId: 'creator_nestpulse_default',
      amount: 1000,
      label: 'Quick appreciation',
      message: 'Thanks for a helpful NestPulse moment.',
    ),
    WalletSupportIntent.appreciation(
      recipientId: 'creator_nestpulse_default',
      amount: 2500,
      label: 'Creator appreciation',
      message: 'Keep making practical health content.',
    ),
    WalletSupportIntent.appreciation(
      recipientId: 'creator_nestpulse_default',
      amount: 5000,
      label: 'Sustained appreciation',
      message: 'Thank you for practical health education.',
    ),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF7F6F1),
      appBar: AppBar(
        title: const Text('Wallet'),
        backgroundColor: const Color(0xFFFDFCF7),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 32),
        children: [
          _BalanceSection(
            repository: repository,
            accountId: accountId,
            accountType: accountType,
          ),
          const SizedBox(height: 20),
          const _WalletQuickActions(),
          const SizedBox(height: 24),
          _NestPulseSupportPanel(intents: supportIntents),
          const SizedBox(height: 24),
          const _RecentActivity(),
        ],
      ),
    );
  }
}

class _BalanceSection extends StatelessWidget {
  const _BalanceSection({
    required this.repository,
    required this.accountId,
    required this.accountType,
  });

  final WalletRepository? repository;
  final String? accountId;
  final String accountType;

  @override
  Widget build(BuildContext context) {
    final repository = this.repository;
    final accountId = this.accountId;
    if (repository == null || accountId == null) {
      return const BalanceCard(
        amount: '₦240,000',
        coins: '1,240',
        heldAmount: '₦12,000',
      );
    }

    return FutureBuilder<WalletBalance>(
      future: repository.getWallet(accountId, accountType: accountType),
      builder: (context, snapshot) {
        if (!snapshot.hasData) {
          return const BalanceCard(amount: 'Loading…');
        }
        if (snapshot.hasError) {
          return const BalanceCard(amount: 'Unavailable');
        }

        final balance = snapshot.data!;
        return BalanceCard(
          amount: '${balance.currency} ${balance.availableBalance.toStringAsFixed(2)}',
          heldAmount: balance.pendingBalance > 0
              ? '${balance.currency} ${balance.pendingBalance.toStringAsFixed(2)}'
              : null,
        );
      },
    );
  }
}

class _WalletQuickActions extends StatelessWidget {
  const _WalletQuickActions();

  @override
  Widget build(BuildContext context) {
    return Row(
      children: const [
        _QuickAction(icon: Icons.add_rounded, label: 'Add money', route: '/wallet/add'),
        _QuickAction(icon: Icons.north_east_rounded, label: 'Withdraw', route: '/wallet/withdraw'),
        _QuickAction(icon: Icons.monetization_on_outlined, label: 'Buy coins', route: '/coins/purchase'),
        _QuickAction(icon: Icons.swap_horiz_rounded, label: 'Convert', route: '/coins/convert'),
      ],
    );
  }
}

class _QuickAction extends StatelessWidget {
  const _QuickAction({
    required this.icon,
    required this.label,
    required this.route,
  });

  final IconData icon;
  final String label;
  final String route;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: () => Navigator.of(context).pushNamed(route),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: Column(
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  color: const Color(0xFFEAF7EF),
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Icon(icon, color: const Color(0xFF0F766E)),
              ),
              const SizedBox(height: 8),
              Text(
                label,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RecentActivity extends StatelessWidget {
  const _RecentActivity();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    const entries = <_Txn>[
      _Txn('Tip received', 'from Adaeze Wellness', '+₦1,800', true, Icons.favorite_rounded),
      _Txn('Consultation payment', 'Dr. Sola Adeyemi', '-₦6,000', false, Icons.medical_services_outlined),
      _Txn('Coins purchased', '500 coins', '-₦2,500', false, Icons.monetization_on_outlined),
      _Txn('Withdrawal', 'to GTBank ••34', '-₦50,000', false, Icons.north_east_rounded),
      _Txn('Appreciation received', 'from a supporter', '+₦2,500', true, Icons.volunteer_activism_outlined),
    ];

    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: Colors.black.withValues(alpha: 0.08)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Recent activity',
            style: theme.textTheme.titleMedium
                ?.copyWith(fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 12),
          for (var i = 0; i < entries.length; i++) ...[
            _TxnRow(txn: entries[i]),
            if (i != entries.length - 1) const Divider(height: 20),
          ],
        ],
      ),
    );
  }
}

class _Txn {
  const _Txn(this.title, this.subtitle, this.amount, this.credit, this.icon);
  final String title;
  final String subtitle;
  final String amount;
  final bool credit;
  final IconData icon;
}

class _TxnRow extends StatelessWidget {
  const _TxnRow({required this.txn});
  final _Txn txn;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = txn.credit ? const Color(0xFF15803D) : const Color(0xFF163229);

    return Row(
      children: [
        Container(
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            color: const Color(0xFFF1F5F2),
            borderRadius: BorderRadius.circular(10),
          ),
          child: Icon(txn.icon, size: 20, color: const Color(0xFF5F6F69)),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(txn.title,
                  style: theme.textTheme.bodyMedium
                      ?.copyWith(fontWeight: FontWeight.w700)),
              Text(txn.subtitle,
                  style: theme.textTheme.bodySmall
                      ?.copyWith(color: const Color(0xFF5F6F69))),
            ],
          ),
        ),
        Text(
          txn.amount,
          style: TextStyle(fontWeight: FontWeight.w900, color: color),
        ),
      ],
    );
  }
}

class _NestPulseSupportPanel extends StatelessWidget {
  const _NestPulseSupportPanel({required this.intents});

  final List<WalletSupportIntent> intents;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: Colors.black.withValues(alpha: 0.08)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Support a creator',
            style: theme.textTheme.titleMedium
                ?.copyWith(fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 6),
          Text(
            'Show appreciation to creators you love, straight from your wallet.',
            style: theme.textTheme.bodyMedium,
          ),
          const SizedBox(height: 16),
          Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              for (final intent in intents)
                _SupportIntentChip(
                  key: ValueKey(
                    'wallet-support-${intent.purpose}-${intent.amount}',
                  ),
                  intent: intent,
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _SupportIntentChip extends StatelessWidget {
  const _SupportIntentChip({super.key, required this.intent});

  final WalletSupportIntent intent;

  @override
  Widget build(BuildContext context) {
    const color = Color(0xFFEAF7EF);

    return Semantics(
      button: true,
      label:
          '${intent.label}, ${intent.currency} ${intent.amount}, appreciation',
      child: Container(
        constraints: const BoxConstraints(minWidth: 132),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          color: color,
          borderRadius: BorderRadius.circular(18),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.volunteer_activism_outlined, size: 20),
            const SizedBox(height: 8),
            Text(intent.label, style: Theme.of(context).textTheme.labelLarge),
            const SizedBox(height: 4),
            Text('${intent.currency} ${intent.amount}'),
          ],
        ),
      ),
    );
  }
}
