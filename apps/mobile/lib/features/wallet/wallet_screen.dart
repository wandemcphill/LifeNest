import 'package:flutter/material.dart';

import 'data/wallet_repository.dart';

const _paper = Color(0xFFF6F6F2);
const _ink = Color(0xFF121C17);

class WalletScreen extends StatelessWidget {
  const WalletScreen({super.key, this.supportIntents = _defaultSupportIntents});

  final List<WalletSupportIntent> supportIntents;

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
      backgroundColor: _paper,
      appBar: AppBar(
        title: const Text('Wallet'),
        backgroundColor: _paper,
        foregroundColor: _ink,
        elevation: 0,
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Wallet balance unavailable',
                style: TextStyle(
                  color: _ink,
                  fontSize: 22,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 8),
              const Text(
                'A static balance is not shown here. Open the wallet overview for the account ledger.',
                style: TextStyle(color: _ink, height: 1.4),
              ),
              const SizedBox(height: 16),
              OutlinedButton(
                style: OutlinedButton.styleFrom(foregroundColor: _ink),
                onPressed: () => Navigator.of(context).pushNamed('/wallet'),
                child: const Text('Open wallet overview'),
              ),
              const SizedBox(height: 24),
              _NestPulseSupportPanel(intents: supportIntents),
            ],
          ),
        ),
      ),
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
          Text('NestPulse support', style: theme.textTheme.titleMedium),
          const SizedBox(height: 6),
          Text(
            'These presets are labels. This screen does not send appreciation or charge a wallet.',
            style: theme.textTheme.bodyMedium?.copyWith(color: _ink),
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
